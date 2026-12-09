import { ESIGN_CONSENT_VERSION } from '@/lib/esign-consent';
import { createHash, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { assertNonAnonymous, verifyFirebaseToken } from '@/lib/api-auth';
import { safeJoinPosition } from '@/lib/account-membership-policy';
import { enforceUserRateLimit, readJsonBodyWithLimit, RequestBodyError } from '@/lib/server-request-guards';
import { hasStaffRole } from '@/lib/staff-position';
import { currentSeasonWorkspace } from '@/lib/server-current-season';
import { permitsLegacyOrPaidPortals } from '@/lib/public-portal-data';
import { buildWaiverVersionIdentity, canonicalWaiverRecordMatches, validateWaiverSignatureInput } from '@/lib/waiver-security';

const ID_PATTERN = /^[A-Za-z0-9_-]{1,200}$/;
const CODE_PATTERN = /^[A-Z0-9_-]{4,32}$/;

function requestKey(req: NextRequest, suffix: string) {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return `${(forwarded || 'local').slice(0, 100)}:${suffix}`;
}

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function teamAcceptsRegistrations(data: FirebaseFirestore.DocumentData) {
  return data.isArchived !== true && data.isActive !== false && data.rapidJoinEnabled !== false;
}

function teamAcceptsPublicRapidJoin(data: FirebaseFirestore.DocumentData) {
  return teamAcceptsRegistrations(data) &&
    permitsLegacyOrPaidPortals(data.planId, data.plan_type, data.subscriptionPlanId);
}

async function findTeamByCode(code: string) {
  const matches = await Promise.all(['code','teamCode','inviteCode'].map(field =>
    adminDb.collection('teams').where(field,'==',code).limit(2).get()
  ));
  const teams = new Map(matches.flatMap(result=>result.docs.map(team=>[team.id,team] as const)));
  return teams.size===1 ? teams.values().next().value : null;
}

function readCode(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')?.trim().toUpperCase() || '';
  return CODE_PATTERN.test(code) ? code : '';
}

export async function GET(req: NextRequest) {
  const teamId = req.nextUrl.searchParams.get('teamId') || '';
  const code = readCode(req);

  // Shared rapid-join links must resolve before the recipient signs in. The
  // team ID and invite code are both required and must identify the same team.
  if (teamId) {
    try {
      if (!ID_PATTERN.test(teamId) || !code) {
        return NextResponse.json({ error: 'Invalid or incomplete squad invitation.' }, { status: 400 });
      }
      const limited = await enforceUserRateLimit(requestKey(req, teamId), 'rapid-join-session', 20, 60 * 60 * 1000);
      if (limited) return limited;

      const teamRef = adminDb.collection('teams').doc(teamId);
      const team = await teamRef.get();
      const teamData = team.data() || {};
      const validCodes = [teamData.teamCode, teamData.code, teamData.inviteCode]
        .map(value => String(value || '').trim().toUpperCase())
        .filter(Boolean);
      if (!team.exists || !validCodes.includes(code) || !teamAcceptsPublicRapidJoin(teamData)) {
        return NextResponse.json({ error: 'This squad invitation is invalid or no longer active.' }, { status: 404 });
      }

      const season = await currentSeasonWorkspace(teamId);
      const waiverQuery = await season.collection('documents').where('isActive', '==', true).limit(20).get();
      const waiver = waiverQuery.docs.find(snapshot => {
        const data = snapshot.data();
        return data.type === 'waiver' && data.waiverAudience !== 'team' && (!Array.isArray(data.assignedTo) || data.assignedTo.includes('all'));
      });
      const waiverIdentity = waiver ? buildWaiverVersionIdentity({
        title: waiver.data().title, content: waiver.data().content, version: waiver.data().version,
        waiverAudience: waiver.data().waiverAudience, assignedTo: waiver.data().assignedTo,
      }) : null;
      const sessionToken = randomBytes(32).toString('base64url');
      const expiresAt = Timestamp.fromMillis(Date.now() + 15 * 60 * 1000);
      await adminDb.collection('team_join_sessions').doc(tokenHash(sessionToken)).set({
        teamId, seasonId: season.seasonId,
        ...(waiver && waiverIdentity ? { waiverId: waiver.id, waiverVersion: waiverIdentity.version, waiverTextHash: waiverIdentity.textHash } : {}),
        expiresAt,
        createdAt: FieldValue.serverTimestamp(),
      });

      return NextResponse.json({
        data: {
          team: { id: team.id, name: String(teamData.teamName || teamData.name || 'Squad') },
          waiver: waiver && waiverIdentity ? {
            id: waiver.id,
            title: waiverIdentity.title,
            content: waiverIdentity.content.slice(0, 50_000),
            version: waiverIdentity.version,
            textHash: waiverIdentity.textHash,
          } : null,
          sessionToken,
          expiresAt: expiresAt.toDate().toISOString(),
        },
      });
    } catch (error) {
      console.error('[teams/join] Session error:', error);
      return NextResponse.json({ error: 'Unable to open this squad invitation.' }, { status: 500 });
    }
  }

  // The dashboard's code preview remains authenticated and returns only the
  // minimal squad identity needed for its confirmation dialog.
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  return previewTeamCode(auth.uid, code);
}

async function previewTeamCode(uid:string,code:string) {
  if (!CODE_PATTERN.test(code)) return NextResponse.json({ error: 'Enter a valid squad code.' }, { status: 400 });
  const limited = await enforceUserRateLimit(uid, 'team-join-preview', 30, 10 * 60 * 1000);
  if (limited) return limited;
  const teamSnapshot = await findTeamByCode(code);
  if (!teamSnapshot) return NextResponse.json({ error: 'Squad code not found.' }, { status: 404 });
  const team = teamSnapshot.data() || {};
  if (!teamAcceptsRegistrations(team)) {
    return NextResponse.json({ error: 'Squad code not found.' }, { status: 404 });
  }
  return NextResponse.json({ teamId: teamSnapshot.id, teamName: String(team.name || team.teamName || 'Squad') });
}

export async function POST(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  const nonAnonymous = assertNonAnonymous(auth);
  if (nonAnonymous) return nonAnonymous;

  try {
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(req, 8_000);
    if (body.action==='preview') return previewTeamCode(auth.uid,typeof body.code==='string'?body.code.trim().toUpperCase():'');
    const limited = await enforceUserRateLimit(auth.uid, 'team-join', 10, 60 * 60 * 1000);
    if (limited) return limited;
    const usePendingSignupCode = body.usePendingSignupCode === true;
    const userRef = adminDb.collection('users').doc(auth.uid);
    const initialUserSnapshot = usePendingSignupCode ? await userRef.get() : null;
    const initialUser = initialUserSnapshot?.data() || {};
    if (usePendingSignupCode && initialUser.role !== 'adult_player') {
      return NextResponse.json({ ok: true, pendingEnrollment: false });
    }
    const invitationId = typeof body.invitationId === 'string' && /^[a-f0-9]{48}$/.test(body.invitationId) ? body.invitationId : '';
    const invitationRef = invitationId ? adminDb.collection('team_invitations').doc(invitationId) : null;
    const invitation = invitationRef ? (await invitationRef.get()).data() : null;
    if (invitationRef && (!invitation || !auth.emailVerified || !auth.email || invitation.email !== auth.email.toLowerCase())) {
      return NextResponse.json({ error: 'Sign in with the email address that received this invitation.' }, { status: 403 });
    }
    const submittedCode = typeof body.code === 'string' ? body.code : '';
    const pendingCode = typeof initialUser.pendingTeamJoinCode === 'string' ? initialUser.pendingTeamJoinCode : '';
    const code = (usePendingSignupCode ? pendingCode : submittedCode).trim().toUpperCase();
    if (usePendingSignupCode && !code) {
      return NextResponse.json({ ok: true, pendingEnrollment: false });
    }
    const sessionToken = typeof body.sessionToken === 'string' ? body.sessionToken.trim() : '';
    const submittedPlayerId = typeof body.playerId === 'string' ? body.playerId : '';
    // The dashboard represents self-enrollment as p_<authenticated uid>.
    // Normalize that UI identifier to the server's self path so it is not
    // mistaken for a guardian attempting to enroll a linked child.
    const requestedPlayerId = submittedPlayerId === `p_${auth.uid}` ? '' : submittedPlayerId;
    const parentEnrollment = body.enrollmentIntent === 'parent';
    if (parentEnrollment && (requestedPlayerId || usePendingSignupCode)) {
      return NextResponse.json({ error: 'Choose your own account to join as a parent.' }, { status: 400 });
    }
    const requestedPlayerEnrollment = body.enrollmentIntent === 'player' || sessionToken.length >= 32;
    const selfPlayers = requestedPlayerId || parentEnrollment
      ? null
      : await adminDb.collection('players').where('userId', '==', auth.uid).limit(2).get();
    if (selfPlayers && selfPlayers.size > 1) {
      return NextResponse.json({ error: 'Your athlete profile needs account support before joining a squad.' }, { status: 409 });
    }
    if (invitation?.targetPlayerId && selfPlayers?.docs[0] && selfPlayers.docs[0].id !== invitation.targetPlayerId) {
      return NextResponse.json({error:'Your account has an athlete profile already. Ask your coach to reconcile the roster entries before joining.'},{status:409});
    }
    const playerId = invitation?.targetPlayerId || requestedPlayerId || selfPlayers?.docs[0]?.id || `p_${auth.uid}`;
    const joiningLinkedChild = requestedPlayerId.length > 0;
    if ((!invitationRef && !CODE_PATTERN.test(code) && sessionToken.length < 32) || !ID_PATTERN.test(playerId)) {
      return NextResponse.json({ error: 'A valid squad invitation and athlete are required.' }, { status: 400 });
    }

    const sessionRef = sessionToken
      ? adminDb.collection('team_join_sessions').doc(tokenHash(sessionToken))
      : null;
    const session = sessionRef ? await sessionRef.get() : null;
    const sessionData = session?.data() || {};
    const sessionExpiry = typeof sessionData.expiresAt?.toMillis === 'function' ? sessionData.expiresAt.toMillis() : 0;
    if (sessionRef && (!session?.exists || !ID_PATTERN.test(String(sessionData.teamId || '')) || sessionExpiry < Date.now())) {
      return NextResponse.json({ error: 'This squad invitation has expired. Open the shared link again.' }, { status: 410 });
    }

    const teamSnapshot = invitation ? await adminDb.collection('teams').doc(invitation.teamId).get() : sessionRef
      ? await adminDb.collection('teams').doc(String(sessionData.teamId)).get()
      : await findTeamByCode(code);
    if (!teamSnapshot?.exists) return NextResponse.json({ error: 'Squad invitation not found.' }, { status: 404 });
    const team = teamSnapshot.data() || {};
    if (!teamAcceptsRegistrations(team) || (sessionRef && !teamAcceptsPublicRapidJoin(team))) {
      return NextResponse.json({ error: 'This squad is not accepting new members.' }, { status: 409 });
    }

    const now = new Date().toISOString();
    const season = await currentSeasonWorkspace(teamSnapshot.id);
    if (sessionRef && (sessionData.seasonId || 'original') !== season.seasonId ||
        invitation && (invitation.seasonId || 'original') !== season.seasonId) {
      return NextResponse.json({error:'This invitation belongs to a previous season. Request a current invitation.'},{status:410});
    }
    const members = season.collection('members');
    const direct = joiningLinkedChild ? null : await members.doc(auth.uid).get();
    const existingSelfMembership = direct?.exists && (!direct.data()?.userId || direct.data()?.userId === auth.uid) ? direct :
      joiningLinkedChild ? null : (await members.where('userId','==',auth.uid).limit(10).get()).docs[0];
    if ((requestedPlayerEnrollment || parentEnrollment) && hasStaffRole(existingSelfMembership?.data())) {
      return NextResponse.json({ error: 'You already have staff access to this squad.' }, { status: 409 });
    }
    const playerRef = adminDb.collection('players').doc(playerId);
    const memberRef = invitation?.playerMember ? members.doc(invitation.playerMember) : existingSelfMembership?.ref
      || members.doc(joiningLinkedChild ? playerId : auth.uid);
    const membershipRef = userRef.collection('teamMemberships').doc(teamSnapshot.id);
    const requiredWaiverId = String(sessionData.waiverId || '');
    const acceptanceRecord = body.waiverAcceptance && typeof body.waiverAcceptance === 'object' && !Array.isArray(body.waiverAcceptance)
      ? body.waiverAcceptance as Record<string, unknown>
      : null;
    if (requiredWaiverId && !acceptanceRecord) {
      return NextResponse.json({ error: 'Review and sign the current waiver before joining.' }, { status: 409 });
    }
    if (acceptanceRecord && acceptanceRecord.consentVersion !== ESIGN_CONSENT_VERSION) return NextResponse.json({ error: 'Review and accept the current electronic signature consent.' }, { status: 400 });
    const { consentVersion, ...waiverFields } = acceptanceRecord || {};
    const waiverInput = acceptanceRecord ? validateWaiverSignatureInput({
      teamId: teamSnapshot.id, memberId: memberRef.id, ...waiverFields,
    }) : null;
    if (requiredWaiverId && waiverInput?.documentId !== requiredWaiverId) {
      return NextResponse.json({ error: 'The required waiver changed. Reopen the invitation and review it again.' }, { status: 409 });
    }
    const waiverRef = waiverInput ? season.collection('documents').doc(waiverInput.documentId) : null;
    const versionKey = waiverInput ? `${waiverInput.documentId}_v${waiverInput.expectedVersion}` : '';
    const signatureRef = waiverInput ? memberRef.collection(season.name('signatures')).doc(versionKey) : null;
    const archiveRef = waiverInput ? season.collection('archived_waivers').doc(`receipt_${versionKey}_${memberRef.id}`) : null;
    const protocolRef = waiverInput ? season.collection('protocol_signatures').doc(`${versionKey}_${auth.uid}_${memberRef.id}`) : null;
    const certificateRef = waiverInput ? season.collection('files').doc(`cert_${memberRef.id}_${versionKey}`) : null;

    const result = await adminDb.runTransaction(async transaction => {
      if (!await season.isCurrent(transaction)) return 'expired';
      const actorAccess = !season.original ? season.collection('access').doc(auth.uid) : null;
      const priorAccess = actorAccess ? await transaction.get(actorAccess) : null;
      const [userSnapshot, memberSnapshot, playerSnapshot, freshSession, freshTeamSnapshot, freshWaiver] = await Promise.all([
        transaction.get(userRef),
        transaction.get(memberRef),
        transaction.get(playerRef),
        sessionRef ? transaction.get(sessionRef) : Promise.resolve(null),
        transaction.get(teamSnapshot.ref),
        waiverRef ? transaction.get(waiverRef) : Promise.resolve(null),
      ]);
      if (!sessionRef && !invitationRef && ![freshTeamSnapshot.data()?.code,
        freshTeamSnapshot.data()?.teamCode, freshTeamSnapshot.data()?.inviteCode].some(value=>typeof value==='string' && value.trim().toUpperCase()===code)) return 'inactive';
      if (memberSnapshot.exists && (memberSnapshot.data()?.status === 'removed' || memberSnapshot.data()?.isDeleted === true)) return 'removed';
      if (!joiningLinkedChild && memberSnapshot.data()?.userId && memberSnapshot.data()?.userId !== auth.uid) return 'association_changed';
      let needsApproval = false;
      let guardianLink: {member:FirebaseFirestore.DocumentReference;player:FirebaseFirestore.DocumentReference} | null = null;
      if (invitationRef) {
        const record = (await transaction.get(invitationRef)).data();
        if (!record || record.teamId !== teamSnapshot.id || record.email !== auth.email?.toLowerCase() || record.state === 'revoked' || record.expiresAt <= Date.now()) return 'expired';
        if (record.state === 'joined') {
          const index = (await transaction.get(membershipRef)).data();
          const roster = memberSnapshot.data();
          const role = parentEnrollment ? 'parent' : 'player';
          if (roster && index && index.status !== 'removed' && !index.isDeleted &&
              roster.enrollmentRole === role && index.enrollmentRole === role) {
            return { state:'existing' as const, waiverAlreadySigned:false };
          }
        }
        if (record.playerMember) {
          const roster = memberSnapshot.data();
          const profile = playerSnapshot.data();
          if (joiningLinkedChild || parentEnrollment || record.playerMember!==memberRef.id || !roster || !profile ||
              roster.status==='removed' || roster.isDeleted || roster.playerId!==playerRef.id || record.targetPlayerId!==playerRef.id ||
              String(roster.email || '').trim().toLowerCase()!==record.email ||
              (roster.userId && roster.userId!==auth.uid) || (profile.userId && profile.userId!==auth.uid) ||
              (!profile.userId && ((profile.isMinor && userSnapshot.data()?.role !== 'youth_player') || profile.guardianIds?.length || profile.parentId || !Array.isArray(profile.joinedTeamIds) || profile.joinedTeamIds.length!==1 || profile.joinedTeamIds[0]!==teamSnapshot.id))) return 'association_changed';
        }
        needsApproval = record.requiresApproval===true && record.approved!==true;
        if (record.guardianMember) {
          const member = members.doc(record.guardianMember);
          const roster = (await transaction.get(member)).data();
          if (!parentEnrollment || !roster?.playerId || roster.status==='removed' || roster.isDeleted || (roster.parentId && roster.parentId!==auth.uid) ||
              String(roster.parentEmail||'').trim().toLowerCase()!==record.email) return 'association_changed';
          const player = adminDb.collection('players').doc(roster.playerId);
          const profile = (await transaction.get(player)).data();
          if (!profile || (profile.parentId && profile.parentId!==auth.uid) ||
            (!profile.parentId && (!Array.isArray(profile.joinedTeamIds) || profile.joinedTeamIds.length!==1 || profile.joinedTeamIds[0]!==teamSnapshot.id))) return 'association_changed';
          guardianLink={member,player};
        }
        if ((record.role === 'parent' && !parentEnrollment) || (record.role === 'player' && (parentEnrollment || !requestedPlayerEnrollment))) return 'wrong_role';
      }
      if (!freshTeamSnapshot.exists || !teamAcceptsRegistrations(freshTeamSnapshot.data() || {}) ||
          (sessionRef && !teamAcceptsPublicRapidJoin(freshTeamSnapshot.data() || {}))) return 'inactive';
      if (sessionRef) {
        const freshSessionData = freshSession?.data() || {};
        const freshExpiry = typeof freshSessionData.expiresAt?.toMillis === 'function' ? freshSessionData.expiresAt.toMillis() : 0;
        if (!freshSession?.exists || freshSessionData.teamId !== teamSnapshot.id || freshExpiry < Date.now()) return 'expired';
        if (String(freshSessionData.waiverId || '') !== requiredWaiverId ||
            (requiredWaiverId && (freshSessionData.waiverVersion !== waiverInput?.expectedVersion || freshSessionData.waiverTextHash !== waiverInput?.expectedTextHash))) return 'waiver_changed';
      }

      const user = userSnapshot.data() || {};
      if (usePendingSignupCode && (
        user.role !== 'adult_player' ||
        String(user.pendingTeamJoinCode || '').trim().toUpperCase() !== code
      )) return 'pending_unavailable';
      const existingPlayer = parentEnrollment ? {} : playerSnapshot.data() || {};
      if (joiningLinkedChild && existingPlayer.parentId !== auth.uid) throw new Error('CHILD_FORBIDDEN');
      if ((requestedPlayerEnrollment || parentEnrollment) && hasStaffRole(memberSnapshot.data())) throw new Error('STAFF_MEMBERSHIP_EXISTS');
      if (parentEnrollment && (user.role === 'youth_player' || auth.role === 'youth_player')) return 'youth_parent';
      const position = parentEnrollment ? 'Parent' : safeJoinPosition({
        profileRole: user.role,
        joiningLinkedChild,
        requestedPlayerEnrollment,
      });
      const teamRole = !joiningLinkedChild && (parentEnrollment || requestedPlayerEnrollment)
        ? { enrollmentRole: parentEnrollment ? 'parent' : 'player' }
        : {};
      const profileName = String(user.name || user.fullName || '').trim();
      const authenticatedName = String(auth.name || '').trim();
      const accountName = user.isBetaTester === true
        ? authenticatedName || profileName
        : profileName || authenticatedName;
      const displayName = String(
        existingPlayer.firstName
          ? `${existingPlayer.firstName} ${existingPlayer.lastName || ''}`.trim()
          : accountName || auth.email?.split('@')[0] || 'Athlete'
      );
      const avatar = String(user.avatar || user.avatarUrl || '');
      let waiverAlreadySigned = false;
      let waiverReceipt: Record<string, unknown> | null = null;
      let signatureSnapshot: FirebaseFirestore.DocumentSnapshot | null = null;
      let archiveSnapshot: FirebaseFirestore.DocumentSnapshot | null = null;
      let protocolSnapshot: FirebaseFirestore.DocumentSnapshot | null = null;
      let certificateSnapshot: FirebaseFirestore.DocumentSnapshot | null = null;
      if (waiverInput && waiverRef && signatureRef && archiveRef && protocolRef && certificateRef) {
        const waiverData = freshWaiver?.data() || {};
        if (!freshWaiver?.exists || waiverData.type !== 'waiver' || waiverData.isActive === false) return 'waiver_changed';
        const identity = buildWaiverVersionIdentity({
          title: waiverData.title, content: waiverData.content, version: waiverData.version,
          waiverAudience: waiverData.waiverAudience, assignedTo: waiverData.assignedTo,
        });
        if (identity.waiverAudience !== 'participant' || !identity.assignedTo.includes('all') ||
            waiverInput.expectedVersion !== identity.version || waiverInput.expectedTextHash !== identity.textHash) return 'waiver_changed';
        [signatureSnapshot, archiveSnapshot, protocolSnapshot, certificateSnapshot] = await Promise.all([
          transaction.get(signatureRef), transaction.get(archiveRef), transaction.get(protocolRef), transaction.get(certificateRef),
        ]);
        waiverReceipt = {
          consentVersion,
          documentId: waiverInput.documentId, version: identity.version, textHash: identity.textHash,
          waiverTitle: identity.title, waiverText: identity.content, waiverAudience: identity.waiverAudience,
          assignedTo: identity.assignedTo, teamId: teamSnapshot.id, memberId: memberRef.id,
          subjectPlayerId: parentEnrollment ? null : playerId, signedBy: auth.uid, signedByParent: joiningLinkedChild,
          signerName: waiverInput.signatureName, signedAt: now, immutable: true,
        };
        for (const snapshot of [signatureSnapshot, archiveSnapshot, protocolSnapshot]) {
          if (snapshot?.exists && !canonicalWaiverRecordMatches(snapshot.data() || {}, waiverReceipt)) throw new Error('WAIVER_RECEIPT_CONFLICT');
        }
        waiverAlreadySigned = Boolean(signatureSnapshot?.exists);
      }
      if (invitationRef && needsApproval) {
        transaction.update(invitationRef,{state:'pending approval',remindAt:null});
        return 'awaiting_approval';
      }
      if (guardianLink) {
        transaction.update(guardianLink.player,{parentId:auth.uid});
        transaction.update(guardianLink.member,{parentId:auth.uid});
      }
      if (!parentEnrollment && !playerSnapshot.exists) {
        const [firstName = 'Athlete', ...lastName] = displayName.split(/\s+/).filter(Boolean);
        transaction.create(playerRef, {
          id: playerId, firstName, lastName: lastName.join(' '), userId: auth.uid,
          parentId: null, isMinor: user.role === 'youth_player', hasLogin: true, createdAt: now, joinedTeamIds: [teamSnapshot.id],
        });
      } else if (!parentEnrollment) {
        transaction.set(playerRef, {
          ...(!joiningLinkedChild ? { userId: auth.uid, hasLogin: true } : {}),
          joinedTeamIds: FieldValue.arrayUnion(teamSnapshot.id), updatedAt: now,
        }, { merge: true });
      }
      transaction.set(memberRef, {
        ...(memberSnapshot.data() || {}),
        id: memberRef.id, userId: existingPlayer.userId || (joiningLinkedChild ? null : auth.uid), playerId: parentEnrollment ? null : playerId, teamId: teamSnapshot.id,
        ...teamRole,
        name: displayName, avatar, parentId: existingPlayer.parentId || null, role: 'Member', position, jersey: '',
        status: 'active', joinedAt: memberSnapshot.data()?.joinedAt || now,
      }, { merge: true });
      if (waiverInput && waiverReceipt && signatureRef && archiveRef && protocolRef && certificateRef) {
        if (!signatureSnapshot?.exists) transaction.create(signatureRef, {
          id: `sig_${versionKey}_${memberRef.id}`, docId: waiverInput.documentId, userId: auth.uid,
          userName: displayName, signature: waiverInput.signatureName, signatureName: waiverInput.signatureName,
          parentUserId: joiningLinkedChild ? auth.uid : null, timestamp: now, ...waiverReceipt,
        });
        if (!archiveSnapshot?.exists) transaction.create(archiveRef, { id: archiveRef.id, title: waiverReceipt.waiverTitle, type: 'Team Document', memberName: displayName, ...waiverReceipt });
        if (!protocolSnapshot?.exists) transaction.create(protocolRef, { protocolId: waiverInput.documentId, docId: waiverInput.documentId, ...waiverReceipt });
        if (!certificateSnapshot?.exists) transaction.create(certificateRef, {
          id: certificateRef.id, name: `Signed Certificate: ${waiverReceipt.waiverTitle}`, category: 'Signed Certificate',
          url: '#', type: 'cert', size: '1kb', date: now, teamName: String(team.name || team.teamName || 'Squad'),
          waiverType: 'General', resolvedMemberName: displayName, resolvedDocTitle: waiverReceipt.waiverTitle,
          documentId: waiverInput.documentId, memberId: memberRef.id, version: waiverReceipt.version,
          signedAt: now, signedByParent: joiningLinkedChild,
        });
      }
      if (actorAccess && (!joiningLinkedChild || !priorAccess?.exists)) transaction.set(actorAccess,{memberId:memberRef.id});
      if (joiningLinkedChild && !season.original && existingPlayer.userId) transaction.set(season.collection('access').doc(existingPlayer.userId),{memberId:memberRef.id});
      transaction.set(membershipRef, {
        ...teamRole, status:'active', isDeleted:false,
        teamId: teamSnapshot.id, name: String(team.name || team.teamName || 'Squad'), role: 'Member',
        code: code || team.code || team.teamCode || team.inviteCode || '', joinedAt: now,
        type: team.type || 'team', isPro: team.isPro === true, planId: team.planId || 'free',
      }, { merge: true });
      if (usePendingSignupCode || (code && user.pendingTeamJoinCode === code)) {
        transaction.set(userRef, { pendingTeamJoinCode: FieldValue.delete() }, { merge: true });
      }
      if (invitationRef) transaction.update(invitationRef, { state: 'joined', remindAt:null, joinedAt: now, memberId: memberRef.id });
      if (sessionRef) transaction.delete(sessionRef);
      return { state: memberSnapshot.exists ? 'existing' as const : 'joined' as const, waiverAlreadySigned };
    });

    if (result === 'removed') return NextResponse.json({error:'Ask squad staff to reinstate your roster membership.'},{status:403});
    if (result === 'association_changed') return NextResponse.json({error:'Your coach needs to review the player’s existing family connection before you can join.'},{status:409});
    if (result === 'awaiting_approval') return NextResponse.json({pendingApproval:true},{status:202});
    if (result === 'wrong_role') return NextResponse.json({ error: 'Select the role specified by your invitation.' }, { status: 400 });
    if (result === 'youth_parent') return NextResponse.json({ error: 'Youth accounts can join as players.' }, { status: 403 });
    if (result === 'expired') return NextResponse.json({ error: 'This squad invitation has expired.' }, { status: 410 });
    if (result === 'inactive') return NextResponse.json({ error: 'This squad is not accepting new members.' }, { status: 409 });
    if (result === 'waiver_changed') return NextResponse.json({ error: 'The required waiver changed. Reopen the invitation and review it again.' }, { status: 409 });
    if (result === 'pending_unavailable') return NextResponse.json({ ok: true, pendingEnrollment: false });
    return NextResponse.json({
      ok: true,
      success: true,
      pendingEnrollment: usePendingSignupCode,
      teamId: teamSnapshot.id,
      playerId: parentEnrollment ? null : playerId,
      memberId: memberRef.id,
      teamName: String(team.name || team.teamName || 'Squad'),
      alreadyJoined: result.state === 'existing',
      waiverAlreadySigned: result.waiverAlreadySigned,
    });
  } catch (error) {
    if (error instanceof RequestBodyError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof Error && error.message === 'CHILD_FORBIDDEN') return NextResponse.json({ error: 'You can only enroll a linked child profile.' }, { status: 403 });
    if (error instanceof Error && error.message === 'STAFF_MEMBERSHIP_EXISTS') return NextResponse.json({ error: 'You already have staff access to this squad.' }, { status: 409 });
    if (error instanceof Error && error.message === 'WAIVER_RECEIPT_CONFLICT') return NextResponse.json({ error: 'The existing waiver receipt does not match this enrollment.' }, { status: 409 });
    if (error instanceof Error && /valid waiver|displayed waiver|unsupported waiver/i.test(error.message)) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error('[teams/join] Error:', error);
    return NextResponse.json({ error: 'Unable to join the squad.' }, { status: 500 });
  }
}
