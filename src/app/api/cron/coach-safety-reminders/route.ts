import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import type { DocumentReference } from 'firebase-admin/firestore';
import { adminDb, getAdminAuth } from '@/lib/firebase-admin';
import { getResend } from '@/lib/server-resend-client';
import { currentSeasonWorkspace } from '@/lib/server-current-season';
import { isAccountAccessBlocked } from '@/lib/account-access-policy';
import { coachOverview, isSafetyAdmin, safetyDate } from '@/lib/server-coach-safety-overview';

export const maxDuration = 60;
const hash = (parts: string[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

async function remind(ref: DocumentReference, uid: string, now: number) {
  const account = await getAdminAuth().getUser(uid).catch(error => {
    if (error.code === 'auth/user-not-found') return null;
    throw error;
  });
  const pending = await adminDb.runTransaction(async tx => {
    const preference = (await tx.get(ref)).data();
    if (!preference || preference.uid !== uid || preference.nextRunAt > now) return null;
    const teamId: string = preference.teamId;
    const team = (await tx.get(adminDb.collection('teams').doc(teamId))).data();
    const profile = (await tx.get(adminDb.collection('users').doc(uid))).data();
    const season = await currentSeasonWorkspace(teamId, tx);
    if (!account || account.disabled || !account.emailVerified || !account.email || !profile || isAccountAccessBlocked(profile) ||
        !team || team.isArchived || team.isActive === false || team.isDemo || team.outboundProvidersEnabled === false ||
        !await isSafetyAdmin(tx, season, team.ownerUserId, uid, account.customClaims?.role)) {
      tx.delete(ref);
      return null;
    }
    const today = safetyDate(team.timeZone, new Date(now));
    const coaches = await coachOverview(tx, season, teamId, today);
    const ids = new Set(coaches.flatMap(coach => coach.checks.filter(c => c.status === 'Due today' || c.status === 'Overdue')
      .map(check => hash([teamId, uid, coach.subject, check.id, check.renewal]))));
    const receipts = await Promise.all([...ids].sort().map(id => tx.get(ref.collection('deliveries').doc(id))));
    const unsent = receipts.filter(snapshot => !snapshot.exists).slice(0, 100).map(snapshot => snapshot.ref);
    // Lease a pending delivery. A retry uses the same provider idempotency key.
    const tomorrow = new Date(now); tomorrow.setUTCHours(16,0,0,0);
    if (tomorrow.getTime() <= now) tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
    tx.update(ref, { nextRunAt: unsent.length ? now + 15 * 60000 : tomorrow.getTime() });
    return unsent.length ? { email: account.email, teamId, teamName: String(team.name || team.teamName || 'Your team'), unsent } : null;
  });
  if (!pending) return false;
  const { email, teamId, teamName, unsent } = pending;
  const link = new URL('/coaches-corner', 'https://www.thesquad.pro');
  link.searchParams.set('tab','safety'); link.searchParams.set('safetyTeam',teamId);
  const response = await getResend().emails.send({
    from: 'The Squad Pro <noreply@thesquad.pro>', to: email, subject: 'Coach safety renewal reminder',
    text: teamName + ' has ' + unsent.length + ' coach safety ' + (unsent.length === 1 ? 'check' : 'checks') +
      ' due for renewal. Sign in to see which checks need attention.\n\n' + link.href +
      '\n\nYou can turn off your email reminders in the coach safety overview.',
  }, { idempotencyKey: 'coach-safety-' + hash(unsent.map(doc => doc.id)) });
  if (response.error || !response.data?.id) throw new Error('Reminder delivery was not confirmed.');
  const batch = adminDb.batch();
  for (const doc of unsent) batch.set(doc, { sentAt: now, providerId: response.data.id });
  await batch.commit();
  return true;
}

export async function GET(req: NextRequest) {
  const expected = Buffer.from('Bearer ' + process.env.CRON_SECRET);
  const received = Buffer.from(req.headers.get('authorization') || '');
  if (!process.env.CRON_SECRET || received.length !== expected.length || !timingSafeEqual(expected, received)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const now = Date.now();
  const due = await adminDb.collection('coachSafetyReminderPreferences').where('nextRunAt','<=',now).orderBy('nextRunAt').limit(80).get();
  let sent = 0, failed = 0;
  for (let i = 0; i < due.size; i += 8) {
    const results = await Promise.allSettled(due.docs.slice(i,i+8).map(doc => remind(doc.ref, doc.data().uid, now)));
    for (const result of results) {
      if (result.status === 'rejected') failed++;
      else if (result.value) sent++;
    }
  }
  return NextResponse.json({ sent, failed }, { status: failed ? 503 : 200 });
}
