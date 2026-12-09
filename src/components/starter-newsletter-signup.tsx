'use client';

import { toast } from '@/hooks/use-toast';

export function StarterNewsletterSignup({ checked, onChange }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 rounded-xl border p-4 text-sm">
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} className="mt-1" />
      <span>Email me The Squad’s monthly newsletter with free Sports Hub guides, printable resources, and Squad Pro features and offers. I can unsubscribe anytime.</span>
    </label>
  );
}

export async function enrollStarterNewsletter(email: string, name: string) {
  try {
    const response = await fetch('/api/newsletter/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, source: 'starter_signup' }),
    });
    if (!response.ok) throw new Error();
  } catch {
    toast({ title: 'Your account is ready', description: 'We could not confirm newsletter enrollment. You can try again from the Sports Hub signup form.' });
  }
}
