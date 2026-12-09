import Link from "next/link";
import { adminDb } from "@/lib/firebase-admin";
import { invitationState } from "@/lib/team-invitation-record";
import { InvitationAcceptance } from "./acceptance";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Your team invitation",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export default async function InvitationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const participant = /^[a-f0-9]{48}$/.test(id)
    ? (await adminDb.collection("team_invitations").doc(id).get()).data()
    : undefined;
  const record = participant || (/^[a-f0-9]{48}$/.test(id) ? (await adminDb.collection("coachInvitations").doc(id).get()).data() : undefined);
  const state = record ? invitationState(record) : "invalid";
  const team =
    record && ["outstanding", "pending approval"].includes(state)
      ? (await adminDb.collection("teams").doc(record.teamId).get()).data()
      : undefined;
  if (
    !team ||
    team.isArchived ||
    team.isActive === false ||
    team.rapidJoinEnabled === false
  ) {
    return (
      <main className="mx-auto max-w-md space-y-4 px-5 py-16">
        <h1 className="text-3xl font-bold">
          {state === "joined"
            ? "Invitation already accepted"
            : state === "revoked"
              ? "Invitation revoked"
              : state === "expired"
                ? "Invitation expired"
                : "Invitation unavailable"}
        </h1>
        <p>
          {state === "joined"
            ? "Sign in to open your team dashboard."
            : "Ask your coach for a fresh invitation sent to your email address."}
        </p>
        <Link className="underline" href="/dashboard">
          Open dashboard
        </Link>
      </main>
    );
  }
  return (
    <InvitationAcceptance
      id={id}
      name={String(team.name || team.teamName || "your team")}
      sport={String(team.sport || "")}
      logo={
        typeof team.teamLogoUrl === "string" &&
        (team.teamLogoUrl.startsWith("/api/media?path=") ||
          team.teamLogoUrl.startsWith("https://"))
          ? team.teamLogoUrl
          : ""
      }
      coach={String(team.coachName || "")}
      role={record?.role}
    />
  );
}
