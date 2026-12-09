import {currentSeasonWorkspace} from '@/lib/server-current-season';
import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import * as admin from 'firebase-admin';
import { verifyFirebaseToken } from '@/lib/api-auth';
import { adminDb, ensureAdminInit } from '@/lib/firebase-admin';
import { youthInvitationEmail } from '@/lib/email-templates';
import { getResend } from '@/lib/server-resend-client';
import {
  captureYouthInvitePlayerState,
  canRedeemYouthInvite,
  INVITE_PLAYER_FIELDS,
  youthInviteCanStartRotation,
  youthInviteCanResumeDelivery,
  youthInviteRollbackPlan,
  type YouthInvitePlayerState,
} from '@/lib/youth-invite-rotation';
import {
  enforcePublicRateLimit,
  enforceUserRateLimit,
  readJsonBodyWithLimit,
  RequestBodyError,
} from '@/lib/server-request-guards';

const TOKEN_PATTERN = /^[a-f0-9]{48}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const FROM = 'The Squad Pro <noreply@thesquad.pro>';

function cleanChildId(value: unknown): string | null {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(value)) return null;
  return value;
}

function inviteIsUsable(data: Record<string, any>): boolean {
  if (data.used === true || typeof data.expiresAt !== 'string') return false;
  const expiry = new Date(data.expiresAt).getTime();
  return Number.isFinite(expiry) && expiry > Date.now();
}

async function markYouthInviteDelivered(
  inviteRef: FirebaseFirestore.DocumentReference,
  playerRef: FirebaseFirestore.DocumentReference,
  token: string,
  previousInviteRef: FirebaseFirestore.DocumentReference | null,
): Promise<boolean> {
  return adminDb.runTransaction(async transaction => {
    const [inviteSnapshot, playerSnapshot] = await Promise.all([
      transaction.get(inviteRef),
      transaction.get(playerRef),
    ]);
    if (
      !inviteSnapshot.exists ||
      inviteSnapshot.data()?.token !== token ||
      playerSnapshot.data()?.inviteToken !== token
    ) {
      return false;
    }
    transaction.update(inviteRef, {
      deliveryStatus: 'delivered',
      deliveredAt: admin.firestore.FieldValue.serverTimestamp(),
      previousToken: admin.firestore.FieldValue.delete(),
      rollbackPlayerState: admin.firestore.FieldValue.delete(),
    });
    if (previousInviteRef) transaction.delete(previousInviteRef);
    return true;
  });
}

async function invitationWasConsumed(
  inviteRef: FirebaseFirestore.DocumentReference,
  timeoutMs = 750
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  do {
    const snapshot = await inviteRef.get();
    if (!snapshot.exists || !inviteIsUsable(snapshot.data() || {})) return true;
    if (Date.now() >= deadline) return false;
    await new Promise(resolve => setTimeout(resolve, 25));
  } while (true);
}

async function rollbackYouthInviteDelivery(
  inviteRef: FirebaseFirestore.DocumentReference,
  playerRef: FirebaseFirestore.DocumentReference,
  token: string,
  previousInviteRef: FirebaseFirestore.DocumentReference | null,
  previousInvite: Record<string, unknown> | null,
  previousPlayer: YouthInvitePlayerState,
) {
  await adminDb.runTransaction(async transaction => {
    const [inviteSnapshot, playerSnapshot] = await Promise.all([
      transaction.get(inviteRef),
      transaction.get(playerRef),
    ]);
    const plan = youthInviteRollbackPlan({
      currentToken: playerSnapshot.data()?.inviteToken,
      replacementToken: token,
      previousInvite,
      previousPlayer,
    });
    if (!plan) return;
    if (inviteSnapshot.exists && inviteSnapshot.data()?.token === token) {
      transaction.delete(inviteRef);
    }
    if (previousInviteRef && plan.restorePreviousInvite) {
      transaction.set(previousInviteRef, plan.restorePreviousInvite);
    }
    const restorePlayer = Object.fromEntries(INVITE_PLAYER_FIELDS.map(field => [
      field,
      Object.prototype.hasOwnProperty.call(plan.restorePlayer, field)
        ? plan.restorePlayer[field]
        : admin.firestore.FieldValue.delete(),
    ]));
    transaction.update(playerRef, restorePlayer);
  });
}

type AuthorizedMembershipBinding = {
  seasonId?: string;
  teamId: string;
  memberId: string;
};

function activeChildRosterBinding(
  childId: string,
  parentId: string,
  path: string,
  data: Record<string, any>
): AuthorizedMembershipBinding | null {
  const segments = path.split('/');
  const original = segments.length === 4 && segments[0] === 'teams' && segments[2] === 'members';
  const seasonal = segments.length === 6 && segments[0] === 'seasonWorkspaces' &&
    segments[2] === 'seasons' && segments[4] === 'seasonMembers';
  const memberId = cleanChildId(segments.at(-1));
  const teamId = cleanChildId(segments[1]);
  if ((!original && !seasonal) || !memberId || !teamId || data.parentId !== parentId ||
      data.status === 'removed' || data.isDeleted === true || (data.playerId !== childId && memberId !== childId)) return null;
  return {teamId,memberId,...(seasonal ? {seasonId:segments[3]} : {})};
}

async function findAuthorizedMemberships(
  childId: string,
  parentId: string
): Promise<AuthorizedMembershipBinding[]> {
  const sources = [adminDb.collectionGroup('members'),adminDb.collectionGroup('seasonMembers')];
  const candidates = await Promise.all(sources.map(source=>source.where('parentId','==',parentId).limit(200).get()));
  const possible = candidates.flatMap(snapshot=>snapshot.docs).map(row=>activeChildRosterBinding(childId,parentId,row.ref.path,row.data()))
    .filter((row):row is AuthorizedMembershipBinding=>row!==null);
  const teams = [...new Set(possible.map(binding=>binding.teamId))];
  const current = new Map(await Promise.all(teams.map(async teamId=>[teamId,(await currentSeasonWorkspace(teamId)).seasonId] as const)));
  return possible.filter(binding=>(binding.seasonId || 'original') === current.get(binding.teamId));
}

function readAuthorizedMemberships(value: unknown): AuthorizedMembershipBinding[] | null {
  // Invitations created before membership binding remain redeemable, but they
  // cannot mint team authority. Teamless children intentionally use [].
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  const bindings: AuthorizedMembershipBinding[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object') return null;
    const teamId = cleanChildId((candidate as Record<string, unknown>).teamId);
    const memberId = cleanChildId((candidate as Record<string, unknown>).memberId);
    if (!teamId || !memberId) return null;
    const storedSeason = (candidate as Record<string,unknown>).seasonId;
    const seasonId = storedSeason === undefined ? undefined : cleanChildId(storedSeason);
    if (storedSeason !== undefined && !seasonId) return null;
    bindings.push({ teamId, memberId, ...(seasonId ? {seasonId} : {}) });
  }
  return [...new Map(bindings.map(binding => [`${binding.teamId}/${binding.memberId}`, binding])).values()];
}

export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get('token') || '';
    if (!TOKEN_PATTERN.test(token)) {
      return NextResponse.json({ error: 'Invitation not found.' }, { status: 404 });
    }
    const rateLimit = await enforcePublicRateLimit(
      req,
      'youth-invite-lookup',
      30,
      10 * 60 * 1000,
      token
    );
    if (rateLimit) return rateLimit;
    const snapshot = await adminDb.collection('invites').doc(token).get();
    const data = snapshot.data() || {};
    if (!snapshot.exists || !inviteIsUsable(data)) {
      return NextResponse.json({ error: 'Invitation not found or expired.' }, { status: 404 });
    }

    return NextResponse.json({
      invite: {
        childFirstName:
          typeof data.childFirstName === 'string' ? data.childFirstName : 'Athlete',
        childLastName:
          typeof data.childLastName === 'string' ? data.childLastName : '',
      },
    });
  } catch (error: any) {
    console.error('[invites/youth GET] Error:', error?.message || error);
    return NextResponse.json({ error: 'Unable to verify this invitation.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;

  try {
    const rateLimit = await enforceUserRateLimit(
      auth.uid,
      'youth-invite-manage',
      10,
      60 * 60 * 1000
    );
    if (rateLimit) return rateLimit;
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(req, 16_000);
    const action = body.action;
    const childId = cleanChildId(body.childId);
    if (!childId || (action !== 'create' && action !== 'revoke')) {
      return NextResponse.json({ error: 'Invalid invitation request.' }, { status: 400 });
    }

    const playerRef = adminDb.collection('players').doc(childId);
    const playerSnapshot = await playerRef.get();
    const player = playerSnapshot.data() || {};
    if (
      !playerSnapshot.exists ||
      (auth.role !== 'superadmin' && player.parentId !== auth.uid)
    ) {
      return NextResponse.json({ error: 'Child profile not found.' }, { status: 404 });
    }

    if (action === 'revoke') {
      await adminDb.runTransaction(async transaction => {
        const freshPlayerSnapshot = await transaction.get(playerRef);
        const freshPlayer = freshPlayerSnapshot.data() || {};
        if (
          !freshPlayerSnapshot.exists ||
          (auth.role !== 'superadmin' && freshPlayer.parentId !== auth.uid)
        ) {
          throw new RequestBodyError('Child profile not found.', 404);
        }
        const currentToken = typeof freshPlayer.inviteToken === 'string' && TOKEN_PATTERN.test(freshPlayer.inviteToken)
          ? freshPlayer.inviteToken
          : null;
        const currentInviteRef = currentToken ? adminDb.collection('invites').doc(currentToken) : null;
        const currentInviteSnapshot = currentInviteRef ? await transaction.get(currentInviteRef) : null;
        const currentInvite = currentInviteSnapshot?.data() || {};
        const previousToken = currentInvite.deliveryStatus === 'pending' &&
          typeof currentInvite.previousToken === 'string' && TOKEN_PATTERN.test(currentInvite.previousToken)
          ? currentInvite.previousToken
          : null;
        const previousInviteRef = previousToken ? adminDb.collection('invites').doc(previousToken) : null;
        const previousInviteSnapshot = previousInviteRef ? await transaction.get(previousInviteRef) : null;

        if (currentInviteRef) transaction.delete(currentInviteRef);
        if (
          previousInviteRef &&
          previousInviteSnapshot?.data()?.childId === childId &&
          previousInviteSnapshot.data()?.parentId === freshPlayer.parentId
        ) {
          transaction.delete(previousInviteRef);
        }
        transaction.update(playerRef, {
          pendingInviteEmail: admin.firestore.FieldValue.delete(),
          inviteToken: admin.firestore.FieldValue.delete(),
          inviteSentAt: admin.firestore.FieldValue.delete(),
          inviteExpiresAt: admin.firestore.FieldValue.delete(),
        });
      });
      return NextResponse.json({ ok: true });
    }

    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : '';
    if (!EMAIL_PATTERN.test(email)) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
    }
    if (player.hasLogin === true || (typeof player.userId === 'string' && player.userId)) {
      return NextResponse.json(
        { error: 'This child already has a login.' },
        { status: 409 }
      );
    }

    const authorizedMemberships = await findAuthorizedMemberships(childId, auth.uid);
    const candidateToken = randomBytes(24).toString('hex');
    const sentAt = new Date().toISOString();
    const candidateExpiresAt = new Date(Date.now() + INVITE_LIFETIME_MS).toISOString();
    const candidateInviteRef = adminDb.collection('invites').doc(candidateToken);
    const rotation = await adminDb.runTransaction(async transaction => {
      const freshPlayerSnapshot = await transaction.get(playerRef);
      const freshPlayer = freshPlayerSnapshot.data() || {};
      if (
        !freshPlayerSnapshot.exists ||
        (auth.role !== 'superadmin' && freshPlayer.parentId !== auth.uid) ||
        freshPlayer.hasLogin === true ||
        (typeof freshPlayer.userId === 'string' && freshPlayer.userId)
      ) {
        throw new RequestBodyError('This child is no longer eligible for an invitation.', 409);
      }
      const previousPlayer = captureYouthInvitePlayerState(freshPlayer);
      const previousToken = typeof freshPlayer.inviteToken === 'string' && TOKEN_PATTERN.test(freshPlayer.inviteToken)
        ? freshPlayer.inviteToken
        : null;
      const previousInviteRef = previousToken ? adminDb.collection('invites').doc(previousToken) : null;
      const previousInviteSnapshot = previousInviteRef ? await transaction.get(previousInviteRef) : null;
      const previousInviteData = previousInviteSnapshot?.data() || null;
      if (previousInviteData && !youthInviteCanStartRotation(previousInviteData)) {
        if (!youthInviteCanResumeDelivery(previousInviteData, {
          childId,
          parentId: freshPlayer.parentId,
          email,
        })) {
          throw new RequestBodyError('An invitation delivery is already in progress.', 409);
        }
        const retainedToken = typeof previousInviteData.previousToken === 'string' &&
          TOKEN_PATTERN.test(previousInviteData.previousToken)
          ? previousInviteData.previousToken
          : null;
        const retainedInviteRef = retainedToken ? adminDb.collection('invites').doc(retainedToken) : null;
        const retainedInviteSnapshot = retainedInviteRef ? await transaction.get(retainedInviteRef) : null;
        const retainedInviteData = retainedInviteSnapshot?.data() || null;
        const rollbackPlayerState = previousInviteData.rollbackPlayerState;
        return {
          token: previousToken!,
          expiresAt: previousInviteData.expiresAt as string,
          inviteRef: previousInviteRef!,
          previousInviteRef: retainedInviteRef,
          previousInvite: retainedInviteSnapshot?.exists && retainedInviteData && inviteIsUsable(retainedInviteData)
            ? retainedInviteData
            : null,
          previousPlayer: rollbackPlayerState && typeof rollbackPlayerState === 'object'
            ? rollbackPlayerState as YouthInvitePlayerState
            : {},
          resumed: true,
        };
      }

      const previousInvite = previousInviteSnapshot?.exists && previousInviteData && inviteIsUsable(previousInviteData)
        ? previousInviteData
        : null;

      if (previousInviteRef && previousInviteData && !previousInvite) {
        transaction.delete(previousInviteRef);
      }

      transaction.create(candidateInviteRef, {
        token: candidateToken,
        childId,
        childFirstName: typeof freshPlayer.firstName === 'string' ? freshPlayer.firstName : 'Athlete',
        childLastName: typeof freshPlayer.lastName === 'string' ? freshPlayer.lastName : '',
        parentId: auth.uid,
        createdBy: auth.uid,
        email,
        authorizedMemberships,
        expiresAt: candidateExpiresAt,
        used: false,
        deliveryStatus: 'pending',
        ...(previousInvite ? { previousToken } : {}),
        rollbackPlayerState: previousPlayer,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      transaction.update(playerRef, {
        pendingInviteEmail: email,
        inviteToken: candidateToken,
        inviteSentAt: sentAt,
        inviteExpiresAt: candidateExpiresAt,
      });
      return {
        token: candidateToken,
        expiresAt: candidateExpiresAt,
        inviteRef: candidateInviteRef,
        previousInviteRef,
        previousInvite,
        previousPlayer,
        resumed: false,
      };
    });
    const { token, expiresAt, inviteRef } = rotation;

    const childName = [player.firstName, player.lastName]
      .filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
      .join(' ')
      .trim() || 'Athlete';
    const guardian = await adminDb.collection('users').doc(auth.uid).get();
    const guardianName = typeof guardian.data()?.fullName === 'string'
      ? guardian.data()!.fullName
      : '';
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://www.thesquad.pro').replace(/\/$/, '');
    const invitationLink = `${appUrl}/signup/youth?token=${encodeURIComponent(token)}`;
    const invitation = youthInvitationEmail({ childName, guardianName, invitationLink, expiresAt });
    let deliveryResult;
    try {
      deliveryResult = await getResend().emails.send({
        from: FROM,
        to: [email],
        subject: invitation.subject,
        html: invitation.html,
      });
    } catch (deliveryError) {
      // A transport exception is ambiguous: the provider may have accepted the
      // message before the connection failed. Keep the same pending token so a
      // same-recipient retry can resend/finalize it and an already-delivered
      // link remains redeemable.
      console.error('[invites/youth POST] Email delivery status unknown:', deliveryError);
      throw new RequestBodyError('Invitation delivery status is unknown. Retry to confirm delivery.', 503);
    }
    if (deliveryResult.error || !deliveryResult.data?.id) {
      if (!rotation.resumed) {
        await rollbackYouthInviteDelivery(
          inviteRef,
          playerRef,
          token,
          rotation.previousInviteRef,
          rotation.previousInvite,
          rotation.previousPlayer,
        );
      }
      console.error('[invites/youth POST] Email delivery rejected:', deliveryResult.error);
      throw new RequestBodyError('Invitation email delivery failed.', 502);
    }

    const delivered = await markYouthInviteDelivered(
      inviteRef,
      playerRef,
      token,
      rotation.previousInviteRef,
    );
    if (!delivered) {
      throw new RequestBodyError('The invitation was revoked before delivery completed.', 409);
    }

    return NextResponse.json({ ok: true, token, expiresAt });
  } catch (error: any) {
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[invites/youth POST] Error:', error?.message || error);
    return NextResponse.json({ error: 'Unable to update this invitation.' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  let createdUid: string | null = null;
  let redeemInviteRef: FirebaseFirestore.DocumentReference | null = null;
  try {
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(req, 16_000);
    const token = typeof body.token === 'string' ? body.token : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!TOKEN_PATTERN.test(token) || password.length < 8 || password.length > 128) {
      return NextResponse.json({ error: 'Invalid invitation or password.' }, { status: 400 });
    }
    const rateLimit = await enforcePublicRateLimit(
      req,
      'youth-invite-redeem',
      5,
      60 * 60 * 1000,
      token
    );
    if (rateLimit) return rateLimit;

    const inviteRef = adminDb.collection('invites').doc(token);
    redeemInviteRef = inviteRef;
    const inviteSnapshot = await inviteRef.get();
    const invite = inviteSnapshot.data() || {};
    if (!inviteSnapshot.exists || !inviteIsUsable(invite) || typeof invite.email !== 'string') {
      return NextResponse.json({ error: 'Invitation not found or expired.' }, { status: 404 });
    }

    ensureAdminInit();
    const displayName = `${invite.childFirstName || ''} ${invite.childLastName || ''}`.trim();
    const userRecord = await admin.auth().createUser({
      email: invite.email,
      password,
      displayName,
      // Possession of the single-use invitation delivered to this address is
      // the verification ceremony for a youth account.
      emailVerified: true,
    });
    createdUid = userRecord.uid;

    await adminDb.runTransaction(async transaction => {
      const [freshInviteSnapshot, playerSnapshot] = await Promise.all([
        transaction.get(inviteRef),
        transaction.get(adminDb.collection('players').doc(invite.childId)),
      ]);
      const freshInvite = freshInviteSnapshot.data() || {};
      const playerData = playerSnapshot.data() || {};
      const authorizedMemberships = readAuthorizedMemberships(freshInvite.authorizedMemberships);
      if (!freshInviteSnapshot.exists || !inviteIsUsable(freshInvite)) {
        throw new Error('Invitation no longer available.');
      }
      if (
        freshInvite.childId !== invite.childId ||
        freshInvite.email !== invite.email ||
        !playerSnapshot.exists ||
        !canRedeemYouthInvite(playerData, token) ||
        playerData.parentId !== freshInvite.parentId ||
        authorizedMemberships === null
      ) {
        throw new Error('Invitation data does not match the child profile.');
      }

      const retainedToken = typeof freshInvite.previousToken === 'string' && TOKEN_PATTERN.test(freshInvite.previousToken)
        ? freshInvite.previousToken
        : null;
      const retainedInviteRef = retainedToken ? adminDb.collection('invites').doc(retainedToken) : null;
      const retainedInviteSnapshot = retainedInviteRef ? await transaction.get(retainedInviteRef) : null;

      const boundMemberships = await Promise.all(authorizedMemberships.map(async binding => {
        const season = await currentSeasonWorkspace(binding.teamId,transaction);
        if ((binding.seasonId || 'original') !== season.seasonId) {
          throw new RequestBodyError('The season changed after this invitation was created. Request a new invitation.',409);
        }
        const memberRef = season.collection('members').doc(binding.memberId);
        const teamRef = adminDb.collection('teams').doc(binding.teamId);
        const [memberSnapshot, teamSnapshot] = await Promise.all([
          transaction.get(memberRef),
          transaction.get(teamRef),
        ]);
        const memberData = memberSnapshot.data() || {};
        const activeBinding = activeChildRosterBinding(
          freshInvite.childId,
          freshInvite.parentId,
          memberRef.path,
          memberData
        );
        if (
          !memberSnapshot.exists ||
          !teamSnapshot.exists ||
          !activeBinding ||
          activeBinding.teamId !== binding.teamId ||
          activeBinding.memberId !== binding.memberId
        ) {
          throw new RequestBodyError('The child roster membership changed after this invitation was created.', 409);
        }
        return { binding, memberData, season, team: teamSnapshot.data() || {} };
      }));

      const userRef = adminDb.collection('users').doc(userRecord.uid);
      const playerRef = adminDb.collection('players').doc(freshInvite.childId);
      const joinedAt = new Date().toISOString();
      transaction.create(userRef, {
        id: userRecord.uid,
        fullName: displayName,
        name: displayName,
        email: invite.email,
        role: 'youth_player',
        linkedPlayerId: freshInvite.childId,
        parentId: freshInvite.parentId,
        createdAt: joinedAt,
        avatarUrl: `https://picsum.photos/seed/${userRecord.uid}/150/150`,
        notificationInvitationPending: true, notificationsEnabled: true,
        upcomingEventNotificationsEnabled: true,
      });
      transaction.update(playerRef, {
        hasLogin: true,
        userId: userRecord.uid,
        loginEmail: invite.email,
        pendingInviteEmail: admin.firestore.FieldValue.delete(),
        inviteToken: admin.firestore.FieldValue.delete(),
        inviteSentAt: admin.firestore.FieldValue.delete(),
        inviteExpiresAt: admin.firestore.FieldValue.delete(),
      });
      // Legacy rosters may contain several active rows for one child in a squad.
      // Every binding above is revalidated, but the new account gets one projection per squad.
      const membershipsByTeam = new Map(boundMemberships.map(membership => [membership.binding.teamId, membership]));
      for (const { binding, memberData, team, season } of membershipsByTeam.values()) {
        if (!season.original) {
          transaction.update(season.collection('members').doc(binding.memberId),{userId:userRecord.uid});
          transaction.set(season.collection('access').doc(userRecord.uid),{memberId:binding.memberId});
        } else transaction.create(
          adminDb.collection('teams').doc(binding.teamId).collection('members').doc(userRecord.uid),
          {
            id: userRecord.uid,
            userId: userRecord.uid,
            name: displayName,
            email: invite.email,
            role: 'Member',
            position: 'Player',
            status: 'active',
            isDeleted: false,
            playerId: freshInvite.childId,
            parentId: freshInvite.parentId,
            teamId: binding.teamId,
            ownerUserId: team.ownerUserId || memberData.ownerUserId || null,
            joinedAt,
          }
        );
        transaction.create(
          adminDb.collection('users').doc(userRecord.uid).collection('teamMemberships').doc(binding.teamId),
          {
            teamId: binding.teamId,
            name: team.teamName || team.name || 'Squad',
            teamName: team.teamName || team.name || 'Squad',
            userId: userRecord.uid,
            status: 'active',
            role: 'Member',
            position: 'Player',
            playerId: freshInvite.childId,
            ownerUserId: team.ownerUserId || memberData.ownerUserId || null,
            planId: team.planId || null,
            plan_type: team.plan_type || 'free',
            isPro: team.isPro === true,
            isDemo: team.isDemo === true,
            outboundProvidersEnabled: team.outboundProvidersEnabled === true,
            type: team.type || 'team',
            ...(team.schoolId ? { schoolId: team.schoolId } : {}),
            joinedAt,
          }
        );
      }
      transaction.delete(inviteRef);
      if (
        retainedInviteRef &&
        retainedInviteSnapshot?.data()?.childId === freshInvite.childId &&
        retainedInviteSnapshot?.data()?.parentId === freshInvite.parentId
      ) {
        transaction.delete(retainedInviteRef);
      }
    });

    return NextResponse.json({
      ok: true,
      displayName,
      childFirstName:
        typeof invite.childFirstName === 'string' ? invite.childFirstName : 'Athlete',
    });
  } catch (error: any) {
    if (createdUid) {
      ensureAdminInit();
      await admin.auth().deleteUser(createdUid).catch(() => {});
    }
    if (error instanceof RequestBodyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const conflict =
      error?.code === 'auth/email-already-exists' ||
      error?.code === 'auth/email-already-in-use';
    if (conflict && redeemInviteRef && await invitationWasConsumed(redeemInviteRef)) {
      return NextResponse.json(
        { error: 'Invitation not found or expired.' },
        { status: 404 }
      );
    }
    console.error('[invites/youth PUT] Error:', error?.code || error?.message || error);
    return NextResponse.json(
      {
        error: conflict
          ? 'An account with this email already exists.'
          : 'Unable to create the youth account.',
      },
      { status: conflict ? 409 : 400 }
    );
  }
}
