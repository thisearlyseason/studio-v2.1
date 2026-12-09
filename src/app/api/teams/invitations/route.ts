import { teamShareLink } from "@/lib/team-share-link";
import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { verifyFirebaseToken } from "@/lib/api-auth";
import { getTeamAuthority } from "@/lib/server-team-access";
import {
  enforceUserRateLimit,
  readJsonBodyWithLimit,
  RequestBodyError,
} from "@/lib/server-request-guards";
import { deliveryEventRef,deliveryStatus } from "@/lib/team-invitation-delivery";
import { getResend } from "@/lib/server-resend-client";
import { invitationState } from "@/lib/team-invitation-record";
import { renderTeamWelcomeEmail } from "@/lib/team-welcome-email";

export async function GET(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  const teamId = req.nextUrl.searchParams.get("teamId") || "";
  const authority = /^[\w-]{1,200}$/.test(teamId) ? await getTeamAuthority(teamId,auth.uid,auth.role) : null;
  if (!authority?.isStaff) {
    return NextResponse.json(
      { error: "Staff access required." },
      { status: 403 },
    );
  }
  const season = authority.season;
  const records = await adminDb
    .collection("team_invitations")
    .where("teamId", "==", teamId)
    .get();
  const visible = records.docs.filter(record=>(record.data().seasonId || 'original')===season.seasonId);
  const messages = visible.flatMap(record=>record.data().providerId ? [deliveryEventRef(record.data().providerId)] : []);
  const events = new Map<string,FirebaseFirestore.DocumentData>();
  for(let i=0;i<messages.length;i+=100) {
    for(const event of await adminDb.getAll(...messages.slice(i,i+100))) {
      const data=event.data();if(data?.emailId) events.set(data.emailId,data);
    }
  }
  const invitations = visible
    .map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        email: data.email,
        role: data.role,
        state: invitationState(data),
        delivery: deliveryStatus(events.get(data.providerId),data.delivery),
        invitedAt: data.invitedAt,
        recipientName: data.recipientName || "",
        guardianMember: data.guardianMember || "",
        playerMember: data.playerMember || "",
        lastReminderAt: data.lastReminderAt || null,
        lastSentAt: data.lastSentAt || null,
      };
    })
    .sort((a, b) => b.invitedAt - a.invitedAt);
  return NextResponse.json(
    { invitations },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(
      req,
      12000,
    );
    const teamId = String(body.teamId || "");
    if (
      body.action === "mute" &&
      typeof body.id === "string" &&
      /^[a-f0-9]{48}$/.test(body.id)
    ) {
      const ref = adminDb.collection("team_invitations").doc(body.id);
      const data = (await ref.get()).data();
      if (
        !data ||
        !auth.emailVerified ||
        data.email !== auth.email?.toLowerCase()
      )
        return NextResponse.json(
          { error: "Sign in with the invited email." },
          { status: 403 },
        );
      await ref.update({ remindersDisabled: true, remindAt: null });
      return NextResponse.json({ ok: true });
    }
    if (!/^[\w-]{1,200}$/.test(teamId))
      return NextResponse.json({ error: "Invalid team." }, { status: 400 });
    const authority = await getTeamAuthority(teamId, auth.uid, auth.role);
    if (!authority?.isStaff)
      return NextResponse.json(
        { error: "Staff access required." },
        { status: 403 },
      );
    const season = authority.season;
    if (req.headers.get('x-squad-season-team')===teamId && req.headers.get('x-squad-season')!==season.seasonId) {
      return NextResponse.json({error:'Invitations can only be managed for the current season.'},{status:409});
    }
    if (
      authority.teamData.isDemo === true ||
      authority.teamData.outboundProvidersEnabled === false ||
      authority.teamData.isArchived === true ||
      authority.teamData.isActive === false ||
      authority.teamData.rapidJoinEnabled === false
    ) {
      return NextResponse.json(
        { error: "Invitations are disabled for this team." },
        { status: 409 },
      );
    }
    const action = String(body.action);
    if (!["invite", "resend", "revoke", "approve", "test"].includes(action))
      return NextResponse.json(
        { error: "Choose an invitation action." },
        { status: 400 },
      );
    const limited = await enforceUserRateLimit(
      auth.uid,
      "team-invitation-mail",
      100,
      3600000,
    );
    if (limited) return limited;
    const collection = adminDb.collection("team_invitations");
    const email = String(
      action === "test" ? auth.email || "" : body.email || "",
    )
      .trim()
      .toLowerCase();
    if (
      !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email) ||
      email.length > 254
    )
      return NextResponse.json(
        { error: "A valid recipient email is required." },
        { status: 400 },
      );
    const guardianMember =
      action === "invite" && typeof body.guardianMember === "string"
        ? body.guardianMember
        : "";
    if (guardianMember) {
      if (!/^[\w-]{1,200}$/.test(guardianMember))
        return NextResponse.json(
          { error: "Invalid player selection." },
          { status: 400 },
        );
      const member = (
        await season.collection("members").doc(guardianMember).get()
      ).data();
      if (
        !member?.playerId ||
        member.status === "removed" ||
        member.isDeleted ||
        String(member.parentEmail || "")
          .trim()
          .toLowerCase() !== email
      )
        return NextResponse.json(
          {
            error:
              "Use the guardian email already recorded on this player’s roster entry.",
          },
          { status: 400 },
        );
    }
    const role = guardianMember
      ? "parent"
      : body.role === "parent" || body.role === "player"
        ? body.role
        : "either";
    let playerMember = "";
    let targetPlayerId = "";
    let recipientName = "";
    if (action === "invite" && role === "player") {
      const matches = await season.collection("members")
        .where("email", "==", email)
        .limit(2)
        .get();
      const candidates = matches.docs.filter(
        (row) => row.data().status !== "removed" && !row.data().isDeleted,
      );
      if (candidates.length > 1)
        return NextResponse.json(
          {
            error:
              "Two roster entries use this address. Review them before inviting this player.",
          },
          { status: 409 },
        );
      if (candidates[0]?.data().playerId) {
        playerMember = candidates[0].id;
        targetPlayerId = candidates[0].data().playerId;
        recipientName = String(candidates[0].data().name || "");
      }
    }
    const name = String(
      authority.teamData.name || authority.teamData.teamName || "your team",
    );
    const subject = String(body.subject || `Welcome to ${name}`)
      .slice(0, 140)
      .replace(/[\r\n]/g, " ");
    const message = String(
      body.message ||
        `Welcome to ${name}! We use The Squad for schedules, attendance, team communication and important updates.`,
    ).slice(0, 2400);
    const contact = String(
      body.contact || authority.teamData.contactEmail || "",
    ).slice(0, 160);
    const base = new URL(
      process.env.NEXT_PUBLIC_APP_URL || "https://www.thesquad.pro",
    ).origin;
    const now = Date.now();
    let id = "";
    if (action !== "test") {
      const key = createHash("sha256")
        .update(JSON.stringify(season.original ? [teamId,email,guardianMember] : [teamId,season.seasonId,email,guardianMember]))
        .digest("hex");
      const lock = adminDb.collection("team_invitation_recipients").doc(key);
      const proposed = randomBytes(24).toString("hex");
      id = await adminDb.runTransaction(async (tx) => {
        if (!await season.isCurrent(tx)) throw new Error("STALE");
        const previous =
          action === "invite"
            ? (await tx.get(lock)).data()?.invitationId
            : typeof body.id === "string" && /^[a-f0-9]{48}$/.test(body.id)
              ? body.id
              : "";
        if (action !== "invite" && !previous) throw new Error("STALE");
        const ref = collection.doc(previous || proposed);
        const record = previous ? (await tx.get(ref)).data() : undefined;
        if (
          action !== "invite" &&
          (!record ||
            (record.seasonId || 'original') !== season.seasonId || record.teamId !== teamId ||
            record.email !== email ||
            previous !== body.id ||
            !["outstanding", "pending approval"].includes(
              invitationState(record),
            ))
        )
          throw new Error("STALE");
        if (action === "approve") {
          if (invitationState(record!) !== "pending approval")
            throw new Error("STALE");
          tx.update(ref, { approved: true, state: "outstanding" });
          return ref.id;
        }
        if (action === "revoke") {
          tx.update(ref, { state: "revoked", remindAt: null });
          return ref.id;
        }
        if (action === "resend") {
          if (record?.state === "pending approval") throw new Error("STALE");
          if(record?.providerId) {
            const event=await tx.get(deliveryEventRef(record.providerId));
            if(['suppressed','delivery failed'].includes(deliveryStatus(event.data(),''))) throw new Error('MUTED');
          }
          if (record?.remindersDisabled) throw new Error("MUTED");
          if (record && now - record.lastAttemptAt < 60000)
            throw new Error("DUPLICATE");
          tx.update(ref, {
            lastAttemptAt: now,
            remindAt: null,
            delivery: "submitting",
          });
          return ref.id;
        }
        if (
          record &&
          ["outstanding", "pending approval", "joined"].includes(
            invitationState(record),
          )
        )
          throw new Error("DUPLICATE");
        const days = Number(body.reminderDays);
        const remindAt =
          Number.isInteger(days) && days > 0 && days < 14
            ? now + days * 86400000
            : null;
        tx.create(collection.doc(proposed), {
          guardianMember,
          playerMember,
          targetPlayerId,
          recipientName,
          requiresApproval: body.requiresApproval === true,
          remindAt,
          teamName: name,
          origin:base,
          teamId, seasonId:season.seasonId,
          email,
          role,
          state: "outstanding",
          delivery: "submitting",
          invitedAt: now,
          lastAttemptAt: now,
          expiresAt: now + 14 * 86400000,
        });
        tx.set(lock, { invitationId: proposed });
        return proposed;
      });
    }
    if (action === "revoke" || action === "approve")
      return NextResponse.json({ ok: true });
    const url =
      action === "test"
        ? teamShareLink(base, teamId, String(authority.teamData.code || authority.teamData.teamCode || authority.teamData.inviteCode || ""))
        : base + "/invitation/" + id;
    if (!url) return NextResponse.json({error:"Set a team join code before sending a test invitation."}, {status:409});
    const logo = String(authority.teamData.teamLogoUrl || "");
    const { html, plain: text } = renderTeamWelcomeEmail({
      name,
      subject,
      headline: String(body.headline || "").slice(0, 140),
      message,
      formattedMessage: body.formattedMessage,
      reply: contact,
      invitation: url,
      base,
      sport: String(authority.teamData.sport || ""),
      color: String(authority.teamData.primaryColor || ""),
      season: String(authority.teamData.seasonName || ""),
      style: String(body.style || "Sports Bold"),
      publicLogo: logo.startsWith("/api/media?path=")
        ? base + logo
        : logo.startsWith("https://")
          ? logo
          : "",
    });
    try {
      const result = await getResend().emails.send(
        {
          from: "The Squad Pro <noreply@thesquad.pro>",
          to: email,
          subject: action === "test" ? "Preview · " + subject : subject,
          html,
          text,
        },
        { idempotencyKey: `welcome-${id || auth.uid}-${now}` },
      );
      if (result.error || !result.data?.id) throw new Error("PROVIDER");
      if (id)
        await collection.doc(id).update({
          delivery: "submitted",
          providerId: result.data.id,
          lastSentAt: now,
          ...(action === "resend" ? { lastReminderAt: now } : {}),
        });
    } catch {
      if (id)
        await collection.doc(id).update({ delivery: "submission unconfirmed" });
      return NextResponse.json(
        {
          error:
            "Could not confirm email submission. Check the invitation before retrying.",
        },
        { status: 502 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "MUTED")
      return NextResponse.json(
        { error: "This recipient turned off reminders." },
        { status: 409 },
      );
    if (error instanceof RequestBodyError)
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    if (
      error instanceof Error &&
      ["STALE", "DUPLICATE"].includes(error.message)
    )
      return NextResponse.json(
        {
          error:
            "An invitation already exists or has changed. Refresh the list and review its status.",
        },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "Could not update invitations." },
      { status: 500 },
    );
  }
}
