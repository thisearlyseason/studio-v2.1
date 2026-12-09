"use client";

import { useEffect, useRef, useState } from 'react';
import { signInAnonymously } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { bootstrapDemoWorkspace, establishBrowserSession, prepareDemoAuth } from '@/lib/client-auth';
import { Button } from '@/components/ui/button';

function failureMessage(code: string) {
  switch (code) {
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'Firebase is temporarily limiting new demo sign-ins. Please try again later.';
    case 'auth/network-request-failed':
      return 'The connection to sign-in was interrupted. Check your connection and try again.';
    case 'demo/restore-timeout':
      return 'Your previous sign-in is still loading. Try again to continue.';
    case 'demo/signed-in':
      return 'You are signed in to an account. Sign out before opening a public demo.';
    case 'auth/operation-not-allowed':
    case 'auth/app-not-authorized':
    case 'auth/invalid-api-key':
      return 'Demo sign-in is unavailable for this app. Please try again later.';
    default:
      return 'The demo could not finish opening. Please try again.';
  }
}

export default function DemoLaunch({ planId, name }: { planId: string; name: string }) {
  const auth = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('Signing in…');
  const [failure, setFailure] = useState('');
  const inFlight = useRef<Promise<string> | null>(null);

  useEffect(() => {
    let active = true;
    const start = async () => {
      const key = `demo-launch:${planId}`;
      setStatus('Checking your previous sign-in…');
      let user = await prepareDemoAuth(auth, planId);
      if (!user) {
        setStatus('Signing in…');
        user = (await signInAnonymously(auth)).user;
        sessionStorage.setItem(key, user.uid);
      }
      setStatus('Preparing your workspace…');
      const receipt = sessionStorage.getItem(`demo-bootstrap:${user.uid}:${planId}`);
      if (!/^[a-f0-9]{24}$/.test(receipt || '')) await bootstrapDemoWorkspace(user, planId);
      await establishBrowserSession(user);
      sessionStorage.removeItem(key);
      const destination = planId === 'parent_demo' ? '/family' : planId === 'league_demo' ? '/competition' : '/dashboard';
      return `${destination}?seed_demo=${planId}`;
    };
    // The same Firebase call must survive React's effect teardown/replay.
    const work = inFlight.current ??= start();
    work.then(destination => {
      if (active) window.location.replace(destination);
    }, (error: unknown) => {
      if (!active) return;
      inFlight.current = null;
      const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
      setFailure(failureMessage(code));
      if (code) console.warn('[Demo] Launch failed', code);
    });
    return () => { active = false; };
  }, [auth, attempt, planId]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-5 px-6">
      <h1 className="text-3xl font-bold">{name} demo</h1>
      {failure ? <>
        <p role="alert">{failure}</p>
        <Button onClick={() => { setFailure(''); setAttempt(value => value + 1); }}>Try again</Button>
      </> : <p role="status">{status}</p>}
      <a className="underline" href="/login#demos">Back to sign-in</a>
    </main>
  );
}
