import { NextRequest, NextResponse } from 'next/server';
import { coachOverview, isSafetyAdmin, safetyDate, safetyPreference } from '@/lib/server-coach-safety-overview';
import { verifyFirebaseToken } from '@/lib/api-auth';
import { adminDb } from '@/lib/firebase-admin';
import { currentSeasonWorkspace } from '@/lib/server-current-season';
import { isActiveTeamMembership } from '@/lib/team-membership-security';
import { readJsonBodyWithLimit, RequestBodyError } from '@/lib/bounded-json';
import { isCoachProfile, safetyChecks, validateCheck, type CheckFields } from '@/lib/coach-safety';

const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function POST(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(req, 4096);
    const { teamId, memberId, action } = body || {};
    const validId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,200}$/.test(id);
    if (!validId(teamId) || (!validId(memberId) && action !== 'overview' && action !== 'preferences') || !['overview','preferences','read','save','clear'].includes(String(action))) return json({ error: 'Invalid team or coach request.' }, 400);
    return await adminDb.runTransaction(async tx => {
      const team = (await tx.get(adminDb.collection('teams').doc(teamId))).data();
      if (!team) return json({ error: 'Team unavailable.' }, 404);
      const season = await currentSeasonWorkspace(teamId, tx);
      if (req.headers.get('x-squad-season-team') === teamId && req.headers.get('x-squad-season') !== season.seasonId) return json({ error: 'Open the current season to view coach safety records.' }, 409);
      const members = season.collection('members');
      if (!await isSafetyAdmin(tx, season, team.ownerUserId, auth.uid, auth.role)) return json({ error: 'Team administrator access required.' }, 403);
      if (action === 'overview' || action === 'preferences') {
        const pref = safetyPreference(teamId, auth.uid);
        const enabled = (await tx.get(pref)).exists;
        if (action === 'preferences') {
          if (typeof body.enabled !== 'boolean') return json({ error: 'Choose a reminder preference.' }, 400);
          if (body.enabled && (!auth.email || !auth.emailVerified)) return json({ error: 'Verify your account email to receive reminders.' }, 400);
          if (body.enabled && !enabled) tx.create(pref, { teamId, uid: auth.uid, nextRunAt: Date.now() });
          if (!body.enabled && enabled) tx.delete(pref);
          return json({ enabled: body.enabled });
        }
        const coaches = await coachOverview(tx, season, teamId, safetyDate(team.timeZone));
        return json({ enabled, coaches: coaches.map(({ subject, ...row }) => row) });
      }
      if (!validId(memberId)) return json({ error: 'Invalid coach.' }, 400);
      const coach = (await tx.get(members.doc(memberId))).data();
      if (!isActiveTeamMembership(coach) || !isCoachProfile(coach)) return json({ error: 'Active coach profile required.' }, 404);
      const subject = coach?.userId ? 'user-' + coach.userId : 'roster-' + season.seasonId + ':' + memberId;
      const ref = adminDb.collection('teamCoachSafety').doc(teamId).collection('coachChecks').doc(subject);
      const snapshot = await tx.get(ref);
      const checks = snapshot.data()?.checks || {};
      const revisions = snapshot.data()?.revisions || {};
      if (action === 'read') return json({ checks, revisions });
      const check = safetyChecks.find(c => c.id === body.checkId);
      if (!check) return json({ error: 'Unknown safety check.' }, 400);
      const revision = revisions[check.id] || 0;
      if (body.revision !== revision) return json({ error: 'Another admin updated this check. Reload the checks before saving.' }, 409);
      const updatedAt = new Date().toISOString();
      const recordedBy = auth.name || auth.email || auth.uid;
      const next = { ...checks };
      if (action === 'clear') {
        delete next[check.id];
      } else {
        const data = body.fields as Partial<CheckFields> | null;
        if (!data || [data.completed, data.renewal, data.reviewer, data.version].some(v => typeof v !== 'string')) return json({ error: 'Incomplete check details.' }, 400);
        const fields = { completed: data.completed!, renewal: data.renewal!, reviewer: data.reviewer!.trim(), version: data.version!.trim() };
        const problem = validateCheck(check.id, fields, updatedAt.slice(0,10));
        if (problem) return json({ error: problem }, 400);
        next[check.id] = { ...fields, updatedAt, recordedBy, revision: revision + 1 };
      }
      const nextRevisions = { ...revisions, [check.id]: revision + 1 };
      tx.set(ref, { checks: next, revisions: nextRevisions });
      tx.create(ref.collection('changes').doc(), { checkId: check.id, action, actorUid: auth.uid, updatedAt, previous: checks[check.id] || null, current: next[check.id] || null });
      return json({ checks: next, revisions: nextRevisions });
    });
  } catch (err) {
    return json({ error: 'Could not load or save coach safety checks.' }, err instanceof RequestBodyError ? err.status : 503);
  }
}
