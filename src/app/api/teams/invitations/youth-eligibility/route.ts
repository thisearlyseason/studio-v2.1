import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { invitationState } from '@/lib/team-invitation-record';
import { enforceUserRateLimit, readJsonBodyWithLimit, RequestBodyError } from '@/lib/server-request-guards';

export async function POST(req: NextRequest) {
  try {
    const limited = await enforceUserRateLimit(req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown', 'youth-invitation-check', 24, 3600000);
    if (limited) return limited;
    const body = await readJsonBodyWithLimit<Record<string,unknown>>(req, 1200);
    const denied = () => NextResponse.json({error:'Check the invitation from your coach. For a personal invitation, use the email it was sent to.'}, {status:403});
    if (typeof body.code === 'string' && /^[A-Z0-9_-]{4,32}$/.test(body.code)) {
      const hits = await Promise.all(['code','inviteCode','teamCode'].map(field => adminDb.collection('teams').where(field,'==',body.code).limit(2).get()));
      const teams = new Map(hits.flatMap(hit => hit.docs.map(doc => [doc.id,doc.data()] as const)));
      const team = [...teams.values()][0];
      return teams.size === 1 && team && !team.isDemo && !team.isArchived && team.isActive !== false && team.rapidJoinEnabled !== false
        ? NextResponse.json({ok:true}) : denied();
    }
    if (typeof body.id !== 'string' || !/^[a-f0-9]{48}$/.test(body.id) || typeof body.email !== 'string') return denied();
    const invitation = (await adminDb.collection('team_invitations').doc(body.id).get()).data();
    if (!invitation || invitationState(invitation) !== 'outstanding' || !['player','either'].includes(invitation.role) || invitation.guardianMember || invitation.email !== body.email.trim().toLowerCase()) return denied();
    const team = (await adminDb.collection('teams').doc(invitation.teamId).get()).data();
    if (!team || team.isDemo || team.isActive === false || team.isArchived || team.rapidJoinEnabled === false) return denied();
    return NextResponse.json({ok:true});
  } catch (e) {
    return NextResponse.json({error:'Could not check this invitation.'},{status:e instanceof RequestBodyError ? e.status : 500});
  }
}
