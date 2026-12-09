"use client";
import { useEffect, useState } from "react";
import { applyActionCode } from "firebase/auth";
import Link from "next/link";
import { useAuth } from "@/firebase";
import BrandLogo from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";

export default function ConfirmEmailPage() {
  const auth = useAuth();
  const [code, setCode] = useState("");
  const [phase, setPhase] = useState<"loading" | "ready" | "busy" | "done" | "invalid">("loading");
  const [error, setError] = useState("");
  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get("code") || "";
    setCode(value);
    setPhase(value ? "ready" : "invalid");
  }, []);
  async function verify() {
    if (phase !== "ready") return;
    setPhase("busy");
    setError("");
    try {
      await applyActionCode(auth, code);
      history.replaceState(history.state, "", location.pathname);
      setPhase("done");
    } catch (failure) {
      const reason = (failure as {code?: string}).code;
      if (reason === "auth/expired-action-code" || reason === "auth/invalid-action-code") setPhase("invalid");
      else { setPhase("ready"); setError("Verification could not finish. Check your connection and try again."); }
    }
  }
  return <main className="mx-auto grid min-h-svh max-w-md content-center gap-5 px-6 py-10">
    <BrandLogo variant="light-background" className="h-12 w-32" />
    <h1 className="text-3xl font-bold">{phase === "done" ? "Email verified" : "Verify your email"}</h1>
    {phase === "done" ? <><p>Your email is verified. Continue to finish signing in.</p><Button asChild><Link href={auth.currentUser ? "/verify-email" : "/login?verified=1"}>Continue</Link></Button></>
      : phase === "invalid" ? <><p role="alert">This link is incomplete, expired, or already used. Sign in to continue or request a new verification email.</p><Button asChild><Link href="/verify-email">Continue to verification</Link></Button></>
      : <><p>Confirm your email address to continue to The Squad.</p><Button disabled={phase !== "ready"} onClick={verify}>{phase === "busy" ? "Verifying…" : "Verify my email"}</Button></>}
    {error && <p role="alert">{error}</p>}
    <Link className="underline" href="/getting-started">Get help with registration</Link>
  </main>;
}
