"use client";

import { analytics } from '@heycatch/sdk';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { Loader2, MailCheck } from 'lucide-react';
import Link from "next/link";
import BrandLogo from '@/components/BrandLogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth, useUser } from '@/firebase';
import { toast } from '@/hooks/use-toast';
import { clearBrowserSession, establishBrowserSession, sendBrandedVerificationEmail, verifiedInvitationReturn } from '@/lib/client-auth';
import { completePendingSignupEnrollment } from '@/lib/pending-signup-enrollment';
import { teamInvitationPath } from '@/lib/team-invitation-path';
import { safeReturnPath } from '@/lib/app-distribution';

const RESEND_COOLDOWN_MS = 60_000;

export default function VerifyEmailPage() {
  const auth = useAuth();
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const [teamJoin, setTeamJoin] = useState(false);
  useEffect(() => {
    setTeamJoin(Boolean(teamInvitationPath(sessionStorage.getItem('squad_post_verify_path')) || teamInvitationPath(sessionStorage.getItem('squad_return_path'))));
  }, []);
  const [checking, setChecking] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const completingRef = useRef(false);

  const finishVerifiedSession = useCallback(async (verifiedUser: NonNullable<typeof user>) => {
    if (completingRef.current) return;
    completingRef.current = true;
    try {
      await establishBrowserSession(verifiedUser);
      const returnPath = sessionStorage.getItem('squad_post_verify_path') || sessionStorage.getItem('squad_return_path') || await verifiedInvitationReturn(verifiedUser);
      const enrollment = returnPath && teamInvitationPath(returnPath)
        ? { pendingEnrollment: false }
        : await completePendingSignupEnrollment(verifiedUser);
      const next = enrollment.pendingEnrollment
        ? '/dashboard'
        : returnPath || '/dashboard';
      if (sessionStorage.getItem('squad_post_verify_path')) {
        analytics.setIdentity(verifiedUser.uid, { email: verifiedUser.email ?? undefined, name: verifiedUser.displayName ?? undefined }, { signup_date: verifiedUser.metadata.creationTime });
        analytics.trackEvent('signup_completed');
      }
      sessionStorage.removeItem('squad_post_verify_path');
      sessionStorage.removeItem('squad_return_path');
      window.location.replace(safeReturnPath(next));
    } catch (error) {
      completingRef.current = false;
      toast({
        title: 'Account Setup Needs Attention',
        description: error instanceof Error ? error.message : 'Your verified account could not be completed. Please try again.',
        variant: 'destructive',
      });
    }
  }, []);

  useEffect(() => {
    if (!isUserLoading && !user) router.replace('/login');
    if (user?.emailVerified) {
      void finishVerifiedSession(user);
    }
  }, [finishVerifiedSession, isUserLoading, router, user]);

  const checkVerification = async () => {
    if (!auth.currentUser) return;
    setChecking(true);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      if (!auth.currentUser.emailVerified) {
        toast({ title: 'Not Verified Yet', description: 'Open the link in your email, then try again.' });
        return;
      }
      await finishVerifiedSession(auth.currentUser);
    } catch {
      toast({ title: "Couldn’t check your email verification", description: "Check your connection and try again." });
    } finally {
      setChecking(false);
    }
  };

  const resend = async () => {
    if (!auth.currentUser || Date.now() < cooldownUntil) return;
    try {
      await sendBrandedVerificationEmail(auth.currentUser);
      setCooldownUntil(Date.now() + RESEND_COOLDOWN_MS);
      toast({ title: 'Verification Sent', description: 'Check your inbox and spam folder.' });
    } catch {
      toast({ title: 'Please Wait', description: 'Verification requests are limited. Try again shortly.', variant: 'destructive' });
    }
  };

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-6">
      <Card className="w-full max-w-md rounded-[2.5rem] border-none shadow-2xl">
        <CardHeader className="items-center text-center pt-10">
          <BrandLogo variant="light-background" className="h-12 w-40 mb-6" />
          <MailCheck className="h-14 w-14 text-primary" />
          <CardTitle className="text-3xl font-black uppercase tracking-tight">Verify Your Email</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 px-10 pb-10 text-center">
          <section aria-label="Verification required" className="rounded-xl border-2 border-amber-500 bg-amber-50 p-4 text-left text-amber-950">
            <h2 className="text-lg font-bold">{teamJoin ? 'Verify your email to finish joining the team' : 'Check your inbox to finish signing in'}</h2>
            <p className="mt-2 text-sm">Your account is saved. Open the verification email{user?.email ? <> sent to <strong className="break-all">{user.email}</strong></> : ''} and tap the verification link.</p>
            <p className="mt-2 text-sm">{teamJoin ? 'Then return here to continue with your team invitation.' : 'Then return here to continue with your existing account.'} If the email is missing, check your spam folder or choose Resend Verification below.</p>
          </section>
          <Button onClick={checkVerification} disabled={checking} className="w-full h-14 rounded-2xl font-black uppercase">
            {checking ? <Loader2 className="h-5 w-5 animate-spin" /> : "I've Verified My Email"}
          </Button>
          <Button onClick={resend} variant="outline" className="w-full h-12 rounded-2xl font-black uppercase text-xs">
            Resend Verification
          </Button>
          <button
            type="button"
            className="text-xs font-black uppercase text-muted-foreground hover:text-primary"
            onClick={async () => {
              await clearBrowserSession();
              await signOut(auth);
              router.replace('/login');
            }}
          >
            Use another account
          </button>
          <Link className="block text-sm underline" href="/getting-started">Get help verifying your email or joining a team</Link>
        </CardContent>
      </Card>
    </div>
  );
}
