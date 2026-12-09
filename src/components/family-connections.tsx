"use client";

import { canConnectParent, canConnectYouth } from '@/lib/family-connection-eligibility';
import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { useTeam } from '@/components/providers/team-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export const parentRosterNote = "Joining as a parent gives you team access. To put your player on the roster, have them join as a player with their own invitation, or select their linked profile and enroll them yourself. If they already joined, connect their existing account in Family Hub.";

export function OptionalParentEmail({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  return <div className="space-y-3 rounded-xl border bg-muted/30 p-4 text-left">
    <label className="flex items-center gap-3 text-sm font-bold"><input type="checkbox" checked={value !== null} onChange={e => onChange(e.target.checked ? '' : null)} /> Connect my parent or guardian</label>
    {value !== null && <label className="grid gap-1.5 text-sm font-semibold">Parent’s Squad account email<Input type="email" value={value} onChange={e => onChange(e.target.value)} /></label>}
    <p className="text-sm text-muted-foreground">Your parent can confirm in Family Hub. You can join the roster now and connect your accounts later.</p>
  </div>;
}

async function connectionApi(user: User, body?: object) {
  const response = await fetch('/api/family/connections', {
    method: body ? 'POST' : 'GET', cache: 'no-store',
    headers: { Authorization: 'Bearer ' + await user.getIdToken(), 'Content-Type': 'application/json' },
    ...(body && { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not load family connections.');
  return data;
}
export function validFamilyEmail(value: string) {
  return value.trim().length <= 254 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(value.trim());
}
export async function afterPlayerJoin(user: User, email: string | null) {
  if (email === null) return '/events';
  try {
    await connectionApi(user, { action: 'request', email });
    return '/family-connections?joined=requested';
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('No Squad account')) return '/family-connections?joined=missing';
    return '/family-connections?joined=retry';
  }
}

type Request = { id: string; name: string; email: string; fromParent: boolean };

export function FamilyConnections({ joined, compact = false }: { joined?: string | null; compact?: boolean }) {
  const { firebaseUser, user } = useTeam();
  const [requests, setRequests] = useState<Request[]>([]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const parent = canConnectParent(user);
  const eligible = parent || canConnectYouth(user);
  const linked = !!(user as {parentId?: string} | null)?.parentId;
  const refresh = useCallback(async () => {
    if (firebaseUser && eligible) setRequests((await connectionApi(firebaseUser)).requests);
  }, [firebaseUser, eligible]);
  useEffect(() => { setRequests([]); setNotice(''); void refresh().catch(() => setNotice('Could not load requests. Select Refresh to try again.')); }, [refresh]);
  if (!eligible || !firebaseUser) return null;
  if (compact && !requests.length && !notice) return null;
  const message = parent ? 'Request sent. Your player can confirm on their dashboard to share their team schedule.' : 'Request sent. Your parent can confirm in Family Hub or on their dashboard.';
  async function act(action: string, id?: string) {
    if (busy || !firebaseUser) return;
    setBusy(true);
    setNotice('');
    try {
      await connectionApi(firebaseUser, { action, email, id });
      if (action === 'request') setEmail('');
      setNotice(action === 'request' ? message : action === 'accept' ? 'Family connected. Your existing roster entry stays in place.' : 'Request declined.');
      await refresh();
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  return <section aria-label="Family connections" className="space-y-4 rounded-2xl border border-t-4 border-t-primary bg-card p-5 text-card-foreground">
    <header className="flex items-center justify-between gap-3"><h2 className="text-xl font-black tracking-tight">Family connections</h2>
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => void refresh().then(() => setNotice('Requests refreshed.')).catch(() => setNotice('Could not refresh requests.'))}>Refresh</Button></header>
    {joined && <p role="status">{joined === 'missing' ? 'You joined the team. No Squad account uses that email. Re-enter your parent’s sign-in email below.' : joined === 'retry' ? 'You joined the team. The family request could not be submitted. You can try again below.' : 'You joined the team. ' + message}</p>}
    {requests.map(r => <div key={r.id} className="space-y-2 rounded-xl border p-3">
      <p><strong>{r.name}</strong> ({r.email}) wants to connect as your {r.fromParent ? 'parent or guardian' : 'player'}.</p>
      <p className="text-sm text-muted-foreground">Confirm only if you recognize them. A linked parent can view and manage the player’s family and team information.</p>
      <Button disabled={busy} onClick={() => void act('accept', r.id)}>Confirm connection</Button>{' '}
      <Button disabled={busy} variant="outline" onClick={() => void act('decline', r.id)}>Decline</Button>
    </div>)}
    {!compact && (linked && !parent ? <p>Your player account is connected to your family.</p> : <form className="space-y-3" onSubmit={e => { e.preventDefault(); void act('request'); }}>
      <p className="text-sm text-muted-foreground">{parent ? 'Does your player already have a Squad account? Enter their sign-in email. They can confirm on their dashboard without creating another roster entry.' : 'Enter the email your parent uses for their Squad parent account. They can confirm in Family Hub or on their dashboard.'}</p>
      <label className="grid gap-1 text-sm font-bold">{parent ? 'Player’s account email' : 'Parent’s account email'}<Input type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label>
      <Button disabled={busy || !validFamilyEmail(email)} type="submit">Request connection</Button>
    </form>)}
    {notice && <p role="status" className="text-sm">{notice}</p>}
  </section>;
}
