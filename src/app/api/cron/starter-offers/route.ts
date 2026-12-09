import { createHash, timingSafeEqual } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { FieldPath } from 'firebase-admin/firestore';
import { NextRequest, NextResponse } from 'next/server';
import calendar from '../../../../../docs/marketing/email-calendar/campaigns.json';
import { adminDb } from '@/lib/firebase-admin';
import { eligibleStarterOrganizer } from '@/lib/starter-offers';
import { newsletterResendClient, newsletterUnsubscribeUrl } from '@/lib/server-newsletter';
import { parseNewsletterDraft } from '@/lib/newsletter-draft-validation';
import { renderNewsletterHtml, renderNewsletterText } from '@/lib/newsletter-content';

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const expected = Buffer.from('Bearer ' + process.env.CRON_SECRET);
  const actual = Buffer.from(req.headers.get('authorization') || '');
  if (!process.env.CRON_SECRET || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const today = new Date().toISOString().slice(0, 10);
  const issue = calendar.find(item => item.audience === 'starter-offer' && item.date === today);
  if (!issue) return NextResponse.json({ status: 'No offer due' });
  const draft = parseNewsletterDraft(issue.draft);
  if (!draft) throw new Error('Invalid Starter offer');
  const job = adminDb.collection('starter_offer_campaigns').doc(issue.id);
  const state = (await job.get()).data();
  if (state?.complete) return NextResponse.json({ status: 'Complete' });
  let query = adminDb.collection('starter_offer_preferences').where('enabled', '==', true).orderBy(FieldPath.documentId()).limit(10);
  if (state?.cursor) query = query.startAfter(state.cursor);
  const prefs = await query.get();
  const resend = newsletterResendClient();
  for (const pref of prefs.docs) {
    const email = pref.data().email;
    if (typeof email !== 'string' || !await eligibleStarterOrganizer(pref.id)) continue;
    const user = await getAuth().getUser(pref.id).catch(error => {
      if (error.code === 'auth/user-not-found') return null;
      throw error;
    });
    if (!user || user.disabled || !user.emailVerified || user.email?.toLowerCase() !== email) continue;
    const digest = createHash('sha256').update(email).digest('hex');
    const delivered = job.collection('deliveries').doc(digest);
    if ((await delivered.get()).exists) continue;
    const contact = await resend.contacts.get({ email });
    if (contact.error && contact.error.statusCode !== 404) throw new Error('Unable to check email preferences');
    if (contact.data?.unsubscribed) continue;
    const consent = (await pref.ref.get()).data();
    if (!consent?.enabled || consent.email !== email) continue;
    const identity = 'starter-offers-' + createHash('sha256').update(pref.id).digest('hex');
    const signed = new URL(newsletterUnsubscribeUrl(identity));
    const unsubscribe = new URL('/api/starter-offers/unsubscribe', 'https://www.thesquad.pro');
    unsubscribe.searchParams.set('uid', pref.id);
    unsubscribe.searchParams.set('token', signed.searchParams.get('token')!);
    const reason = 'You opted in to organizer upgrade emails in The Squad. Gameday Sports, Drumheller, Alberta, Canada.';
    const response = await resend.emails.send({
      from: 'The Squad <noreply@thesquad.pro>', to: email, subject: draft.subject,
      html: renderNewsletterHtml(draft, unsubscribe.href, reason),
      text: renderNewsletterText(draft, unsubscribe.href) + '\n' + reason,
      headers: { 'List-Unsubscribe': '<' + unsubscribe.href + '>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    }, { idempotencyKey: issue.id + '-' + digest });
    if (response.error || !response.data) throw new Error('Starter offer delivery pending retry');
    await delivered.set({ providerId: response.data.id, submittedAt: new Date() });
  }
  await job.set({ cursor: prefs.docs.at(-1)?.id || state?.cursor || null, complete: prefs.size < 10, updatedAt: new Date() }, { merge: true });
  return NextResponse.json({ processed: prefs.size });
}
