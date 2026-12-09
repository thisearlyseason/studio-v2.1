import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import {
  enforceUserRateLimit,
  readJsonBodyWithLimit,
  RequestBodyError,
} from "@/lib/server-request-guards";

export async function POST(request: NextRequest) {
  try {
    const { teamId, code } = await readJsonBodyWithLimit<
      Record<string, unknown>
    >(request, 1000);
    if (
      typeof teamId !== "string" ||
      !/^[\w-]{1,200}$/.test(teamId) ||
      typeof code !== "string" ||
      !/^[A-Z0-9_-]{4,32}$/.test(code)
    )
      return NextResponse.json(
        { error: "Incomplete invitation. Ask your coach for the full link." },
        { status: 400 },
      );
    const limit = await enforceUserRateLimit(
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local",
      "team-invitation-brand-preview",
      30,
      3600000,
    );
    if (limit) return limit;
    const team = (await adminDb.collection("teams").doc(teamId).get()).data();
    if (
      !team ||
      team.isArchived ||
      team.isActive === false ||
      team.rapidJoinEnabled === false ||
      ![team.code, team.teamCode, team.inviteCode].includes(code)
    )
      return NextResponse.json(
        {
          error:
            "This invitation is no longer active. Ask your coach for a current link.",
        },
        { status: 404 },
      );
    return NextResponse.json(
      {
        name: String(team.name || team.teamName || "Your team"),
        sport: String(team.sport || ""),
        logo:
          typeof team.teamLogoUrl === "string" &&
          (team.teamLogoUrl.startsWith("/api/media?path=") ||
            team.teamLogoUrl.startsWith("https://"))
            ? team.teamLogoUrl
            : "",
        coach: String(team.coachName || ""),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return NextResponse.json(
      { error: "Unable to open the invitation." },
      { status: e instanceof RequestBodyError ? e.status : 503 },
    );
  }
}
