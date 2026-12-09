import { FieldValue } from 'firebase-admin/firestore';
import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyFirebaseToken } from '@/lib/api-auth';
import { adminDb } from '@/lib/firebase-admin';
import { currentSeasonWorkspace } from '@/lib/server-current-season';
import { enforceUserRateLimit, readJsonBodyWithLimit, RequestBodyError } from '@/lib/server-request-guards';

const error = (message: string, status: number) => NextResponse.json({ error: message }, { status });

export async function POST(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(req, 2048);
    const invitations = adminDb.collection('coachInvitations');
    const limited = await enforceUserRateLimit(auth.uid, 'coach-invitations', 60, 3600000);
    if (limited) return limited;
    if (body.action === 'create' || body.action === 'disableShared') {
      const shared = body.mode === 'shared' || body.action === 'disableShared';
      const email = String(body.email || '').trim().toLowerCase();
      const teamId = String(body.teamId || '');
      if (!/^[\w-]{1,200}$/.test(teamId) || (!shared && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))) return error('Enter a valid coach email and team.', 400);
      const ref = invitations.doc(randomBytes(24).toString('hex'));
      return await adminDb.runTransaction(async tx => {
        const team = (await tx.get(adminDb.collection('teams').doc(teamId))).data();
        if (!team || (team.ownerUserId !== auth.uid && auth.role !== 'superadmin')) return error('Team owner access required.', 403);
        if (team.isArchived || team.isActive === false || team.rapidJoinEnabled === false) return error('Team invitations are disabled.', 409);
        const season = await currentSeasonWorkspace(teamId, tx);
        const control = adminDb.collection('coachInviteControls').doc(teamId);
        if (shared) {
          const oldId = (await tx.get(control)).get('invitationId');
          if (oldId) tx.update(invitations.doc(oldId), { state: 'revoked' });
          tx.set(control, { invitationId: body.action === 'disableShared' ? null : ref.id });
          if (body.action === 'disableShared') return NextResponse.json({ disabled: true });
        }
        tx.create(ref, { teamId, seasonId: season.seasonId, ...(shared ? { mode: 'shared', reusable: true } : { email }), role: 'coach', state: 'outstanding', createdBy: auth.uid, expiresAt: Date.now() + 7 * 86400000 });
        return NextResponse.json({ id: ref.id });
      });
    }
    if (body.action !== 'accept' || typeof body.invitationId !== 'string' || !/^[a-f0-9]{48}$/.test(body.invitationId)) return error('Invalid coach invitation.', 400);
    const ref = invitations.doc(body.invitationId);
    return await adminDb.runTransaction(async tx => {
      const invite = (await tx.get(ref)).data();
      if (!invite || !auth.emailVerified || !auth.email || (invite.mode !== 'shared' && invite.email !== auth.email.toLowerCase())) return error('Sign in with the verified email address your team owner invited.', 403);
      const { teamId } = invite;
      const team = (await tx.get(adminDb.collection('teams').doc(teamId))).data();
      const season = await currentSeasonWorkspace(teamId, tx);
      if (!team || team.isArchived || team.isActive === false || team.rapidJoinEnabled === false || season.seasonId !== invite.seasonId || invite.state !== 'outstanding' || invite.expiresAt <= Date.now()) return error('This coach invitation is no longer active.', 410);
      const userRef = adminDb.collection('users').doc(auth.uid);
      const user = (await tx.get(userRef)).data();
      if (!user || user.role === 'youth_player' || auth.role === 'youth_player') return error('An adult account is required to coach.', 403);
      const members = season.collection('members');
      const direct = await tx.get(members.doc(auth.uid));
      if (direct.exists && direct.get('userId') && direct.get('userId') !== auth.uid) return error('Contact your team owner to review your roster entry.', 409);
      const linked = direct.exists ? null : await tx.get(members.where('userId', '==', auth.uid));
      if (invite.reusable && (direct.get('status') === 'removed' || direct.get('isDeleted') === true || linked?.docs.some(doc => doc.get('status') === 'removed' || doc.get('isDeleted') === true))) return error('Ask the team owner to reinstate your membership.', 403);
      const receipt = ref.collection('acceptances').doc(auth.uid);
      if (invite.reusable && (await tx.get(receipt)).exists) return NextResponse.json({ success: true, teamId });
      const member = direct.exists ? direct : linked?.docs.find(doc => doc.get('status') !== 'removed' && !doc.get('isDeleted'));
      const memberRef = member?.ref || direct.ref;
      const membership = userRef.collection('teamMemberships').doc(teamId);
      const index = (await tx.get(membership)).data();
      const active = { teamId, status: 'active', isDeleted: false, enrollmentRole: FieldValue.delete() };
      tx.set(memberRef, { ...active, id: memberRef.id, userId: auth.uid, email: auth.email, name: member?.data()?.name || user.name || auth.name || auth.email, role: member?.data()?.role === 'Admin' ? 'Admin' : 'Staff', position: 'Coach' }, { merge: true });
      tx.set(membership, { ...active, role: index?.role === 'Admin' ? 'Admin' : 'Staff', name: team.name || team.teamName || 'Team', position: 'Coach', type: team.type || 'team', joinedAt: index?.joinedAt || Date.now(), isPro: team.isPro === true, planId: team.planId || 'free' }, { merge: true });
      if (!season.original) tx.set(season.collection('access').doc(auth.uid), { memberId: memberRef.id });
      if (invite.reusable) tx.create(receipt, { acceptedBy: auth.uid, joinedAt: Date.now(), memberId: memberRef.id });
      else tx.update(ref, { state: 'joined', joinedAt: Date.now(), acceptedBy: auth.uid });
      return NextResponse.json({ success: true, teamId });
    });
  } catch (e) {
    return error('Unable to process the coach invitation.', e instanceof RequestBodyError ? e.status : 503);
  }
}
