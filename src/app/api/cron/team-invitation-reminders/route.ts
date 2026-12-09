import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { invitationState } from "@/lib/team-invitation-record";
import { deliveryEventRef,deliveryStatus } from "@/lib/team-invitation-delivery";
import { getResend } from "@/lib/server-resend-client";

export async function GET(req: NextRequest) {
  const expected = Buffer.from("Bearer " + process.env.CRON_SECRET);
  const received = Buffer.from(req.headers.get("authorization") || "");
  if (
    !process.env.CRON_SECRET ||
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  )
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const now = Date.now();
  const due = await adminDb
    .collection("team_invitations")
    .where("remindAt", ">", 0)
    .where("remindAt", "<=", now)
    .orderBy("remindAt")
    .limit(50)
    .get();
  let submitted = 0;
  for (const snapshot of due.docs) {
    const record = await adminDb.runTransaction(async (tx) => {
      const data = (await tx.get(snapshot.ref)).data();
      if (!data?.remindAt || data.remindAt > now) return null;
      const team = (
        await tx.get(adminDb.collection("teams").doc(data.teamId))
      ).data();
      const pointer = await tx.get(adminDb.collection('seasonWorkspaces').doc(data.teamId));
      const currentSeasonId = pointer.data()?.currentSeasonId || 'original';
      const event=data.providerId ? await tx.get(deliveryEventRef(data.providerId)) : null;
      if (
        (data.seasonId || 'original') !== currentSeasonId ||
        ['suppressed','delivery failed'].includes(deliveryStatus(event?.data(),'')) ||
        invitationState(data, now) !== "outstanding" ||
        data.remindersDisabled ||
        !team ||
        team.isDemo ||
        team.outboundProvidersEnabled === false ||
        team.isArchived ||
        team.isActive === false ||
        team.rapidJoinEnabled === false
      ) {
        tx.update(snapshot.ref, { remindAt: null });
        return null;
      }
      tx.update(snapshot.ref, { remindAt: now + 3600000 });
      return data;
    });
    if (!record) continue;
    const url = new URL(
      "/invitation/" + snapshot.id,
      record.origin || process.env.NEXT_PUBLIC_APP_URL || "https://www.thesquad.pro",
    ).href;
    const response = await getResend().emails.send(
      {
        from: "The Squad Pro <noreply@thesquad.pro>",
        to: record.email,
        subject: "Reminder to join " + record.teamName,
        text: `Your invitation to ${record.teamName} is still open. Visit ${url} to join or turn off reminders. Sign in with this email address.`,
      },
      { idempotencyKey: "team-invitation-reminder-" + snapshot.id },
    );
    if (response.error || !response.data?.id) continue;
    await snapshot.ref.update({
      remindAt: null,
      lastSentAt: now,
      lastReminderAt: now,
      providerId:response.data.id,
    });
    submitted++;
  }
  return NextResponse.json({ submitted });
}
