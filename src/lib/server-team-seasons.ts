import {
  historySections,
  readHistoryPage,
  type HistoryContext,
} from './server-season-history';
import { createHash } from 'node:crypto';
import { adminDb, getAdminStorageBucketName } from './firebase-admin';
import { getStorage } from 'firebase-admin/storage';
import { isBillableSquadSeat } from './team-seat-policy';
import { isEntitledSubscriptionStatus } from './subscription-seat-policy';
import { isActiveTeamMembership } from './team-membership-security';
import { seasonCollectionName } from './season-path';
import {
  ORIGINAL_SEASON as ORIGINAL,
  seasonDetails,
  seasonRole,
  seasonFiles,
  seasonRoster,
  withLinkedSeasonParents,
  seasonWaivers,
  rolloverTeams,
  isSeasonWaiver,
  reusableSeasonFile,
  type SeasonRow,
  type SeasonSelection,
  type SeasonScope,
} from './season-rollover';
import type {
  SeasonCandidates,
  SeasonCandidate,
  SeasonSummary,
} from './season-contract';

type Actor = {
  uid: string;
  role?: string;
  email?: string;
  emailVerified?: boolean;
};
type Data = Record<string, unknown>;
export class SeasonError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
function fail(message: string, status = 400): never {
  throw new SeasonError(message, status);
}
const deny = () =>
  fail('You do not have permission to manage this season.', 403);
const record = (v: unknown): Data =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {};
function id(v: unknown) {
  if (
    typeof v !== 'string' ||
    !v ||
    v.length > 200 ||
    v.includes('/') ||
    v === '.' ||
    v === '..' ||
    /^__.*__$/.test(v)
  )
    return fail('A valid identifier is required.');
  return v;
}
function list(v: unknown) {
  if (!Array.isArray(v)) return fail('A list of selected records is required.');
  return [...new Set(v.map(id))].sort();
}
const scopeOf = (v: unknown): SeasonScope =>
  v === 'team' || v === 'school' || v === 'club'
    ? v
    : fail('Choose a valid workspace.');
const team = (t: string) => adminDb.collection('teams').doc(t);
const workspace = (t: string) => adminDb.collection('seasonWorkspaces').doc(t);
const seasons = (t: string) => workspace(t).collection('seasons');
const collection = (t: string, s: string, c: string) =>
  s === ORIGINAL
    ? team(t).collection(c)
    : seasons(t).doc(s).collection(seasonCollectionName(c));
type Transaction = FirebaseFirestore.Transaction;
function readDoc(ref: FirebaseFirestore.DocumentReference, tx?: Transaction) {
  return tx ? tx.get(ref) : ref.get();
}
function readQuery(query: FirebaseFirestore.Query, tx?: Transaction) {
  return tx ? tx.get(query) : query.get();
}
const current = async (t: string, tx?: Transaction) =>
  String((await readDoc(workspace(t), tx)).get('currentSeasonId') || ORIGINAL);
const rows = (snap: FirebaseFirestore.QuerySnapshot): SeasonRow[] =>
  snap.docs.map((doc) => ({ id: doc.id, data: doc.data() }));
const run = <T>(f: () => T) => {
  try {
    return f();
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Invalid selection.');
  }
};
const blank = (): SeasonSelection => ({
  players: [],
  coaches: [],
  parents: [],
  files: [],
  waivers: [],
});
function normalizedSelection(v: unknown) {
  const r = record(v),
    s = blank();
  for (const k of Object.keys(s) as (keyof SeasonSelection)[])
    s[k] = list(r[k] ?? []);
  return s;
}
async function memberships(
  t: string,
  s: string,
  uid: string,
  tx?: Transaction,
) {
  const m = collection(t, s, 'members');
  const [direct, ...matches] = await Promise.all([
    readDoc(m.doc(uid), tx),
    readQuery(m.where('userId', '==', uid), tx),
    readQuery(m.where('parentId', '==', uid), tx),
    readQuery(m.where('guardianIds', 'array-contains', uid), tx),
  ] as const);
  return [
    ...new Map(
      [
        ...(direct.exists &&
        (!direct.get('userId') || direct.get('userId') === uid)
          ? [{ id: direct.id, data: direct.data()! }]
          : []),
        ...matches.flatMap(rows),
      ]
        .filter((r) => isActiveTeamMembership(r.data))
        .map((r) => [r.id, r]),
    ).values(),
  ];
}
export async function authority(t: string, a: Actor, tx?: Transaction) {
  const [root, s] = await Promise.all([readDoc(team(t), tx), current(t, tx)]);
  if (!root.exists) fail('Squad unavailable.', 404);
  const d = root.data()!;
  if (a.role === 'superadmin' || d.ownerUserId === a.uid)
    return { manage: true, s };
  const hubId = d.organizationHubId || d.schoolId;
  if (typeof hubId === 'string' && hubId.trim() !== '' && hubId !== t) {
    const hub = (await readDoc(team(id(hubId)), tx)).data();
    if (
      hub &&
      hub.ownerUserId === d.ownerUserId &&
      Array.isArray(hub.schoolAdminIds) &&
      hub.schoolAdminIds.includes(a.uid)
    )
      return { manage: true, s };
  }
  const own = await memberships(t, s, a.uid, tx);
  const isManager = own.some(
    ({ id, data }) =>
      (data.userId === a.uid || (!data.userId && id === a.uid)) &&
      (String(data.position).trim().toLowerCase() === 'head coach' ||
        String(data.role).trim().toLowerCase() === 'admin'),
  );
  if (!isManager && a.emailVerified && a.email && d.schoolId) {
    const designated = await readQuery(
      collection(t, s, 'members').where(
        'email',
        '==',
        a.email.trim().toLowerCase(),
      ),
      tx,
    );
    return {
      manage: designated.docs.some((row) => {
        const member = row.data();
        return (
          isActiveTeamMembership(member) &&
          !member.userId &&
          String(member.position).trim().toLowerCase() === 'head coach'
        );
      }),
      s,
    };
  }
  return { manage: isManager, s };
}
async function orgTeams(
  scope: SeasonScope,
  w: string,
  a: Actor,
  tx?: Transaction,
) {
  if (scope === 'team') {
    if (!(await authority(w, a, tx)).manage) deny();
    const root = await readDoc(team(w), tx);
    if (['school', 'school_hub'].includes(root.get('type')) || root.get('isOrganizationHub') === true)
      fail('Create the season from the organization workspace.', 409);
    return [{ id: w, name: String(root.get('name') || 'Squad') }];
  }
  let owner = w;
  if (
    scope === 'school' ||
    (scope === 'club' && w !== a.uid && a.role !== 'superadmin')
  ) {
    const hub = (await readDoc(team(w), tx)).data();
    if (!hub || typeof hub.ownerUserId !== 'string') return deny();
    if (scope === 'school' && !['school', 'school_hub'].includes(hub.type))
      return deny();
    if (
      a.role !== 'superadmin' &&
      hub.ownerUserId !== a.uid &&
      !(
        scope === 'school' &&
        Array.isArray(hub.schoolAdminIds) &&
        hub.schoolAdminIds.includes(a.uid)
      )
    )
      return deny();
    owner = hub.ownerUserId;
  }
  const profile = (
    await readDoc(adminDb.collection('users').doc(id(owner)), tx)
  ).data();
  if (
    a.role !== 'superadmin' &&
    (!profile ||
      !['elite', 'league', 'school'].includes(profile.plan_type) ||
      !isEntitledSubscriptionStatus(profile.subscription_status))
  )
    return deny();
  const owned = await readQuery(
    adminDb.collection('teams').where('ownerUserId', '==', owner),
    tx,
  );
  return owned.docs
    .filter((c) => {
      const d = c.data();
      return (
        isBillableSquadSeat(d) &&
        d.isArchived !== true &&
        d.isActive !== false &&
        !['removed', 'deleted', 'inactive'].includes(d.status) &&
        (scope !== 'school' || d.schoolId === w || d.organizationHubId === w)
      );
    })
    .map((c) => ({
      id: c.id,
      name: String(c.get('name') || c.get('teamName') || 'Squad'),
    }));
}
function summary(row: SeasonRow, s: string): SeasonSummary {
  const d = row.data;
  return {
    id: row.id,
    name: String(d.name || 'Original season'),
    status:
      row.id === s
        ? 'current'
        : row.id === ORIGINAL
          ? 'past'
          : (d.status as SeasonSummary['status']),
    ...(typeof d.startsOn === 'string' ? { startsOn: d.startsOn } : {}),
    ...(typeof d.endsOn === 'string' ? { endsOn: d.endsOn } : {}),
    ...(d.scope
      ? { scope: d.scope as SeasonScope, workspaceId: String(d.workspaceId) }
      : {}),
  };
}
async function catalog(t: string, a: Actor) {
  const { manage, s } = await authority(t, a),
    all = rows(await seasons(t).get());
  if (!all.some((r) => r.id === ORIGINAL))
    all.unshift({ id: ORIGINAL, data: {} });
  const visible = await Promise.all(
    all.map(async (r) => {
      const meta = summary(r, s);
      if (!['current', 'upcoming', 'past'].includes(meta.status)) return null;
      if (manage) return meta;
      return meta.status !== 'upcoming' &&
        (await memberships(t, r.id, a.uid)).length
        ? meta
        : null;
    }),
  );
  if (!manage && !visible.some(Boolean))
    fail('Season access unavailable.', 403);
  return {
    currentSeasonId: s,
    seasons: visible.filter((v) => v !== null),
    canManage: manage,
  };
}
function candidate({ id, data: d }: SeasonRow): SeasonCandidate {
  return {
    id,
    name: String(d.name || d.title || id),
    ...(typeof d.userId === 'string' ? { userId: d.userId } : {}),
    ...(typeof d.parentId === 'string' ? { parentId: d.parentId } : {}),
    ...(Array.isArray(d.guardianIds)
      ? {
          guardianIds: d.guardianIds.filter(
            (v): v is string => typeof v === 'string',
          ),
        }
      : {}),
  };
}
async function historyContext(
  t: string,
  s: string,
  a: Actor,
  manage: boolean,
): Promise<HistoryContext> {
  const [own, stable, blocks] = await Promise.all([
    memberships(t, s, a.uid),
    team(t).get(),
    adminDb.collection('userSafety').doc(a.uid).collection('blocks').get(),
  ]);
  const subjects = new Set(
    own.flatMap((r) =>
      [r.id, r.data.playerId, r.data.userId].filter(
        (v): v is string => typeof v === 'string',
      ),
    ),
  );
  return {
    teamId: t,
    seasonId: s,
    uid: a.uid,
    manage,
    finance: a.role === 'superadmin' || stable.get('ownerUserId') === a.uid,
    parent: own.some(
      (r) =>
        seasonRole(r.data) === 'parents' ||
        r.data.parentId === a.uid ||
        (Array.isArray(r.data.guardianIds) &&
          r.data.guardianIds.includes(a.uid)),
    ),
    subjects,
    memberIds: new Set(own.map((r) => r.id)),
    collection: (k) => collection(t, s, k),
    features: stable.get('features'),
    parentFeedEnabled: stable.get('parentFeedEnabled') !== false,
    blocked: new Set(
      blocks.docs.map((row) => String(row.get('authorId') || row.id)),
    ),
    ...(a.emailVerified && a.email
      ? { verifiedEmail: a.email.toLowerCase() }
      : {}),
  };
}
async function candidates(t: string, s: string, a: Actor, preview: boolean) {
  const c = await catalog(t, a);
  if (!c.seasons.some((v) => v.id === s) || (!preview && !c.canManage))
    return deny();
  const result: SeasonCandidates = {
    players: [],
    coaches: [],
    parents: [],
    files: [],
    waivers: [],
  };
  const roster = c.canManage
    ? rows(await collection(t, s, 'members').get())
    : await memberships(t, s, a.uid);
  for (const r of c.canManage ? withLinkedSeasonParents(roster) : roster) {
    const k = seasonRole(r.data);
    if (k) {
      const item = candidate(r);
      const detail = [
        r.data.position,
        r.data.jersey != null && r.data.jersey !== ''
          ? '#' + r.data.jersey
          : '',
      ]
        .filter(Boolean)
        .join(' · ');
      result[k].push({
        ...(c.canManage ? item : { id: item.id, name: item.name }),
        ...(detail ? { detail } : {}),
      });
    }
  }
  if (c.canManage) {
    const [files, docs] = await Promise.all(
      ['files', 'documents'].map((k) => collection(t, s, k).get()),
    );
    result.files = rows(files)
      .filter((r) => reusableSeasonFile(r.data))
      .map(candidate);
    result.waivers = rows(docs)
      .filter((r) => isSeasonWaiver(r.data))
      .map((r) => ({
        ...candidate(r),
        formScope: r.data.isClubMaster
          ? 'organization'
          : Array.isArray(r.data.assignedTo) &&
              !r.data.assignedTo.includes('all')
            ? 'individual'
            : 'team',
      }));
  }
  if (
    preview &&
    c.seasons.find((season) => season.id === s)?.status === 'past'
  ) {
    const ctx = await historyContext(t, s, a, c.canManage);
    return {
      ...result,
      archive: await Promise.all(
        Object.keys(historySections).map((k) => readHistoryPage(ctx, k)),
      ),
    };
  }
  return result;
}
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const operations = () => adminDb.collection('seasonOperations');
const filePath = (t: string, s: string, f: string) =>
  s === ORIGINAL
    ? `teams/${t}/library/${f}/content`
    : `seasonWorkspaces/${t}/seasons/${s}/library/${f}/content`;
async function copyFile(
  t: string,
  source: string,
  target: string,
  r: SeasonRow,
) {
  const data: Data = {};
  for (const k of [
    'name',
    'type',
    'sizeBytes',
    'size',
    'url',
    'sha256',
    'contentType',
    'category',
    'description',
    'date',
  ])
    if (r.data[k] !== undefined) data[k] = r.data[k];
  if (r.data.storagePath) {
    if (r.data.storagePath !== filePath(t, source, r.id))
      fail('This library file does not have a reusable storage location.', 409);
    const bucket = getStorage().bucket(getAdminStorageBucketName()),
      from = bucket.file(String(r.data.storagePath)),
      to = bucket.file(filePath(t, target, r.id));
    try {
      await from.copy(to, { preconditionOpts: { ifGenerationMatch: 0 } });
    } catch (e) {
      if (Number(record(e).code) !== 412) throw e;
    }
    data.storagePath = to.name;
  }
  return { id: r.id, data };
}
async function selected(t: string, s: string, c: string, ids: string[]) {
  const out: SeasonRow[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const refs = ids.slice(i, i + 100).map((k) => collection(t, s, c).doc(k));
    const snaps = await adminDb.getAll(...refs);
    out.push(
      ...snaps
        .filter((x) => x.exists)
        .map((x) => ({ id: x.id, data: x.data()! })),
    );
  }
  return out;
}
async function stage(
  t: string,
  s: string,
  source: string,
  selection: SeasonSelection,
  meta: Data,
) {
  const draft = seasons(t).doc(s);
  if ((await draft.get()).get('staged')) return;
  const [members, docs, files] = await Promise.all([
    selection.parents.length
      ? collection(t, source, 'members').get().then(rows)
      : selected(t, source, 'members', [
          ...new Set([...selection.players, ...selection.coaches]),
        ]),
    selected(t, source, 'documents', selection.waivers),
    selected(t, source, 'files', selection.files),
  ]);
  const roster = run(() =>
      seasonRoster(withLinkedSeasonParents(members), selection),
    ),
    waivers = run(() => seasonWaivers(docs, selection.waivers, roster));
  const reusable = run(() => seasonFiles(files, selection.files)),
    copies: SeasonRow[] = [];
  for (const r of reusable) copies.push(await copyFile(t, source, s, r));
  // All source rows are reduced to allowlisted fields. No nested source documents
  // (signatures, individual receipts, payments or attendance) are traversed.
  const writes: { ref: FirebaseFirestore.DocumentReference; data: Data }[] = [];
  const access = new Map<string, string>();
  for (const r of roster) {
    writes.push({ ref: collection(t, s, 'members').doc(r.id), data: r.data });
    for (const guardian of [
      r.data.parentId,
      ...(Array.isArray(r.data.guardianIds) ? r.data.guardianIds : []),
    ])
      if (typeof guardian === 'string') access.set(guardian, r.id);
  }
  for (const r of roster)
    access.set(typeof r.data.userId === 'string' ? r.data.userId : r.id, r.id);
  for (const [uid, memberId] of access)
    writes.push({
      ref: draft.collection('seasonAccess').doc(id(uid)),
      data: { memberId },
    });
  for (const r of waivers) {
    const ref = collection(t, s, 'documents').doc(r.id);
    const origin = docs.find((doc) => doc.id === r.id)?.data;
    const provenance = origin?.isClubMaster
      ? {
          isClubMaster: true,
          isGlobal: false,
          deploymentId:
            'waiver_' +
            hash(
              JSON.stringify([
                s,
                origin.deploymentId || origin.sourceGlobalDocumentId || r.id,
              ]),
            ).slice(0, 40),
          sourceSeasonDocumentId: r.id,
          sourceSeasonId: source,
        }
      : {};
    writes.push({
      ref,
      data: { ...r.data, ...provenance, teamId: t, seasonId: s, id: r.id },
    });
    writes.push({
      ref: ref.collection('seasonVersions').doc('1'),
      data: {
        ...r.data,
        documentId: r.id,
        teamId: t,
        seasonId: s,
        immutable: true,
      },
    });
  }
  for (const r of copies)
    writes.push({ ref: collection(t, s, 'files').doc(r.id), data: r.data });
  writes.sort((a, b) => a.ref.path.localeCompare(b.ref.path));
  const checksum = createHash('sha256');
  for (const w of writes) checksum.update(JSON.stringify([w.ref.path, w.data]));
  const copyFingerprint = checksum.digest('hex');
  // The hidden draft owns all writes. Per-chunk receipts allow concurrent
  // retries to converge without overwriting a draft that has become visible.
  await adminDb.runTransaction(async (tx) => {
    const existing = await tx.get(draft);
    if (
      existing.exists &&
      !existing.get('staged') &&
      existing.get('copyFingerprint') !== copyFingerprint
    )
      fail(
        'The source changed during preparation. Review the season and submit a new request.',
        409,
      );
    if (!existing.exists)
      tx.create(draft, {
        copyFingerprint,
        ...meta,
        sourceSeasonId: source,
        status: 'preparing',
        staged: false,
      });
  });
  for (let offset = 0; offset < writes.length; ) {
    const chunk = writes.slice(offset, offset + 100);
    while (
      chunk.length > 1 &&
      Buffer.byteLength(JSON.stringify(chunk.map((w) => w.data))) > 5_000_000
    )
      chunk.splice(Math.ceil(chunk.length / 2));
    const checkpoint = draft.collection('seasonCopyChunks').doc(String(offset));
    const count = await adminDb.runTransaction(async (tx) => {
      const [season, done] = await Promise.all([
        tx.get(draft),
        tx.get(checkpoint),
      ]);
      if (season.get('staged')) return writes.length;
      if (done.exists) return Number(done.get('count'));
      for (const { ref, data } of chunk) tx.create(ref, data);
      tx.create(checkpoint, { count: chunk.length });
      return chunk.length;
    });
    offset += count;
  }
  await draft.update({ staged: true });
}
async function create(b: Data, a: Actor) {
  const scope = scopeOf(b.scope),
    w = id(b.workspaceId),
    req = id(b.requestId),
    mode = b.mode;
  if (mode !== 'copy' && mode !== 'blank')
    fail('Choose a blank or copied season.');
  const details = run(() =>
    seasonDetails(record(b.details) as { name: string }),
  );
  const requested = list(b.teamIds ?? []),
    available = (await orgTeams(scope, w, a)).map((t) => t.id);
  const s = 'season_' + hash(JSON.stringify([scope, w, req])).slice(0, 40),
    op = operations().doc(s);
  const selMap = record(b.selections),
    srcMap = record(b.sourceSeasonIds);
  const selections = Object.fromEntries(
    Object.keys(selMap)
      .sort()
      .map((t) => [id(t), normalizedSelection(selMap[t])]),
  );
  const sources = Object.fromEntries(
    Object.keys(srcMap)
      .sort()
      .map((t) => [id(t), id(srcMap[t])]),
  );
  const fingerprint = hash(
    JSON.stringify([mode, details, requested, selections, sources]),
  );
  const manifest = await adminDb.runTransaction(async (tx) => {
    const old = await tx.get(op);
    if (old.exists) {
      const d = old.data()!;
      if (d.deletedAt) fail('This season has been deleted.', 409);
      if (d.fingerprint !== fingerprint)
        fail('This request was already used for a different season.', 409);
      return d as {
        teamIds: string[];
        sources: Record<string, string>;
        ready: boolean;
      };
    }
    const teamIds = run(() => rolloverTeams(scope, available, requested));
    if (!teamIds.length) fail('No eligible squads were found.');
    const pinned: Record<string, string> = {};
    for (const t of teamIds) {
      const pointer = String(
        (await tx.get(workspace(t))).get('currentSeasonId') || ORIGINAL,
      );
      pinned[t] = sources[t] || pointer;
      if (pinned[t] !== ORIGINAL) {
        const src = await tx.get(seasons(t).doc(pinned[t]));
        if (!src.exists || !['current', 'past'].includes(src.get('status')))
          fail('Choose a current or past source season.', 409);
      }
    }
    const data = {
      teamIds,
      sources: pinned,
      fingerprint,
      scope,
      workspaceId: w,
      ready: false,
      createdBy: a.uid,
      createdAt: new Date().toISOString(),
    };
    tx.create(op, data);
    return data;
  });
  if (manifest.teamIds.some((t) => !available.includes(t))) return deny();
  if (!manifest.ready) {
    for (const t of manifest.teamIds)
      await stage(
        t,
        s,
        manifest.sources[t],
        mode === 'blank' ? blank() : selections[t] || blank(),
        {
          ...details,
          scope,
          workspaceId: w,
          createdBy: a.uid,
          createdAt: new Date().toISOString(),
        },
      );
    await adminDb.runTransaction(async (tx) => {
      if ((await tx.get(op)).get('ready')) return;
      const allowed = (await orgTeams(scope, w, a, tx)).map((team) => team.id);
      if (manifest.teamIds.some((t) => !allowed.includes(t))) return deny();
      for (const t of manifest.teamIds)
        tx.update(seasons(t).doc(s), { status: 'upcoming' });
      tx.update(op, { ready: true });
    });
  }
  return { seasonId: s, teamIds: manifest.teamIds };
}
async function activate(b: Data, a: Actor) {
  const s = id(b.seasonId);
  if (s === ORIGINAL) fail('Only an upcoming season can be activated.', 409);
  const op = operations().doc(s),
    d = (await op.get()).data();
  if (!d || !d.ready) fail('This season is not ready.', 409);
  const scope = scopeOf(d.scope),
    w = id(d.workspaceId),
    teamIds = list(d.teamIds);
  if (scope === 'team') {
    if (b.teamId !== w && b.workspaceId !== w) return deny();
  } else if (b.scope !== scope || b.workspaceId !== w)
    fail('Activate this season from its organization workspace.', 409);
  await adminDb.runTransaction(async (tx) => {
    const allowed = (await orgTeams(scope, w, a, tx)).map((t) => t.id);
    if (teamIds.some((t) => !allowed.includes(t))) return deny();
    const changes: { t: string; old: string; oldExists: boolean }[] = [];
    for (const t of teamIds) {
      const [ptr, draft] = await Promise.all([
        tx.get(workspace(t)),
        tx.get(seasons(t).doc(s)),
      ]);
      const old = String(ptr.get('currentSeasonId') || ORIGINAL);
      if (old === s) continue;
      if (draft.get('status') !== 'upcoming')
        fail('Only an upcoming season can be activated.', 409);
      const previous = await tx.get(seasons(t).doc(old));
      changes.push({ t, old, oldExists: previous.exists });
    }
    const now = new Date().toISOString();
    for (const { t, old, oldExists } of changes) {
      tx.set(
        seasons(t).doc(old),
        { ...(!oldExists ? { name: 'Original season' } : {}), status: 'past' },
        { merge: true },
      );
      tx.update(seasons(t).doc(s), {
        status: 'current',
        activatedAt: now,
        activatedBy: a.uid,
      });
      tx.set(workspace(t), { currentSeasonId: s }, { merge: true });
    }
  });
  return { seasonId: s, teamIds };
}
async function manageSeason(b: Data, actor: Actor) {
  const s = id(b.seasonId);
  const deleting = b.action === 'delete';
  const details = deleting ? null : run(() => seasonDetails(record(b.details) as {name: string}));
  if (s === ORIGINAL) fail('The original season can only be renamed.', 409);
  return adminDb.runTransaction(async tx => {
    const manifest = await tx.get(operations().doc(s));
    if (!manifest.exists || !manifest.get('ready')) fail('Season unavailable.', 404);
    const scope = scopeOf(manifest.get('scope'));
    const w = id(manifest.get('workspaceId'));
    if (scope !== b.scope || w !== b.workspaceId) return deny();
    const teams = list(manifest.get('teamIds'));
    const allowed = (await orgTeams(scope, w, actor, tx)).map(t => t.id);
    if (teams.some(t => !allowed.includes(t))) return deny();
    const docs = await Promise.all(teams.map(t => tx.get(seasons(t).doc(s))));
    if (deleting && docs.every(doc => doc.get('status') === 'deleted')) return {ok:true};
    if (docs.some(doc => !doc.exists || !(deleting ? ['upcoming'] : ['upcoming','current']).includes(doc.get('status'))))
      fail(deleting ? 'Only an upcoming season can be deleted.' : 'Past seasons are read-only.', 409);
    if (deleting) tx.update(manifest.ref, {deletedAt:new Date().toISOString(),deletedBy:actor.uid});
    for (const doc of docs) {
      if (deleting) tx.update(doc.ref, {status:'deleted', deletedBy:actor.uid, deletedAt:new Date().toISOString()});
      else tx.update(doc.ref, {name:details!.name, startsOn:details!.startsOn || null, endsOn:details!.endsOn || null});
    }
    return {ok:true};
  });
}

export async function handleSeasonRequest(a: Actor, b: Data) {
  switch (b?.action) {
    case 'teams':
      return { teams: await orgTeams(scopeOf(b.scope), id(b.workspaceId), a) };
    case 'catalog':
      return catalog(id(b.teamId), a);
    case 'preview':
    case 'candidates': {
      const t = id(b.teamId);
      return candidates(
        t,
        b.seasonId ? id(b.seasonId) : await current(t),
        a,
        b.action === 'preview',
      );
    }
    case 'history': {
      const t = id(b.teamId),
        s = id(b.seasonId),
        c = await catalog(t, a);
      if (!c.seasons.some((meta) => meta.id === s && meta.status === 'past'))
        return deny();
      const result = await readHistoryPage(
        await historyContext(t, s, a, c.canManage),
        String(b.section),
        b.cursor ? id(b.cursor) : undefined,
      );
      return result || deny();
    }
    case 'create':
      return create(b, a);
    case 'edit':
    case 'delete':
      return manageSeason(b, a);
    case 'activate':
      return activate(b, a);
    case 'rename': {
      const t = id(b.teamId);
      if (b.seasonId !== ORIGINAL)
        fail('Only the original season can be renamed.');
      if (!(await authority(t, a)).manage) return deny();
      const { name } = run(() =>
        seasonDetails({ name: typeof b.name === 'string' ? b.name : '' }),
      );
      await seasons(t).doc(ORIGINAL).set({ name }, { merge: true });
      return { ok: true };
    }
    default:
      return fail('Unknown season action.');
  }
}
