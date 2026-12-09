import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import calendar from '../../../../../docs/marketing/email-calendar/campaigns.json';
import { adminDb } from '@/lib/firebase-admin';
import { parseNewsletterDraft } from '@/lib/newsletter-draft-validation';
import { renderNewsletterHtml, renderNewsletterText } from '@/lib/newsletter-content';
import { ensureNewsletterSegment, newsletterResendClient } from '@/lib/server-newsletter';

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get('authorization') || '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const today = new Date().toISOString().slice(0, 10);
  const issue = calendar.find(item => item.audience === 'newsletter' &&
    item.date.startsWith(today.slice(0, 7)) && item.date <= today);
  if (!issue) return NextResponse.json({ status: 'No issue due' });

  const draft = parseNewsletterDraft(issue.draft);
  if (!draft) throw new Error('Invalid scheduled newsletter');
  const ref = adminDb.collection('newsletter_campaigns').doc(issue.id);
  const lease = await adminDb.runTransaction(async transaction => {
    const data = (await transaction.get(ref)).data();
    if (data?.status === 'sent' || Number(data?.leaseUntil) > Date.now()) return null;
    transaction.set(ref, {
      ...draft, status: 'processing', leaseUntil: Date.now() + 120_000,
      createdAt: data?.createdAt || FieldValue.serverTimestamp(),
    }, { merge: true });
    return { broadcastId: String(data?.resendBroadcastId || '') };
  });
  if (!lease) return NextResponse.json({ status: 'Already handled' });

  const broadcasts = newsletterResendClient().broadcasts;
  try {
    let id = lease.broadcastId;
    if (!id) {
      // Persist the draft ID before requesting delivery so retries reuse the same broadcast.
      const created = await broadcasts.create({
        segmentId: await ensureNewsletterSegment(), from: 'The Squad <noreply@thesquad.pro>',
        name: issue.id, subject: draft.subject, previewText: draft.previewText,
        html: renderNewsletterHtml(draft), text: renderNewsletterText(draft), send: false,
      });
      if (!created.data?.id) throw new Error(created.error?.message || 'Broadcast creation failed');
      id = created.data.id;
      await ref.update({ resendBroadcastId: id });
    }
    const state = await broadcasts.get(id);
    if (!state.data) throw new Error(state.error?.message || 'Broadcast lookup failed');
    if (state.data.status === 'draft') {
      const sent = await broadcasts.send(id);
      if (sent.error) throw new Error(sent.error.message);
    } else if (state.data.status !== 'queued' && state.data.status !== 'sent') {
      throw new Error('Unexpected broadcast state');
    }
    await ref.update({ status: 'sent', sentAt: FieldValue.serverTimestamp(), leaseUntil: 0 });
    return NextResponse.json({ status: 'Submitted', campaignId: issue.id });
  } catch (error) {
    console.error('[Monthly newsletter]', issue.id, error);
    await ref.update({ status: 'failed', leaseUntil: 0 });
    return NextResponse.json({ error: 'Newsletter delivery pending retry' }, { status: 503 });
  }
}
