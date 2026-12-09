"use client";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import styles from "@/components/team-invitation.module.css";
import { TeamInvitationHero } from "@/components/team-invitation-hero";
import { Button } from "@/components/ui/button";
import { useTeam } from "@/components/providers/team-provider";
import { useUser } from "@/firebase";

export default function SharedTeamInvitation() {
  const { teamId } = useParams<{ teamId: string }>();
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const { teams, isTeamsLoading, setActiveTeam } = useTeam();
  const signedIn = Boolean(user && !user.isAnonymous);
  const isMember = signedIn && teams.some((membership) => membership.id === teamId);
  const [team, setTeam] = useState<{
    name: string;
    sport: string;
    logo: string;
    coach: string;
  } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    const key = "squad-shared-invitation-" + teamId;
    const fragment = new URLSearchParams(location.hash.slice(1));
    const linkedCode = (
      fragment.get("code") ||
      sessionStorage.getItem(key) ||
      ""
    )
      .trim()
      .toUpperCase();
    if (!linkedCode) {
      setError("Ask your coach for the complete invitation link.");
      return;
    }
    sessionStorage.setItem(key, linkedCode);
    if (location.hash)
      history.replaceState(history.state, "", location.pathname);
    const controller = new AbortController();
    setCode(linkedCode);
    fetch("/api/teams/invitations/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teamId, code: linkedCode }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setTeam(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e.message || "Please reopen the invitation.");
      });
    return () => controller.abort();
  }, [teamId]);
  function enter(path: string) {
    const destination = "/teams/join#code=" + encodeURIComponent(code);
    if (path !== "join") {
      sessionStorage.setItem("squad_return_path", path === "/login" ? location.pathname + "#code=" + encodeURIComponent(code) : destination);
    }
    router.push(path === "join" ? destination : path);
  }
  return (
    <main className={styles.page}>
      <div className={styles.layout}>
        <TeamInvitationHero name={team?.name} sport={team?.sport} fallback={error ? "Invitation unavailable" : "Team invitation"} />
        <section aria-label="Team invitation details" className={styles.panel}>
          {isUserLoading || (signedIn && isTeamsLoading) ? <p role="status">Opening your team…</p>
            : isMember ? <><h2>Your team membership</h2><Button onClick={() => { setActiveTeam({id:teamId}); router.replace("/events"); }}>Open team schedule</Button>{code && <Button variant="outline" onClick={() => enter("join")}>Review my team role</Button>}</>
            : error ? <p role="alert">{error}</p>
            : !team ? <p role="status">Opening your invitation…</p>
            : <>
              {team.logo && <Image unoptimized src={team.logo} width={88} height={88} alt={team.name + " logo"} className={styles.crest}/>}
              <h2>Join the team</h2>
              <p>See practices, games and team updates in one place.</p>
              {team.coach && <p className={styles.coach}>Your coach <strong>{team.coach}</strong></p>}
              <Button className={styles.join} onClick={() => enter(signedIn ? "join" : "/signup")}>Join {team.name}<ArrowRight size={18} aria-hidden="true"/></Button>
              {!signedIn && <Button variant="outline" className={styles.signin} onClick={() => enter("/login")}>Sign in</Button>}
            </>}
          <Link className={styles.guide} href="/getting-started">Getting Started guide</Link>
        </section>
      </div>
    </main>
  );
}
