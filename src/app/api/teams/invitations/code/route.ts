import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyFirebaseToken } from "@/lib/api-auth";
import { adminDb } from "@/lib/firebase-admin";
import { getTeamAuthority } from "@/lib/server-team-access";
import {
  enforceUserRateLimit,
  readJsonBodyWithLimit,
  RequestBodyError,
} from "@/lib/server-request-guards";

export async function POST(request: NextRequest) {
  const actor = await verifyFirebaseToken(request);
  if (actor instanceof NextResponse) return actor;
  try {
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(
      request,
      1500,
    );
    const code = String(body.code || "")
      .trim()
      .toUpperCase();
    const teamId = String(body.teamId || "");
    if (!/^[A-Z0-9_-]{8,20}$/.test(code) || !/^[-\w]{1,200}$/.test(teamId))
      return NextResponse.json(
        { error: "Use 8 to 20 letters, numbers, hyphens or underscores." },
        { status: 400 },
      );
    const authority = await getTeamAuthority(teamId, actor.uid, actor.role);
    if (!authority?.isStaff)
      return NextResponse.json(
        { error: "Staff access required." },
        { status: 403 },
      );
    const limited = await enforceUserRateLimit(
      actor.uid,
      "team-code-rotation",
      12,
      3600000,
    );
    if (limited) return limited;
    const teams = adminDb.collection("teams");
    const codeRef = (value: string) =>
      adminDb
        .collection("team_join_code_claims")
        .doc(createHash("sha256").update(value).digest("hex"));
    const message = await adminDb.runTransaction(async (tx) => {
      const [team, claim, ...matches] = await Promise.all([
        tx.get(authority.teamRef),
        tx.get(codeRef(code)),
        ...["code", "teamCode", "inviteCode"].map((field) =>
          tx.get(teams.where(field, "==", code).limit(2)),
        ),
      ]);
      const data = team.data();
      if (!data) return "Team unavailable.";
      if (
        data.code === code &&
        data.teamCode === code &&
        data.inviteCode === code
      )
        return "";
      if (Date.now() - Date.parse(data.lastCodeEditedAt || "") < 86400000)
        return "You can change the team code once every 24 hours.";
      if (
        (claim.exists && claim.data()?.teamId !== teamId) ||
        matches.some((query) => query.docs.some((doc) => doc.id !== teamId))
      )
        return "This code is already in use.";
      const previous =
        typeof data.code === "string" && data.code !== code
          ? codeRef(data.code)
          : null;
      const oldClaim = previous ? await tx.get(previous) : null;
      if (previous && oldClaim?.data()?.teamId === teamId) tx.delete(previous);
      tx.set(codeRef(code), { teamId });
      tx.update(authority.teamRef, {
        code,
        teamCode: code,
        inviteCode: code,
        lastCodeEditedAt: new Date().toISOString(),
      });
      return "";
    });
    return message
      ? NextResponse.json({ error: message }, { status: 409 })
      : NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: "Could not update the team code." },
      { status: error instanceof RequestBodyError ? error.status : 500 },
    );
  }
}
