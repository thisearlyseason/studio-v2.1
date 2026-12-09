import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { assertNonAnonymous, verifyFirebaseToken } from '@/lib/api-auth';
import { verificationEmail } from '@/lib/email-templates';
import { recordPendingAthlete } from '@/lib/record-pending-athlete';
import { teamInvitationPath } from '@/lib/team-invitation-path';
import { adminDb, ensureAdminInit } from '@/lib/firebase-admin';
import { getResend } from '@/lib/server-resend-client';
import { isApprovedLocalMailSink } from '@/lib/server-outbound-provider-policy';
import { sendHostedQaVerificationEmail } from '@/lib/server-qa-verification-email';
import {
  enforceUserRateLimit,
  readJsonBodyWithLimit,
  RequestBodyError,
} from '@/lib/server-request-guards';

const FROM = 'The Squad Pro <noreply@thesquad.pro>';

export async function POST(req: NextRequest) {
  const authResult = await verifyFirebaseToken(req, { allowUnverifiedEmail: true });
  if (authResult instanceof NextResponse) return authResult;
  const anonymousError = assertNonAnonymous(authResult);
  if (anonymousError) return anonymousError;
  if (!authResult.email || authResult.email.length > 254) {
    return NextResponse.json({ error: 'A valid account email is required.' }, { status: 400 });
  }

  try {
    const body = await readJsonBodyWithLimit<{ name?: unknown; invitation?: unknown }>(req, 4_000);
    const name =
      typeof body.name === 'string' && body.name.trim().length <= 120
        ? body.name.trim()
        : '';
    const rateLimit = await enforceUserRateLimit(
      authResult.uid,
      'verification-email',
      5,
      15 * 60 * 1000
    );
    if (rateLimit) return rateLimit;

    ensureAdminInit();
    const account = await admin.auth().getUser(authResult.uid);
    if (account.email !== authResult.email) {
      return NextResponse.json({ error: 'Account email mismatch.' }, { status: 403 });
    }
    if (account.emailVerified) {
      return NextResponse.json({ success: true, alreadyVerified: true });
    }

    const invitation = teamInvitationPath(body.invitation);
    if (invitation) {
      await adminDb.collection('verification_invitation_returns').doc(authResult.uid).set({
        invitation,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      await recordPendingAthlete(authResult.uid, invitation).catch(() => console.error('[Verification Email] Pending roster recording failed.'));
    }

    if (await sendHostedQaVerificationEmail(req)) {
      return NextResponse.json({ success: true, transport: 'firebase-qa' });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.thesquad.pro';
    const firebaseLink = await admin.auth().generateEmailVerificationLink(authResult.email, {
      url: `${appUrl}/login?verified=1`,
    });
    if (isApprovedLocalMailSink()) {
      return NextResponse.json({ success: true, transport: 'memory-sink' });
    }
    const code = new URL(firebaseLink).searchParams.get('oobCode');
    if (!code) throw new Error('Verification provider returned an incomplete link.');
    const verificationLink = new URL('/confirm-email', appUrl);
    verificationLink.hash = new URLSearchParams({code}).toString();
    const email = verificationEmail({
      name: name || account.displayName || '',
      email: authResult.email,
      verificationLink: verificationLink.href,
    });
    const { data, error } = await getResend().emails.send({
      from: FROM,
      to: [authResult.email],
      subject: email.subject,
      html: email.html,
      text: email.text,
    });
    if (error) {
      console.error('[Resend] Verification email error:', error);
      return NextResponse.json({ error: 'Email delivery failed.' }, { status: 502 });
    }
    return NextResponse.json({ success: true, id: data?.id });
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const providerCode = typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
    if (providerCode === 'auth/invalid-continue-uri' || providerCode === 'auth/unauthorized-continue-uri') {
      console.error('[Verification Email] Firebase continue URL is not authorized:', error);
      return NextResponse.json(
        { error: 'Email verification configuration is invalid.' },
        { status: 503 }
      );
    }
    console.error('[Verification Email] Error:', error);
    return NextResponse.json({ error: 'Unable to send verification email.' }, { status: 500 });
  }
}


export async function GET(req: NextRequest) {
  const account = await verifyFirebaseToken(req);
  if (account instanceof NextResponse) return account;
  const record = await adminDb.collection('verification_invitation_returns').doc(account.uid).get();
  const data = record.data();
  const invitation = data?.expiresAt?.toMillis() > Date.now() ? teamInvitationPath(data?.invitation) : null;
  return NextResponse.json({ invitation }, { headers: { 'Cache-Control': 'private, no-store' } });
}
