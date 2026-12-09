import { NextRequest, NextResponse } from 'next/server';
import { verifyFirebaseToken } from '@/lib/api-auth';
import {getSeasonAuthority, checkSeasonWrite, SeasonClosed} from '@/lib/server-season-access';
import {adminDb} from '@/lib/firebase-admin';
import { readJsonBodyWithLimit, RequestBodyError } from '@/lib/server-request-guards';

const ID_PATTERN = /^[A-Za-z0-9_-]{1,200}$/;

export async function PATCH(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(req, 8_000);
    const teamId = typeof body.teamId === 'string' && ID_PATTERN.test(body.teamId) ? body.teamId : '';
    if (!teamId) return NextResponse.json({ error: 'Invalid squad.' }, { status: 400 });
    const authority = await getSeasonAuthority(teamId, auth.uid, auth.role, req.headers,true, auth);
    if (!authority?.isStaff || authority.status !== 'current') {
      return NextResponse.json({ error: 'Only authorized squad staff can change parent access.' }, { status: 403 });
    }
    const updates: Record<string, boolean> = {};
    if (typeof body.parentChatEnabled === 'boolean') updates.parentChatEnabled = body.parentChatEnabled;
    if (typeof body.parentFeedEnabled === 'boolean') updates.parentFeedEnabled = body.parentFeedEnabled;
    if (typeof body.parentCommentsEnabled === 'boolean') updates.parentCommentsEnabled = body.parentCommentsEnabled;
    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No parent access setting was supplied.' }, { status: 400 });
    }
    await adminDb.runTransaction(async tx => {
      await checkSeasonWrite(tx, authority);
      tx.update(authority.stableTeamRef,{ ...updates, parentAccessUpdatedAt: new Date().toISOString(), parentAccessUpdatedBy: auth.uid });
    });
    return NextResponse.json({ ok: true, settings: updates });
  } catch (error) {
    if (error instanceof SeasonClosed) return NextResponse.json({error:error.message},{status:409});
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[teams/parent-access] Error:', error);
    return NextResponse.json({ error: 'Unable to update parent access.' }, { status: 500 });
  }
}
