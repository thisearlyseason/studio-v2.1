import {seasonRequestHeaders} from './client-season-scope';
import { teamInvitationPath } from '@/lib/team-invitation-path';
/**
 * Client-side helper to get a Firebase ID token for authenticated API requests.
 * 
 * Usage:
 *   const token = await getAuthToken(auth);
 *   fetch('/api/...', {
 *     headers: { 'Content-Type': 'application/json', ...authHeader(token) }
 *   })
 */
import { sendEmailVerification, signOut, type Auth, type User } from 'firebase/auth';
import { clearDeviceNotifications } from '@/lib/device-notification-presentation';

export const DEMO_EXIT_PENDING_KEY = 'squad_demo_exit_pending';
export const DEMO_EXIT_RETRY_REQUIRED_KEY = 'squad_demo_exit_retry_required';
export const DEMO_EXIT_EVENT = 'squad:demo-exit';
export const DEMO_EXIT_CANCELLED_EVENT = 'squad:demo-exit-cancelled';
export const DEMO_START_KEY = 'squad_demo_start_time';

export function markDemoExitPending(): void {
  localStorage.setItem(DEMO_EXIT_PENDING_KEY, 'true');
  window.dispatchEvent(new Event(DEMO_EXIT_EVENT));
}

export function clearDemoExitPending(): void {
  localStorage.removeItem(DEMO_EXIT_PENDING_KEY);
  localStorage.removeItem(DEMO_EXIT_RETRY_REQUIRED_KEY);
}

export function cancelDemoExitPending(): void {
  clearDemoExitPending();
  window.dispatchEvent(new Event(DEMO_EXIT_CANCELLED_EVENT));
}

export function requireDemoExitRetry(): void {
  localStorage.setItem(DEMO_EXIT_RETRY_REQUIRED_KEY, 'true');
}

/** Gets the current user's Firebase ID token. Returns null if not authenticated. */
export async function getAuthToken(auth: Auth): Promise<string | null> {
  try {
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken(/* forceRefresh = */ false);
  } catch (err) {
    console.error('[getAuthToken] Failed to get ID token:', err);
    return null;
  }
}

/** Returns Authorization header object for use in fetch calls. */
export function authHeader(token: string | null): Record<string, string> {
  if (!token) return {};
  return { Authorization: `Bearer ${token}`, ...seasonRequestHeaders() };
}

export async function verifiedInvitationReturn(user: User): Promise<string | null> {
  const response = await fetch('/api/email/verify-email', {
    headers: { Authorization: `Bearer ${await user.getIdToken()}` },
    cache: 'no-store',
  });
  if (!response.ok) return null;
  return teamInvitationPath((await response.json()).invitation);
}

export async function sendBrandedVerificationEmail(user: User): Promise<void> {
  const token = await user.getIdToken(true);
  const response = await fetch('/api/email/verify-email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ name: user.displayName || '', invitation: teamInvitationPath(sessionStorage.getItem('squad_post_verify_path')) || teamInvitationPath(sessionStorage.getItem('squad_return_path')) }),
  });
  if (response.ok) return;

  // Local development intentionally has no production Resend secret. Firebase's
  // isolated-project sender keeps localhost usable while hosted environments
  // always use the branded thesquad.pro delivery path.
  if (process.env.NODE_ENV !== 'production') {
    await sendEmailVerification(user, {
      url: `${window.location.origin}/login?verified=1`,
    });
    return;
  }
  throw new Error('Unable to send verification email.');
}

export async function establishBrowserSession(user: User): Promise<void> {
  const token = await user.getIdToken(!user.isAnonymous);
  const response = await fetch('/api/auth/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) throw new Error('Unable to establish a secure browser session.');
}

export async function bootstrapDemoWorkspace(user: User, planId: string): Promise<void> {
  const token = await user.getIdToken();
  const response = await fetch('/api/demo/seed', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Demo-Workspace': 'complete',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ planId }),
  });
  if (response.ok) {
    const result = await response.json();
    if (/^[a-f0-9]{24}$/.test(result.demoNamespace || '')) {
      if (result.completedWorkspace?.primaryTeamId === result.primaryTeamId && result.primaryTeamId) {
        sessionStorage.setItem(`demo-completed:${user.uid}:${planId}:${result.demoNamespace}`, JSON.stringify(result.completedWorkspace));
      }
      if (result.teamResourcesCommitted === true) {
        sessionStorage.setItem(`demo-team-resources:${user.uid}:${planId}`, result.demoNamespace);
      }
      if (result.leagueBlueprintReady === true) {
        sessionStorage.setItem(`demo-league-ready:${user.uid}:${planId}`, result.demoNamespace);
      }
      sessionStorage.setItem(`demo-bootstrap:${user.uid}:${planId}`, result.demoNamespace);
    }
    return;
  }

  const payload = await response.json().catch(() => ({}));
  throw new Error(payload.error || 'Unable to initialize the demo workspace.');
}

export async function clearBrowserSession(assertCurrent: () => void = () => {}): Promise<void> {
  assertCurrent();
  await clearDeviceNotifications();
  assertCurrent();
  await fetch('/api/auth/session', { method: 'DELETE' }).catch(() => {});
}

const demoRestorations = new WeakMap<Auth, Promise<void>>();

export function restoreDemoSession(auth: Auth): Promise<void> {
  const existing = demoRestorations.get(auth);
  if (existing) return existing;
  const started = performance.now();
  const pending = auth.authStateReady().then(() => {
    performance.measure('squad.demo.auth-restoration', { start: started, end: performance.now() });
  }).catch(error => {
    demoRestorations.delete(auth);
    throw error;
  });
  demoRestorations.set(auth, pending);
  return pending;
}

/** Finish the previous session before creating a new anonymous identity. */
export async function prepareDemoAuth(auth: Auth, planId?: string): Promise<User | null> {
  // Only bound the read-only restoration step. A late resolution must never
  // clear a session after the caller has already offered a retry.
  let restoreTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      restoreDemoSession(auth),
      new Promise<never>((_, reject) => {
        restoreTimer = setTimeout(() => reject(Object.assign(new Error('Sign-in restoration timed out.'), { code: 'demo/restore-timeout' })), 30_000);
      }),
    ]);
  } finally {
    clearTimeout(restoreTimer);
  }
  if (planId && auth.currentUser && !auth.currentUser.isAnonymous) {
    throw Object.assign(new Error('Already signed in.'), { code: 'demo/signed-in' });
  }
  if (planId && auth.currentUser?.isAnonymous && !localStorage.getItem(DEMO_EXIT_PENDING_KEY)
      && sessionStorage.getItem(`demo-launch:${planId}`) === auth.currentUser.uid) {
    return auth.currentUser;
  }
  if (localStorage.getItem(DEMO_EXIT_PENDING_KEY)) {
    const exit = await fetch('/api/demo/exit', { method: 'POST' });
    if (!exit.ok) throw new Error('Unable to finish the previous demo session.');
  }
  if (auth.currentUser) {
    await clearBrowserSession();
    await signOut(auth);
  } else {
    // A fresh WKWebView can have a session cookie but no Firebase user.
    // It has no signed-in device registration to clean up.
    const cleared = await fetch('/api/auth/session', { method: 'DELETE' });
    if (!cleared.ok) throw new Error('Unable to clear the previous session.');
  }
  clearDemoExitPending();
  localStorage.removeItem('squad_seeding_lock');
  localStorage.removeItem('sf_session_team_id');
  sessionStorage.removeItem(DEMO_START_KEY);
  return null;
}
