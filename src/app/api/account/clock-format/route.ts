import { NextRequest, NextResponse } from 'next/server';
import { verifyFirebaseToken } from '@/lib/api-auth';
import { adminDb } from '@/lib/firebase-admin';
import { readJsonBodyWithLimit, RequestBodyError } from '@/lib/server-request-guards';

async function preference(request: NextRequest, write: boolean) {
  const user = await verifyFirebaseToken(request);
  if (user instanceof Response) return user;
  const ref = adminDb.collection('users').doc(user.uid).collection('preferences').doc('clock');
  try {
    if (write) {
      const {format} = await readJsonBodyWithLimit<Record<string,unknown>>(request, 128);
      if (format !== '12' && format !== '24') return NextResponse.json({error:'Invalid clock format.'},{status:400});
      await ref.set({format});
    }
    const value = write ? undefined : (await ref.get()).get('format');
    return NextResponse.json(write ? {saved:true} : {format:value === '24' ? '24' : '12'}, {headers:{'Cache-Control':'private, no-store'}});
  } catch (error) {
    return NextResponse.json({error:'Clock preference unavailable.'},{status:error instanceof RequestBodyError ? error.status : 503});
  }
}
export const GET = (request: NextRequest) => preference(request, false);
export const PUT = (request: NextRequest) => preference(request, true);
