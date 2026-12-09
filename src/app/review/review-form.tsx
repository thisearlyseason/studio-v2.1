'use client';

import { useRef, useState, type FormEvent } from 'react';

export function ReviewForm() {
  const attempt = useRef({ payload: '', id: '' });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const data = new FormData(event.currentTarget);
    const quoteFollowup = data.has('followup');
    const payload = {
      name: String(data.get('name')).trim(),
      email: String(data.get('email')).trim(),
      organization: String(data.get('organization') || '').trim(),
      inquiry: String(data.get('review')).trim(),
      quoteFollowup,
      kind: 'product_review',
    };
    const key = JSON.stringify(payload);
    if (attempt.current.payload !== key) attempt.current = { payload: key, id: crypto.randomUUID() };
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, submissionId: attempt.current.id }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Your review could not be sent. Please try again.');
      }
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try sending your review again.');
    } finally {
      setSending(false);
    }
  }
  if (sent) return <p role="status" className="rounded-lg border p-5">Thank you. Your review has been sent privately to The Squad team.</p>;
  const input = 'mt-1 block w-full rounded-md border bg-background px-3 py-2';
  return <form onSubmit={submit} className="space-y-4">
    <label className="block">Your review<textarea className={input} name="review" rows={5} required maxLength={3200} aria-describedby="review-note" /></label>
    <p id="review-note" className="text-sm text-muted-foreground">Your review goes privately to our team. Please leave out children’s names and private team information.</p>
    <label className="block">Your name<input className={input} name="name" autoComplete="name" required maxLength={120} /></label>
    <label className="block">Email<input className={input} name="email" type="email" autoComplete="email" required maxLength={254} /></label>
    <label className="block">Team or organization (optional)<input className={input} name="organization" autoComplete="organization" maxLength={200} /></label>
    <label className="flex items-start gap-2"><input type="checkbox" name="followup" className="mt-1"/>You may contact me about quoting my review. I’ll approve the wording and attribution before publication.</label>
    {error && <p role="alert">{error}</p>}
    <button type="submit" disabled={sending} className="rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground">{sending ? 'Sending…' : 'Send private review'}</button>
  </form>;
}
