import { FieldPath, type CollectionReference } from 'firebase-admin/firestore';
import { canReadFeedAudience } from './feed-policy';
import {
  seasonCollectionName,
  type SeasonHistoryItem,
  type SeasonHistorySection,
} from './season-contract';
import type { SeasonRow } from './season-rollover';
import type { Sheet } from './team-game-stats';
import { adminDb } from './firebase-admin';
import {
  isTeamModuleEnabled,
  type TeamModuleFeatures,
} from './team-module-visibility';

export const historySections = {
  events: 'Schedule',
  games: 'Game results',
  stats: 'Game statistics',
  archived_waivers: 'Waiver records',
  members: 'Participant records',
  files: 'Files',
  payments: 'Payments',
  groupChats: 'Chat channels',
  feedPosts: 'Feed',
};
export type HistoryContext = {
  teamId: string;
  seasonId: string;
  uid: string;
  verifiedEmail?: string;
  manage: boolean;
  finance: boolean;
  parent: boolean;
  subjects: Set<string>;
  memberIds: Set<string>;
  blocked: Set<string>;
  features?: TeamModuleFeatures;
  parentFeedEnabled: boolean;
  collection: (name: string) => CollectionReference;
};
const text = (v: unknown) =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
const words = (...fields: unknown[]) =>
  fields.map(text).filter(Boolean).join(' · ');
function sharedResource(data: SeasonRow['data'], context: HistoryContext) {
  if (data.isPrivate === true || data.private === true) return false;
  const assignments = data.assignedTo;
  return (
    (!Array.isArray(assignments) ||
      assignments.includes('all') ||
      assignments.some((id) => context.subjects.has(id))) &&
    canReadFeedAudience(data.audience, false, context.parent)
  );
}
function samePerson(data: SeasonRow['data'], ctx: HistoryContext) {
  return (
    data.signedBy === ctx.uid ||
    [data.memberId, data.subjectPlayerId, data.playerId].some(
      (v) => typeof v === 'string' && ctx.subjects.has(v),
    )
  );
}
function summarize(
  key: string,
  row: SeasonRow,
  ctx: HistoryContext,
): SeasonHistoryItem | null {
  const { id, data: d } = row;
  if (
    (key !== 'members' && d.isDeleted === true) ||
    (key !== 'members' && d.status === 'removed') ||
    ctx.blocked.has(text(d.authorId || d.senderId))
  )
    return null;
  const item = (name: unknown, detail?: string) => ({
    id,
    name: text(name) || 'Record',
    ...(detail ? { detail } : {}),
  });
  switch (key) {
    case 'members':
      return ctx.manage || ctx.memberIds.has(id)
        ? {
            ...item(
              d.name || 'Participant',
              words(d.position, d.jersey ? '#' + d.jersey : '', d.status),
            ),
            section: 'signatures/' + id,
          }
        : null;
    case 'events':
      return ctx.manage || sharedResource(d, ctx)
        ? item(d.title || d.type, words(d.date, d.time, d.location))
        : null;
    case 'games':
      return item(
        d.opponent || d.title || 'Game',
        words(
          d.date,
          typeof d.myScore === 'number' && typeof d.opponentScore === 'number'
            ? d.myScore + ' – ' + d.opponentScore
            : '',
        ),
      );
    case 'stats': {
      const sheet = d as unknown as Sheet;
      if (
        !sheet.finished ||
        !Array.isArray(sheet.roster) ||
        !Array.isArray(sheet.counters)
      )
        return null;
      const athletes = sheet.roster.filter(
        (p) => ctx.manage || (!p.guest && ctx.subjects.has(p.id)),
      );
      if (!athletes.length && !ctx.manage) return null;
      const lines = athletes.map(
        (p) =>
          p.name +
          ' — ' +
          sheet.counters
            .filter((c) => c.scope === 'player')
            .map((c) => c.name + ' ' + (sheet.rows?.[p.id]?.[c.id] ?? 0))
            .join(', '),
      );
      return item(sheet.opponent, words(sheet.date, ...lines));
    }
    case 'archived_waivers':
      return ctx.manage || samePerson(d, ctx)
        ? item(
            d.waiverTitle || d.title || 'Waiver',
            words(
              d.memberName,
              d.signerName,
              d.signedAt || d.archivedAt,
              d.version ? 'Version ' + d.version : '',
              d.waiverText || d.content,
            ),
          )
        : null;
    case 'payments':
      if (
        !ctx.finance &&
        !samePerson(d, ctx) &&
        !(
          ctx.verifiedEmail &&
          text(d.payer_email).toLowerCase() === ctx.verifiedEmail
        ) &&
        d.payerUserId !== ctx.uid
      )
        return null;
      return item(
        d.paymentItemName || d.name || 'Payment',
        words(
          d.createdAt,
          d.status,
          typeof d.amount === 'number' ? (d.amount / 100).toFixed(2) : '',
          text(d.currency).toUpperCase(),
        ),
      );
    case 'files': {
      const hasSubject = Boolean(
        d.memberId || d.playerId || d.subjectPlayerId || d.signedBy,
      );
      const eligible = hasSubject
        ? samePerson(d, ctx)
        : ['Documents', 'Other', 'Photos'].includes(text(d.category)) &&
          sharedResource(d, ctx);
      return ctx.manage || eligible
        ? item(d.name, words(d.date, d.category, d.description))
        : null;
    }
    case 'groupChats':
      if (!Array.isArray(d.memberIds) || !d.memberIds.includes(ctx.uid))
        return null;
      return { ...item(d.name || 'Team chat'), section: 'messages/' + id };
    case 'messages':
      return item(
        d.senderName || d.authorName || 'Message',
        words(d.timestamp || d.createdAt, d.content || d.text || d.type),
      );
    case 'feedPosts':
      return canReadFeedAudience(d.audience, ctx.manage, ctx.parent)
        ? item(
            d.authorName || d.title || 'Feed post',
            words(d.createdAt, d.content || d.text),
          )
        : null;
    default:
      return null;
  }
}
export async function readHistoryPage(
  ctx: HistoryContext,
  key: string,
  cursor?: string,
): Promise<SeasonHistorySection | null> {
  const isChat = key === 'groupChats' || key.startsWith('messages/');
  const hidden =
    (isChat && ctx.features?.tacticalChat === false) ||
    (key === 'feedPosts' &&
      (!isTeamModuleEnabled({ key: 'feed' }, ctx.features) ||
        (ctx.parent && !ctx.parentFeedEnabled))) ||
    (key === 'files' &&
      !isTeamModuleEnabled(
        { key: 'files', legacyKey: 'library' },
        ctx.features,
      ));
  if (hidden)
    return {
      key,
      title: historySections[key as keyof typeof historySections] || 'Messages',
      items: [],
    };
  let ref: CollectionReference;
  let title: string;
  let kind = key;
  if (key.startsWith('signatures/')) {
    const parts = key.split('/');
    const memberId = parts[1];
    if (
      parts.length !== 2 ||
      !memberId ||
      memberId.length > 200 ||
      (!ctx.manage && !ctx.memberIds.has(memberId))
    )
      return null;
    const member = ctx.collection('members').doc(memberId);
    const snapshot = await member.get();
    if (!snapshot.exists) return null;
    const inline = snapshot.get('signatures');
    const all = new Map<string, FirebaseFirestore.DocumentData>();
    if (inline && typeof inline === 'object') {
      for (const [id, entry] of Object.entries(inline))
        if (entry && typeof entry === 'object') all.set(id, entry);
    }
    const evidence = await member
      .collection(
        ctx.seasonId === 'original'
          ? 'signatures'
          : seasonCollectionName('signatures'),
      )
      .get();
    for (const doc of evidence.docs) all.set(doc.id, doc.data());
    const page = [...all.entries()]
      .sort(([l], [r]) => (l < r ? -1 : l > r ? 1 : 0))
      .filter(([id]) => !cursor || id > cursor)
      .slice(0, 26);
    const items = page
      .slice(0, 25)
      .map(([id, d]) => ({
        id,
        name: text(d.waiverTitle || d.title || d.docId || d.documentId) || id,
        detail: words(
          d.signerName || d.signatureName || d.signature,
          d.signedAt || d.timestamp,
          d.version ? 'Version ' + d.version : '',
          d.waiverText,
        ),
      }));
    return {
      key,
      title:
        'Signed waivers · ' + (text(snapshot.get('name')) || 'Participant'),
      items,
      ...(page.length > 25 ? { nextCursor: items[24].id } : {}),
    };
  }
  if (key.startsWith('messages/')) {
    const parts = key.split('/');
    if (parts.length !== 2 || !parts[1] || parts[1].length > 200) return null;
    const channel = ctx.collection('groupChats').doc(parts[1]);
    const d = (await channel.get()).data();
    if (
      !d ||
      d.isDeleted === true ||
      !Array.isArray(d.memberIds) ||
      !d.memberIds.includes(ctx.uid)
    )
      return null;
    ref = channel.collection(
      ctx.seasonId === 'original'
        ? 'messages'
        : seasonCollectionName('messages'),
    );
    title = text(d.name) || 'Messages';
    kind = 'messages';
  } else {
    if (!Object.hasOwn(historySections, key)) return null;
    title = historySections[key as keyof typeof historySections];
    if (key === 'stats') {
      const root = adminDb.collection('teamGameTracking').doc(ctx.teamId);
      ref = (
        ctx.seasonId === 'original'
          ? root
          : root.collection('seasons').doc(ctx.seasonId)
      ).collection('sheets');
    } else ref = ctx.collection(key);
  }
  let q = ref.orderBy(FieldPath.documentId());
  if (cursor) q = q.startAfter(cursor);
  const items: SeasonHistoryItem[] = [];
  // A cursor always points to a record the reader can see.
  while (items.length <= 25) {
    const page = await q.limit(50).get();
    for (const doc of page.docs) {
      const item = summarize(kind, { id: doc.id, data: doc.data() }, ctx);
      if (item) items.push(item);
      if (items.length > 25) break;
    }
    if (items.length > 25 || page.size < 50) break;
    q = q.startAfter(page.docs[page.size - 1]);
  }
  return {
    key,
    title,
    items: items.slice(0, 25),
    ...(items.length > 25 ? { nextCursor: items[24].id } : {}),
  };
}
