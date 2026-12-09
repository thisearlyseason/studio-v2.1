import type { DocumentReference, Transaction } from 'firebase-admin/firestore';
import { seasonCollectionName } from '@/lib/season-path';
import { adminDb } from '@/lib/firebase-admin';
import { isActiveTeamMembership } from '@/lib/team-membership-security';
import { hasStaffRole } from '@/lib/staff-position';

type SeasonAccess = Awaited<ReturnType<typeof getSeasonAuthority>>;
export class SeasonClosed extends Error {}
const original = 'original';

// Resolve the team's current pointer for callers that have no explicit selection.
// A header for another team must never redirect this team's operation.
export async function getSeasonAuthority(teamId: string, uid: string, role: string | undefined, headers: Headers, write: boolean, identity?: { email?: string; emailVerified?: boolean }) {
  const workspace = adminDb.collection('seasonWorkspaces').doc(teamId);
  const stableTeamRef = adminDb.collection('teams').doc(teamId);
  const [team, pointer] = await Promise.all([stableTeamRef.get(),workspace.get()]);
  if (!team.exists) return null;
  const current = pointer.data()?.currentSeasonId || original;
  const selected = headers?.get('x-squad-season-team') === teamId ? headers.get('x-squad-season') || current : current;
  if (typeof selected !== 'string' || !/^[a-zA-Z0-9_-]{1,200}$/.test(selected)) return null;
  const teamRef = selected === original ? stableTeamRef : workspace.collection('seasons').doc(selected);
  const season = selected === original ? null : await teamRef.get();
  if (season && (!season.exists || season.data()?.status === 'preparing')) return null;
  const status = selected === current ? 'current' : selected === original ? 'past' : season?.data()?.status;
  if (!['current','past','upcoming'].includes(status) || (write && status === 'past')) return null;
  const collection = (name: string) => teamRef.collection(selected === original ? name : seasonCollectionName(name));
  const members = collection('members');
  const direct = await members.doc(uid).get();
  const found = isActiveTeamMembership(direct.data()) && (!direct.data()?.userId || direct.data()?.userId === uid) ? direct :
    (await members.where('userId','==',uid).get()).docs.find(row => isActiveTeamMembership(row.data()));
  const teamData = team.data()!;
  const isOwner = teamData.ownerUserId === uid;
  const isSuperAdmin = role === 'superadmin';
  let isStaff = isOwner || isSuperAdmin || hasStaffRole(found?.data());
  if (status === 'upcoming' || (!found && !isStaff && (teamData.organizationHubId || teamData.schoolId))) {
    const { authority } = await import('./server-team-seasons');
    const { manage } = await authority(teamId, { uid, role, email:identity?.email, emailVerified:identity?.emailVerified });
    if (status === 'upcoming' && !manage) return null;
    isStaff ||= manage;
  }
  if (!found && !isStaff) {
    const linked = await Promise.all([
      members.where('parentId', '==', uid).get(),
      members.where('guardianIds', 'array-contains', uid).get(),
    ]);
    if (!linked.some(snapshot => snapshot.docs.some(row => isActiveTeamMembership(row.data())))) return null;
  }
  return {
    teamRef, collection, stableTeamRef, teamData, isOwner, isSuperAdmin, isStaff,
    member: found ? {ref:found.ref, data:found.data()!} : null,
    seasonId:selected, status, workspace, current,
  };
}

// Observe the pointer in the same transaction as the mutation, so starting a
// new season cannot race a request already in flight against the old season.
export async function checkSeasonWrite(tx: Transaction, access: Pick<NonNullable<SeasonAccess>,'workspace'|'current'|'seasonId'|'teamRef'>) {
  const pointer = await tx.get(access.workspace);
  if ((pointer.data()?.currentSeasonId || original) !== access.current) throw new SeasonClosed('The current season changed. Reopen the game or activity.');
  if (access.seasonId !== original) {
    const season = await tx.get(access.teamRef);
    if (!['current','upcoming'].includes(season.data()?.status)) throw new SeasonClosed('This season is read-only.');
  }
}

export function seasonGameTrackingRef(teamId: string, seasonId: string): DocumentReference {
  const root = adminDb.collection('teamGameTracking').doc(teamId);
  return seasonId === original ? root : root.collection('seasons').doc(seasonId);
}

// Collect writes while scheduling/validation runs, then commit together with
// a fresh season check. This also covers renumbering or deleting a series.
export function seasonBatch(access: NonNullable<SeasonAccess>) {
  const operations: Array<(tx: Transaction) => void> = [];
  return {
    set(ref: DocumentReference, data: FirebaseFirestore.DocumentData, options?: FirebaseFirestore.SetOptions) {
      operations.push(tx => { if (options) tx.set(ref,data,options); else tx.set(ref,data); });
    },
    delete(ref: DocumentReference) { operations.push(tx => { tx.delete(ref); }); },
    async commit() {
      await adminDb.runTransaction(async tx => {
        await checkSeasonWrite(tx,access);
        for (const apply of operations) apply(tx);
      });
    },
  };
}

// Cross-team chat channels first check their own membership rules. Resolve only
// the physical path here so those checks run against the correct roster.
export async function seasonDataScope(teamId: string, headers: Headers) {
  const workspace = adminDb.collection('seasonWorkspaces').doc(teamId);
  const pointer = await workspace.get();
  const current = String(pointer.data()?.currentSeasonId || original);
  const selected = headers?.get('x-squad-season-team') === teamId ? headers.get('x-squad-season') || current : current;
  if (selected !== current || !/^[\w-]{1,200}$/.test(selected)) throw new SeasonClosed('Open the current season to use team chat.');
  const stableTeamRef = adminDb.collection('teams').doc(teamId);
  const teamRef = selected === original ? stableTeamRef : workspace.collection('seasons').doc(selected);
  return {workspace, current, seasonId:selected, stableTeamRef, teamRef,
    collection:(name:string)=>teamRef.collection(selected===original?name:seasonCollectionName(name))};
}

export function seasonChild(ref: DocumentReference, name: string) {
  return ref.collection(ref.path.startsWith('seasonWorkspaces/') ? seasonCollectionName(name) : name);
}

export async function currentSeasonEvent(teamId: string, eventId: string) {
  const scope = await seasonDataScope(teamId, new Headers());
  return scope.collection('events').doc(eventId);
}

export async function checkCurrentEvent(tx: Transaction, teamId: string, event: DocumentReference) {
  const pointer = await tx.get(adminDb.collection('seasonWorkspaces').doc(teamId));
  const expected = event.path.startsWith('seasonWorkspaces/') ? event.path.split('/')[3] : original;
  if ((pointer.data()?.currentSeasonId || original) !== expected) throw new SeasonClosed('This season is read-only.');
}
