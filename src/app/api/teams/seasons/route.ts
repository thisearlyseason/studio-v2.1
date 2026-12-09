import { NextRequest, NextResponse } from 'next/server';
import { assertNonAnonymous, verifyFirebaseToken } from '@/lib/api-auth';
import {
  readJsonBodyWithLimit,
  RequestBodyError,
  enforceUserRateLimit,
} from '@/lib/server-request-guards';
import { handleSeasonRequest, SeasonError } from '@/lib/server-team-seasons';

export async function POST(request: NextRequest) {
  const auth = await verifyFirebaseToken(request);
  if (auth instanceof NextResponse) return auth;
  const denied = assertNonAnonymous(auth);
  if (denied) return denied;
  try {
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(
      request,
      1_000_000,
    );
    if (['create', 'activate', 'rename', 'edit', 'delete'].includes(String(body?.action))) {
      const limited = await enforceUserRateLimit(
        auth.uid,
        'season-management',
        60,
        60 * 60 * 1000,
      );
      if (limited) return limited;
    }
    return NextResponse.json(await handleSeasonRequest(auth, body), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    if (error instanceof SeasonError || error instanceof RequestBodyError)
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    console.error('[teams/seasons]', error);
    return NextResponse.json(
      { error: 'Unable to complete the season request. You can retry safely.' },
      { status: 500 },
    );
  }
}
