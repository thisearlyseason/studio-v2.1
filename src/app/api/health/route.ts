import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const REVISION =
  process.env.K_REVISION ||
  process.env.GITHUB_SHA ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.VERCEL_DEPLOYMENT_ID ||
  process.env.VERCEL_URL ||
  'unknown';

export function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'the-squad-web',
      revision: REVISION,
      deploymentId: process.env.VERCEL_DEPLOYMENT_ID || null,
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    },
  );
}
