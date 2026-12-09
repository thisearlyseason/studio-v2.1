"use client";

import { canConnectYouth } from '@/lib/family-connection-eligibility';
import { OptionalParentEmail, validFamilyEmail, afterPlayerJoin, parentRosterNote } from "@/components/family-connections";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { sendBrandedVerificationEmail } from "@/lib/client-auth";
import { toast } from "@/hooks/use-toast";
import { useRouter } from "next/navigation";
import { useTeam } from "@/components/providers/team-provider";
import { TeamInvitationHero } from "@/components/team-invitation-hero";
import styles from "@/components/team-invitation.module.css";
import { TeamJoinRole, type TeamJoinChoice } from "@/components/team-join-role";
import { Button } from "@/components/ui/button";

export function InvitationAcceptance({
  id,
  name,
  sport,
  role,
  logo,
  coach,
}: {
  logo: string;
  coach: string;
  id: string;
  name: string;
  sport: string;
  role: string;
}) {
  const { firebaseUser, user, myChildren, setActiveTeam } = useTeam();
  const [choice, setChoice] = useState<TeamJoinChoice>(
    role === "parent" || role === "player" ? role : "",
  );
  const [child, setChild] = useState("");
  const [error, setError] = useState("");
  const [parentEmail, setParentEmail] = useState<string | null>(null);
  const youth = canConnectYouth(user);
  const canConnect = youth && !(user as {parentId?: string} | null)?.parentId && choice === "player";
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const path = "/invitation/" + id;
  const coaching = role === "coach";
  async function accept() {
    if (!firebaseUser || (!choice && !coaching) || busy) return;
    setBusy(true);
    setError("");
    try {
      const token = await firebaseUser.getIdToken();
      const response = await fetch(coaching ? "/api/teams/coach-invitations" : "/api/teams/join", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "accept",
          invitationId: id,
          enrollmentIntent: choice === "parent" ? "parent" : "player",
          playerId: choice === "child" ? child : "",
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to join.");
      if (data.pendingApproval) {
        setError(
          "Your coach has received your request. Open this invitation again after approval to finish joining.",
        );
        setBusy(false);
        return;
      }
      if (!data.success || !data.teamId) throw new Error('Enrollment has not been confirmed. Please reopen your invitation.');
      setActiveTeam({ id: data.teamId });
      toast({ title: "Team joined", description: "You now have access to " + name + "." });
      sessionStorage.setItem("squad-joined-tour-" + firebaseUser.uid, "1");
      router.replace(canConnect && parentEmail !== null ? await afterPlayerJoin(firebaseUser, parentEmail) : "/dashboard");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to join. Please try again.",
      );
      setBusy(false);
    }
  }
  return (
    <main className={styles.page}><div className={styles.layout}>
      <TeamInvitationHero name={name} sport={sport} />
      <section aria-label="Team invitation details" className={styles.panel}>
      {logo && (
        <Image unoptimized src={logo} className={styles.crest} alt={name + " team logo"} width={80} height={80} />
      )}
      <h2>{coaching ? "Join the coaching staff" : "Join the team"}</h2>
      <p>
        {coaching ? "Accept to become a coach on " + name + "." : "Join your team for schedules, attendance and messages from your coach."}
      </p>
      {coach && <p>Your coach is {coach}.</p>}
      {!firebaseUser || firebaseUser.isAnonymous ? (
        <div className="flex flex-col">
          <Button className={styles.join} asChild>
            <Link href={"/signup?returnTo=" + encodeURIComponent(path) + (["player","parent","coach"].includes(role) ? "&account=" + role : "")}>
              Create an account
            </Link>
          </Button>
          <Button className={styles.signin} variant="outline" asChild>
            <Link href={"/login?returnTo=" + encodeURIComponent(path)}>
              Sign in
            </Link>
          </Button>
        </div>
      ) : !firebaseUser.emailVerified ? (
        <div className="space-y-3">
          <Button disabled={busy} onClick={async () => {
            if (busy) return;
            setBusy(true);
            setError("");
            sessionStorage.setItem("squad_return_path", path);
            try {
              await sendBrandedVerificationEmail(firebaseUser);
              router.push("/verify-email");
            } catch {
              setError("Check your inbox for your verification email. You can request a fresh link from the verification page.");
            } finally { setBusy(false); }
          }}>{busy ? "Sending…" : "Send verification email"}</Button>
          <Link className="block underline" href="/verify-email" onClick={() => sessionStorage.setItem("squad_return_path", path)}>Already have a verification email?</Link>
          {error && <p role="alert">{error}</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <p>Signed in as {firebaseUser.email}</p>
          {role === "either" ? (
            <TeamJoinRole
              value={choice}
              onChange={setChoice}
              allowParent={user?.role !== "youth_player"}
              allowChild={!!myChildren.length}
            />
          ) : (
            <p>You were invited as a {role}.</p>
          )}
          {choice === "parent" && <p className="rounded-xl bg-muted p-3 text-sm">{parentRosterNote}</p>}
          {canConnect && <OptionalParentEmail value={parentEmail} onChange={setParentEmail} />}
          {choice === "child" && (
            <label>
              Select your child
              <select value={child} onChange={(e) => setChild(e.target.value)}>
                <option value="">Choose a profile</option>
                {myChildren.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!coaching && <Button
            variant="outline"
            onClick={async () => {
              try {
                const result = await fetch("/api/teams/invitations", {
                  method: "POST",
                  headers: {
                    Authorization:
                      "Bearer " + (await firebaseUser.getIdToken()),
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({ action: "mute", id }),
                });
                setError(
                  result.ok
                    ? "Reminders turned off."
                    : "Sign in with the invited address to change reminders.",
                );
              } catch {
                setError("Could not update reminder preferences.");
              }
            }}
          >
            Turn off invitation reminders
          </Button>}
          <Button
            disabled={busy || (!coaching && !choice) || (choice === "child" && !child) || (canConnect && parentEmail !== null && !validFamilyEmail(parentEmail))}
            onClick={accept}
          >
            {busy ? "Joining…" : coaching ? "Accept coach invitation" : "Accept team invitation"}
          </Button>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
      <Link className={styles.guide} href="/getting-started">
        Getting Started guide
      </Link>
      </section></div>
    </main>
  );
}
