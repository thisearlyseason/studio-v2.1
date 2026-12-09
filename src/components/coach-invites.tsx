"use client";

import { useState } from 'react';
import { useAuth } from '@/firebase';
import { getAuthToken } from '@/lib/client-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function CoachInvites({ teamId }: { teamId: string }) {
  const auth = useAuth();
  const [mode, setMode] = useState('email');
  const [email, setEmail] = useState('');
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return <section className="space-y-3 rounded-xl border border-white/20 p-4">
    <h3 className="font-bold">Coach invitations</h3>
    <label className="block text-sm">Invitation type
      <select className="block w-full rounded-md border bg-background p-2 text-foreground" value={mode} disabled={busy} onChange={e => { setMode(e.target.value); setLink(''); setMessage(''); }}>
        <option value="email">Link for a specific email</option><option value="shared">Shareable coach link</option>
      </select>
    </label>
    <p className="text-sm">{mode === 'shared' ? 'Send the same link privately to your coaching staff. Each verified adult account that accepts gets coach access. Creating a new shared link disables the previous one.' : 'Invite one coach. Only the verified email address below can accept.'} Each link expires in seven days.</p>
    <form className="space-y-2" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      setBusy(true); setMessage(''); setLink('');
      try {
        const response = await fetch('/api/teams/coach-invitations', { method: 'POST', headers: { Authorization: 'Bearer ' + await getAuthToken(auth), 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'create', teamId, mode, ...(mode === 'email' ? { email } : {}) }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setLink(window.location.origin + '/invitation/' + data.id);
      } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not create the link.'); }
      finally { setBusy(false); }
    }}>
      {mode === 'email' && <label className="block text-sm">Coach email<Input type="email" required disabled={busy} value={email} className="bg-background text-foreground" onChange={e => { setEmail(e.target.value); setLink(''); setMessage(''); }} /></label>}
      <Button type="submit" disabled={busy} variant="secondary">{busy ? 'Creating…' : 'Create coach invite link'}</Button>
    </form>
    {mode === 'shared' && <Button variant="secondary" disabled={busy} onClick={async () => {
      setBusy(true);
      try {
        const response = await fetch('/api/teams/coach-invitations', { method: 'POST', headers: { Authorization: 'Bearer ' + await getAuthToken(auth), 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'disableShared', teamId }) });
        if (!response.ok) throw new Error('Could not disable the shared link.');
        setLink(''); setMessage('Shared coach link disabled.');
      } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not disable the link.'); }
      finally { setBusy(false); }
    }}>Disable shared link</Button>}
    {link && <div className="space-y-2"><Input aria-label="Coach invite link" readOnly value={link} className="bg-background text-foreground" onFocus={e => e.target.select()} /><Button variant="secondary" onClick={async () => {
      try { await navigator.clipboard.writeText(link); setMessage('Coach invite link copied.'); }
      catch { setMessage('Select the link above and copy it to share.'); }
    }}>Copy coach invite link</Button></div>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
