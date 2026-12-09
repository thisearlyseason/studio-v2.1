import { createHash } from 'node:crypto';
import type { Transaction } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { currentSeasonWorkspace } from './server-current-season';
import { isActiveTeamMembership } from './team-membership-security';
import { checkStatus, isCoachProfile, safetyChecks, type CoachSafetyRecords } from './coach-safety';

type Season = Awaited<ReturnType<typeof currentSeasonWorkspace>>;

export function safetyPreference(teamId: string, uid: string) {
  const id = createHash('sha256').update(JSON.stringify([teamId, uid])).digest('hex');
  return adminDb.collection('coachSafetyReminderPreferences').doc(id);
}

export async function isSafetyAdmin(tx: Transaction, season: Season, owner: unknown, uid: string, role?: string) {
  if (owner === uid || role === 'superadmin') return true;
  const members = season.collection('members');
  const [direct, linked] = await Promise.all([tx.get(members.doc(uid)), tx.get(members.where('userId','==',uid))]);
  return [direct, ...linked.docs].some(doc => {
    const row = doc.data();
    return isActiveTeamMembership(row) && (row?.userId === uid || (!row?.userId && doc.id === uid)) && String(row?.role).toLowerCase() === 'admin';
  });
}

export function safetyDate(zone: unknown, now = new Date()) {
  try { return now.toLocaleDateString('sv-SE', { timeZone: typeof zone === 'string' ? zone : 'UTC' }); }
  catch { return now.toISOString().slice(0, 10); }
}

export async function coachOverview(tx: Transaction, season: Season, teamId: string, today: string) {
  const roster = await tx.get(season.collection('members'));
  const coaches = roster.docs.filter(doc => isActiveTeamMembership(doc.data()) && isCoachProfile(doc.data()));
  const records = adminDb.collection('teamCoachSafety').doc(teamId).collection('coachChecks');
  return Promise.all(coaches.map(async doc => {
    const member = doc.data();
    const subject = member.userId ? 'user-' + member.userId : 'roster-' + season.seasonId + ':' + doc.id;
    const checks: CoachSafetyRecords = (await tx.get(records.doc(subject))).data()?.checks || {};
    return { memberId: doc.id, subject, name: String(member.name || 'Coach'), checks: safetyChecks.map(check => ({
      id: check.id, label: check.label, status: checkStatus(checks[check.id],today), renewal: checks[check.id]?.renewal || '',
    })) };
  }));
}
