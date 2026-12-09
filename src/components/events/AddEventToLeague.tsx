'use client';

import { useState } from 'react';
import { useAuth } from '@/firebase';
import { authHeader, getAuthToken } from '@/lib/client-auth';
import { clientSeasonScope } from '@/lib/client-season-scope';
import { Button } from '@/components/ui/button';

type Option = { id: string; name: string };
type Review = { side: string; name: string; matches: Option[] };

export function AddEventToLeague({teamId, event}: {teamId: string; event: {id: string; leagueId?: string; leagueName?: string; opponent?: string; eventType: string}}) {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const [leagues, setLeagues] = useState<Option[]>([]);
  const [leagueId, setLeague] = useState('');
  const [opponent, setOpponent] = useState('');
  const [choices, setChoices] = useState<Record<string,string>>({});
  const [review, setReview] = useState<Review>();
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(action: 'list' | 'add') {
    if (!auth || busy) return;
    setOpen(true); setBusy(true); setError('');
    try {
      const scope = clientSeasonScope();
      const response = await fetch('/api/leagues/team-event', { method: 'POST',
        headers: { ...authHeader(await getAuthToken(auth)), 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, teamId, leagueId, eventId: event.id, seasonId: scope?.teamId === teamId ? scope.seasonId : 'original', opponent, choices }) });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      if (action === 'list') { setLeagues(result.leagues); setLeague(result.leagues[0]?.id || ''); }
      else if (result.review) setReview(result.review);
      else setSaved(result.name || 'League');
    } catch (err) { setError(err instanceof Error ? err.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  if (event.leagueId || saved) return <p role="status" className="rounded-xl bg-white/10 p-3 text-sm text-white">League {event.eventType} · {saved || event.leagueName || 'Linked'}</p>;
  if (!open) return <Button variant="secondary" onClick={()=>submit('list')}>Add to league</Button>;
  const field = 'block mt-1 w-full rounded-lg border border-input bg-background p-2 text-foreground';
  return <section className="space-y-3 rounded-xl bg-background p-4 text-sm text-foreground">
    <h3 className="font-bold">Add to league</h3>
    {leagues.length > 0 && <label className="block">League<select className={field} disabled={busy} value={leagueId} onChange={e=>{setLeague(e.target.value);setReview(undefined);setChoices({});}}>{leagues.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
    {!busy && !error && !leagues.length && <p>This team doesn’t run an active league yet.</p>}
    {leagueId && event.eventType === 'game' && !event.opponent && <label className="block">Opposing team<input className={field} maxLength={160} value={opponent} disabled={busy} onChange={e=>{setOpponent(e.target.value);setReview(undefined);setChoices({});}} /></label>}
    {review && <label className="block">“{review.name}” resembles a team in this league. Which team should this activity use?
      <select className={field} value={choices[review.side] || ''} disabled={busy} onChange={e=>setChoices({...choices,[review.side]:e.target.value})}>
        <option value="">Choose a team</option>{review.matches.map(m=><option key={m.id} value={m.id}>Use {m.name}</option>)}<option value="new">Add “{review.name}” as a separate team</option>
      </select></label>}
    {error && <p role="alert">{error}</p>}
    <div className="flex flex-wrap gap-2">
      {(leagueId || busy) && <Button disabled={busy || !!(review && !choices[review.side]) || (event.eventType==='game' && !event.opponent && !opponent.trim())} onClick={()=>submit('add')}>{busy ? 'Loading…' : 'Add to league'}</Button>}
      <Button variant="outline" disabled={busy} onClick={()=>{setOpen(false);setReview(undefined);setChoices({});}}>Cancel</Button>
    </div>
  </section>;
}
