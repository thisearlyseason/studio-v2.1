import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyFirebaseToken } from '@/lib/api-auth';
import { eligibleStarterOrganizer, offerPreference } from '@/lib/starter-offers';

export async function GET(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  const eligible = await eligibleStarterOrganizer(auth.uid);
  const pref = (await offerPreference(auth.uid).get()).data();
  return NextResponse.json({ eligible, enabled: pref?.enabled === true && pref.email === auth.email?.toLowerCase() });
}

export async function POST(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  const input = await req.json().catch(() => null);
  if (typeof input?.enabled !== 'boolean') return NextResponse.json({ error: 'Choose an email preference.' }, { status: 400 });
  if (!auth.email || !auth.emailVerified || (input.enabled && !await eligibleStarterOrganizer(auth.uid)))
    return NextResponse.json({ error: 'A verified Starter organizer account is required.' }, { status: 403 });
  await offerPreference(auth.uid).set({
    enabled: input.enabled, email: auth.email.toLowerCase(), source: 'account_settings',
    notice: 'Two emails a month about paid plan features for Starter organizers.',
    updatedAt: FieldValue.serverTimestamp(),
  });
  return NextResponse.json({ enabled: input.enabled });
}
