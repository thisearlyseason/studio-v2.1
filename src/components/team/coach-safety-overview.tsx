'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/firebase';
import { useTeam } from '@/components/providers/team-provider';
import { Button } from '@/components/ui/button';
import { authHeader, getAuthToken } from '@/lib/client-auth';
import { seasonRequestHeaders } from '@/lib/client-season-scope';

type Row = { memberId: string; name: string; checks: { id: string; label: string; status: string; renewal: string }[] };
const rank = ['Overdue','Due today','Due soon','Missing','Current','Recorded'];
const attention = (status: string) => rank.indexOf(status) < 4;

export function CoachSafetyOverview() {
  const { activeTeam, members, user, isSuperAdmin } = useTeam();
  const admin = !!activeTeam && !!user && (isSuperAdmin || activeTeam.ownerUserId === user.id ||
    members.some(m => m.status !== 'removed' && (m.userId || m.id) === user.id && m.role === 'Admin'));
  return admin && activeTeam ? <Overview key={activeTeam.id + '/' + user.id} teamId={activeTeam.id}/> : null;
}

function Overview({ teamId }: { teamId: string }) {
  const auth = useAuth();
  const [rows,setRows] = useState<Row[] | null>(null);
  const [enabled,setEnabled] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [filter,setFilter] = useState('Needs attention');
  const [refresh,setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setError('');
      const response = await fetch('/api/teams/coach-safety', { method:'POST', cache:'no-store', signal:controller.signal,
        headers:{ ...authHeader(await getAuthToken(auth)), ...seasonRequestHeaders(), 'Content-Type':'application/json' },
        body:JSON.stringify({ teamId, action:'overview' }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load coach safety checks.');
      if (!controller.signal.aborted) { setRows(data.coaches); setEnabled(data.enabled); }
    }
    load().catch(e => { if (!controller.signal.aborted) { setRows(null); setError(e.message); } });
    return () => controller.abort();
  }, [auth,teamId,refresh]);

  async function changeEmail() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/teams/coach-safety', { method:'POST', headers:{ ...authHeader(await getAuthToken(auth)), ...seasonRequestHeaders(), 'Content-Type':'application/json' },
        body:JSON.stringify({ teamId, action:'preferences', enabled:!enabled }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save your reminder preference.');
      setEnabled(data.enabled);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not update reminders.'); }
    finally { setBusy(false); }
  }

  const visible = (rows || []).map(row => ({ ...row, checks: row.checks.filter(c =>
    filter === 'All checks' || (filter === 'Needs attention' ? attention(c.status) : c.status === filter || (filter === 'Due soon' && c.status === 'Due today')))
    .sort((a,b) => rank.indexOf(a.status)-rank.indexOf(b.status) || a.renewal.localeCompare(b.renewal)) }))
    .filter(row => row.checks.length).sort((a,b) => rank.indexOf(a.checks[0].status)-rank.indexOf(b.checks[0].status) || a.name.localeCompare(b.name));
  return <section className="mb-6 space-y-4 rounded-2xl border bg-card p-5 text-card-foreground" aria-label="Coach safety overview">
    <h2 className="text-2xl font-bold">Coach safety overview</h2>
    {rows && <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="text-sm font-medium">Show checks<select className="mt-1 block rounded-md border bg-background p-2" value={filter} onChange={e => setFilter(e.target.value)}>
          {['Needs attention','Missing','Due soon','Overdue','All checks'].map(option => <option key={option}>{option}</option>)}
        </select></label>
        <span className="text-sm text-muted-foreground">Renewals appear 30 days before the due date.</span>
      </div>
      {!visible.length && <p>{!rows.length ? 'No active coaches on this team.' : 'No checks match this view.'}</p>}
      <ul className="divide-y">{visible.map(row => <li key={row.memberId} className="py-3">
        <Link className="font-semibold underline" href={'/roster?team='+encodeURIComponent(teamId)+'&coach='+encodeURIComponent(row.memberId)}>{row.name}</Link>
        <ul className="mt-1 space-y-1">{row.checks.map(c => <li key={c.id} className="flex flex-wrap justify-between gap-x-4 text-sm"><span>{c.label}</span><span className={c.status === 'Overdue' ? 'font-semibold text-destructive' : 'text-muted-foreground'}>{c.status}{c.renewal && ' · '+c.renewal}</span></li>)}</ul>
      </li>)}</ul>
      <label className="flex items-start gap-3 border-t pt-4 text-sm"><input type="checkbox" className="mt-1" checked={enabled} disabled={busy} onChange={changeEmail}/>
        <span>Email me when a check is due<span className="block text-muted-foreground">Send a reminder to my verified account email for this team, including overdue renewals.</span></span>
      </label>
    </>}
    {!rows && !error && <p role="status">Loading coach safety checks…</p>}
    {error && <div role="alert">{error} <Button size="sm" variant="outline" onClick={() => setRefresh(r => r+1)}>Reload overview</Button></div>}
  </section>;
}
