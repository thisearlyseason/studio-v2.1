'use client';

import { useEffect, useState } from 'react';
import document from './e-sign-consent.json';
import { ESIGN_CONSENT_VERSION } from '@/lib/esign-consent';
import './legal.css';

const label = 'I agree to use electronic records and signatures.';

export function SignatureConsent({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const [channelId, setChannelId] = useState('');
  useEffect(() => {
    if (!('BroadcastChannel' in window)) return;
    const id = crypto.randomUUID();
    const channel = new BroadcastChannel('squad-esign-' + id);
    channel.onmessage = event => {
      if (event.data === ESIGN_CONSENT_VERSION) onChange(true);
    };
    setChannelId(id);
    return () => channel.close();
  }, [onChange]);
  return <section className="space-y-3 py-3 text-base">
    <a className="font-bold underline" href={channelId ? '/e-sign-consent?signing=' + channelId : '/e-sign-consent'} target="_blank" rel="noreferrer">{document.title}</a>
    <p>Last updated: 28 November 2026 · {document.meta.find(line => line.startsWith('Consent Version'))}</p>
    <div tabIndex={0} role="region" aria-label={document.title} className="legal-copy max-h-72 overflow-y-auto border-y px-2" dangerouslySetInnerHTML={{ __html: document.html }} />
    <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={checked} onChange={event => onChange(event.target.checked)} />{label}</label>
  </section>;
}

export function ConsentControls() {
  const [checked, setChecked] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  function continueToSigning() {
    if (!checked) return;
    const id = new URLSearchParams(window.location.search).get('signing');
    if (id && /^[a-f0-9-]{36}$/i.test(id) && 'BroadcastChannel' in window) {
      const channel = new BroadcastChannel('squad-esign-' + id);
      channel.postMessage(ESIGN_CONSENT_VERSION);
      channel.close();
      setConfirmed(true);
    } else {
      window.location.assign('/family#family-waivers');
    }
  }
  return <div className="my-6 space-y-4">
    <label className="flex items-center gap-2"><input type="checkbox" checked={checked} onChange={event => {setChecked(event.target.checked); setConfirmed(false);}} />{label}</label>
    <button type="button" className="rounded bg-primary px-4 py-2 text-white disabled:opacity-50" disabled={!checked} onClick={continueToSigning}>Continue to signature</button>
    {confirmed && <p role="status">Return to your signing form to complete your signature.</p>}
  </div>;
}
