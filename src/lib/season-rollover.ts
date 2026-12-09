import { hasStaffRole } from './staff-position';
import { isActiveTeamMembership } from './team-membership-security';
import { buildWaiverVersionIdentity } from './waiver-security';

type RecordData = Record<string, unknown>;
export type SeasonRow = { id: string; data: RecordData };
export type SeasonScope = 'team' | 'school' | 'club';
export type SeasonStatus = 'preparing' | 'upcoming' | 'current' | 'past';
export type SeasonSelection = {
  players: string[];
  coaches: string[];
  parents: string[];
  waivers: string[];
  files: string[];
};
export type SeasonDetails = {
  name: string;
  startsOn?: string;
  endsOn?: string;
};
export const ORIGINAL_SEASON = 'original';
const text = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';
const ids = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string' && !!v)
    : [];

export function seasonDetails(input: SeasonDetails): SeasonDetails {
  const name = text(input.name);
  if (!name || name.length > 100)
    throw new Error('Enter a season name of up to 100 characters.');
  const result: SeasonDetails = { name };
  for (const key of ['startsOn', 'endsOn'] as const) {
    const day = input[key];
    if (!day) continue;
    const parsed = new Date(day + 'T12:00:00Z');
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== day
    )
      throw new Error('Enter a valid season date.');
    result[key] = day;
  }
  if (result.startsOn && result.endsOn && result.startsOn > result.endsOn)
    throw new Error('The end date must be on or after the start date.');
  return result;
}

export function seasonRole(member: RecordData) {
  if (!isActiveTeamMembership(member)) return null;
  if (hasStaffRole(member)) return 'coaches';
  if (
    [member.position, member.enrollmentRole].some((v) =>
      ['parent', 'guardian'].includes(text(v).toLowerCase()),
    )
  )
    return 'parents';
  return 'players';
}

export function reusableSeasonFile(file: RecordData) {
  return (
    ['Documents', 'Other', 'Photos'].includes(text(file.category)) &&
    ![
      'memberId',
      'playerId',
      'subjectPlayerId',
      'documentId',
      'waiverType',
      'signedBy',
      'signedAt',
      'signature',
      'submissionId',
    ].some((key) => !!file[key])
  );
}

export function isSeasonWaiver(data: RecordData) {
  return (
    data.type === 'waiver' &&
    data.isActive !== false &&
    !!text(data.title) &&
    !!text(data.content)
  );
}

function selectRows(source: SeasonRow[], requested: string[], label: string) {
  const byId = new Map(source.map((row) => [row.id, row]));
  return [...new Set(requested)].map((id) => {
    const row = byId.get(id);
    if (!row)
      throw new Error(
        'Review the selected ' + label + '. The source has changed.',
      );
    return row;
  });
}

// Older family enrollments store a guardian relationship on the player without
// creating a separate parent membership. Offer that same verified relationship.
export function withLinkedSeasonParents(members: SeasonRow[]): SeasonRow[] {
  const known = new Set(
    members.flatMap(({ id, data }) => [id, text(data.userId)].filter(Boolean)),
  );
  const linked: SeasonRow[] = [];
  for (const { data } of members) {
    if (seasonRole(data) !== 'players') continue;
    for (const uid of [text(data.parentId), ...ids(data.guardianIds)].filter(
      Boolean,
    )) {
      if (known.has(uid)) continue;
      known.add(uid);
      linked.push({
        id: uid,
        data: {
          userId: uid,
          position: 'Guardian',
          role: 'Member',
          name:
            uid === data.parentId && text(data.parentName)
              ? text(data.parentName)
              : 'Guardian of ' + (text(data.name) || 'player'),
        },
      });
    }
  }
  return [...members, ...linked];
}

export function seasonRoster(
  members: SeasonRow[],
  selection: Pick<SeasonSelection, 'players' | 'coaches' | 'parents'>,
) {
  const ofRole = (role: keyof typeof selection) =>
    members.filter((row) => seasonRole(row.data) === role);
  const players = selectRows(ofRole('players'), selection.players, 'players');
  const coaches = selectRows(ofRole('coaches'), selection.coaches, 'coaches');
  const guardianIds = new Set(
    players.flatMap(({ data }) =>
      [text(data.parentId), ...ids(data.guardianIds)].filter(Boolean),
    ),
  );
  const parents = selectRows(
    ofRole('parents').filter((row) =>
      guardianIds.has(text(row.data.userId) || row.id),
    ),
    selection.parents,
    'linked parents',
  );
  const includedParents = new Set(
    parents.map((row) => text(row.data.userId) || row.id),
  );
  return [...players, ...coaches, ...parents].map(({ id, data }) => {
    // Never inherit payments, medical information, signatures, or participation flags.
    const copy: RecordData = {};
    for (const key of [
      'name',
      'userId',
      'playerId',
      'jersey',
      'position',
      'enrollmentRole',
      'role',
    ]) {
      if (
        typeof data[key] === 'string' ||
        (key === 'jersey' && typeof data[key] === 'number')
      )
        copy[key] = data[key];
    }
    if (
      text(data.position).toLowerCase() === 'head coach' &&
      !data.userId &&
      text(data.email)
    )
      copy.email = text(data.email).toLowerCase();
    if (seasonRole(data) === 'players') {
      if (includedParents.has(text(data.parentId)))
        copy.parentId = data.parentId;
      copy.guardianIds = ids(data.guardianIds).filter((uid) =>
        includedParents.has(uid),
      );
    }
    return { id, data: copy };
  });
}

export function seasonWaivers(
  source: SeasonRow[],
  requested: string[],
  roster: SeasonRow[],
) {
  const subjects = new Set(
    roster.flatMap(({ id, data }) =>
      [id, text(data.userId), text(data.playerId)].filter(Boolean),
    ),
  );
  return selectRows(
    source.filter((row) => isSeasonWaiver(row.data)),
    requested,
    'waivers',
  ).flatMap(({ id, data }) => {
    const assignedTo =
      data.assignedTo === undefined
        ? ['all']
        : ids(data.assignedTo).filter(
            (target) => target === 'all' || subjects.has(target),
          );
    if (!assignedTo.length) return [];
    const identity = buildWaiverVersionIdentity({
      title: data.title,
      content: data.content,
      version: 1,
      waiverAudience: data.waiverAudience,
      assignedTo,
    });
    return [{ id, data: { ...identity, type: 'waiver', isActive: true } }];
  });
}

export function seasonFiles(source: SeasonRow[], requested: string[]) {
  return selectRows(
    source.filter((row) => reusableSeasonFile(row.data)),
    requested,
    'library files',
  );
}

export function rolloverTeams(
  scope: SeasonScope,
  available: string[],
  selected: string[],
) {
  const eligible = new Set(available);
  if (scope === 'school') return [...eligible].sort();
  if (
    !selected.length ||
    selected.some((id) => !eligible.has(id)) ||
    (scope === 'team' && selected.length !== 1)
  )
    throw new Error('Choose teams belonging to this workspace.');
  return [...new Set(selected)].sort();
}
