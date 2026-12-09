'use client';

import { useEffect, useState } from 'react';
import { useUser } from '@/firebase';

export function StarterOfferPreference() {
  const { user } = useUser();
  const [setting, setSetting] = useState<{ eligible: boolean; enabled: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    setSetting(null);
    if (user?.emailVerified) void user.getIdToken().then(token =>
      fetch('/api/starter-offers/preference', { headers: { Authorization: 'Bearer ' + token } })
    ).then(async response => {
      if (response.ok) { const data = await response.json(); if (active) setSetting(data); }
    }).catch(() => {});
    return () => { active = false; };
  }, [user]);
  if (!user || !setting || (!setting.eligible && !setting.enabled)) return null;

  async function update(enabled: boolean) {
    if (!user || !setting) return;
    setBusy(true);
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/starter-offers/preference', { method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled }) });
      if (!response.ok) throw new Error();
      setSetting({ ...setting, enabled });
      setMessage('Email preference saved.');
    } catch { setMessage('Could not save your preference. Please try again.'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-2 rounded-xl border p-5">
    <h2 className="text-xl font-bold">Organizer emails</h2>
    <label className="flex items-start gap-3"><input type="checkbox" checked={setting.enabled} disabled={busy}
      onChange={event => void update(event.target.checked)} className="mt-1" />
      Email me twice a month about paid plan features for Starter organizers.</label>
    <p role="status" className="text-sm">{message}</p>
  </section>;
}
