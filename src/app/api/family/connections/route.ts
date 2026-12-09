import { canConnectParent, canConnectYouth } from '@/lib/family-connection-eligibility';
import { currentSeasonWorkspace } from '@/lib/server-current-season';
import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyFirebaseToken, assertNonAnonymous } from '@/lib/api-auth';
import { adminDb, getAdminAuth } from '@/lib/firebase-admin';
import { isAccountAccessBlocked } from '@/lib/account-access-policy';
import { enforceUserRateLimit, readJsonBodyWithLimit, RequestBodyError } from '@/lib/server-request-guards';

const pending = () => adminDb.collection('family_connection_requests');
const ok = () => NextResponse.json({ ok: true });
const error = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const lifetime = 14 * 86400000;

async function actor(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  return assertNonAnonymous(auth) || (!auth.emailVerified ? error('Verify your account email first.', 403) : auth);
}

export async function GET(req: NextRequest) {
  const auth = await actor(req);
  if (auth instanceof NextResponse) return auth;
  if (req.nextUrl.searchParams.get('access') === '1') {
    const grant = await adminDb.collection('verified_family_guardians').doc(auth.uid).get();
    return NextResponse.json({ linked: grant.exists }, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  const rows = await pending().where('recipientId', '==', auth.uid).get();
  const requests = rows.docs.filter(row => row.get('expiresAt') > Date.now()).map(row => ({
    id: row.id, name: row.get('senderName'), email: row.get('senderEmail'), fromParent: row.get('parentId') === row.get('senderId'),
  }));
  return NextResponse.json({ requests }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest) {
  const auth = await actor(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(req, 2000);
    if (body.action === 'request') {
      const limit = await enforceUserRateLimit(auth.uid, 'family-connection', 12, 3600000);
      if (limit) return limit;
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email) || email.length > 254 || email === auth.email?.toLowerCase()) return error('Enter the other person’s account email.', 400);
      const self = (await adminDb.collection('users').doc(auth.uid).get()).data();
      if (!self || isAccountAccessBlocked(self) || self.isDemo || (!canConnectParent(self) && self.role !== 'youth_player')) return error('Use your parent or youth player account.', 403);
      const other = await getAdminAuth().getUserByEmail(email).catch(e => {
        if (e.code === 'auth/user-not-found') return null;
        throw e;
      });
      if (!other) return error('No Squad account uses that email. Check the spelling and re-enter the email used to sign in.', 404);
      if (other.disabled || !other.emailVerified || other.uid === auth.uid) return error('That account cannot receive a request. Check the sign-in email and make sure the account is verified.', 409);
      const fromParent = canConnectParent(self);
      const parentId = fromParent ? auth.uid : other.uid;
      const youthId = fromParent ? other.uid : auth.uid;
      const ref = pending().doc(createHash('sha256').update(JSON.stringify([parentId, youthId])).digest('hex'));
      const submitted = await adminDb.runTransaction(async tx => {
        const [parent, youth, players, existing] = await Promise.all([
          tx.get(adminDb.collection('users').doc(parentId)), tx.get(adminDb.collection('users').doc(youthId)),
          tx.get(adminDb.collection('players').where('userId', '==', youthId).limit(2)), tx.get(ref),
        ]);
        const p = parent.data(), y = youth.data(), player = players.docs[0]?.data();
        if (!p || !y || !player || players.size !== 1 || !canConnectParent(p) || !canConnectYouth(y, player.dateOfBirth) || p.isDemo || y.isDemo || isAccountAccessBlocked(p) || isAccountAccessBlocked(y) || y.parentId || player.parentId || player.guardianIds?.length) return false;
        if (existing.exists && existing.get('expiresAt') > Date.now()) return existing.get('senderId') === auth.uid;
        tx.set(ref, { parentId, youthId, playerId: players.docs[0].id, senderId: auth.uid, recipientId: other.uid, recipientEmail: email,
          senderEmail: auth.email, senderName: String(self.fullName || self.name || auth.email).slice(0, 120), expiresAt: Date.now() + lifetime });
        return true;
      });
      return submitted ? ok() : error('This account cannot receive a new family request. Check existing connections and requests, or re-enter the sign-in email.', 409);
    }
    if (!['accept', 'decline'].includes(String(body.action)) || typeof body.id !== 'string' || !/^[a-f0-9]{64}$/.test(body.id)) return error('Invalid family request.', 400);
    const ref = pending().doc(body.id);
    if (body.action === 'accept') {
      const pendingRequest = (await ref.get()).data();
      if (!pendingRequest || pendingRequest.recipientId !== auth.uid || pendingRequest.expiresAt <= Date.now()) return error('This family request is no longer available.', 409);
      const sender = await getAdminAuth().getUser(pendingRequest.senderId).catch(e => {
        if (e.code === 'auth/user-not-found') return null;
        throw e;
      });
      if (!sender || sender.disabled || !sender.emailVerified || sender.email?.toLowerCase() !== pendingRequest.senderEmail.toLowerCase()) return error('This family request is no longer available.', 409);
    }
    const accepted = await adminDb.runTransaction(async tx => {
      const request = (await tx.get(ref)).data();
      if (!request || request.recipientId !== auth.uid || request.recipientEmail !== auth.email?.toLowerCase() || request.expiresAt <= Date.now()) return false;
      if (body.action === 'decline') { tx.delete(ref); return true; }
      const parentRef = adminDb.collection('users').doc(request.parentId);
      const youthRef = adminDb.collection('users').doc(request.youthId);
      const [parent, youth, players] = await Promise.all([tx.get(parentRef), tx.get(youthRef),
        tx.get(adminDb.collection('players').where('userId', '==', request.youthId).limit(2))]);
      const p = parent.data(), y = youth.data(), profile = players.docs[0], data = profile?.data();
      if (!p || !y || !data || players.size !== 1 || profile.id !== request.playerId || !canConnectParent(p) || !canConnectYouth(y, data.dateOfBirth) ||
        p.isDemo || y.isDemo || isAccountAccessBlocked(p) || isAccountAccessBlocked(y) || y.parentId || data.parentId || data.guardianIds?.length) return false;
      const teams = Array.isArray(data.joinedTeamIds) ? [...new Set<string>(data.joinedTeamIds)] : [];
      const rosters = await Promise.all(teams.map(async teamId => {
        const season = await currentSeasonWorkspace(teamId, tx);
        return tx.get(season.collection('members').where('playerId', '==', profile.id));
      }));
      const members = rosters.flatMap(roster => roster.docs);
      if (members.some(member => (member.get('parentId') && member.get('parentId') !== request.parentId) || (member.get('userId') && member.get('userId') !== request.youthId))) return false;
      tx.set(adminDb.collection('verified_family_guardians').doc(request.parentId), { confirmedAt: Date.now() });
      tx.update(profile.ref, { parentId: request.parentId, isMinor: true });
      tx.update(youthRef, { parentId: request.parentId, linkedPlayerId: profile.id });
      for (const member of members) tx.update(member.ref, { parentId: request.parentId });
      tx.delete(ref);
      return true;
    });
    return accepted ? ok() : error('This family request is no longer available.', 409);
  } catch (e) {
    if (e instanceof RequestBodyError) return error(e.message, e.status);
    return error('Could not update the family connection. Please try again.', 500);
  }
}
