'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/firebase';
import { authHeader, getAuthToken } from '@/lib/client-auth';
import { seasonRequestHeaders } from '@/lib/client-season-scope';
import { safetyChecks, checkStatus, validateCheck, type CheckFields, type CoachSafetyRecords, type SafetyCheckId } from '@/lib/coach-safety';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Snapshot = { checks: CoachSafetyRecords; revisions: Partial<Record<SafetyCheckId, number>> };
const empty: CheckFields = { completed: '', renewal: '', reviewer: '', version: '' };
const statusColor: Record<string, string> = {
  Missing: 'bg-slate-100 text-slate-700', Overdue: 'bg-red-100 text-red-800',
  'Due soon': 'bg-amber-100 text-amber-900', 'Due today': 'bg-amber-100 text-amber-900',
  Recorded: 'bg-green-100 text-green-800', Current: 'bg-green-100 text-green-800',
};

export function CoachSafetyPanel({ teamId, memberId }: { teamId: string; memberId: string }) {
  const auth = useAuth();
  const [data, setData] = useState<Snapshot | null>(null);
  const [editing, setEditing] = useState<SafetyCheckId | null>(null);
  const [draft, setDraft] = useState<CheckFields>(empty);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [reload, setReload] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const today = new Date().toLocaleDateString('sv-SE');
  const request = useCallback(async (body: Record<string, unknown>, signal?: AbortSignal): Promise<Snapshot> => {
    const response = await fetch('/api/teams/coach-safety', { method: 'POST', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json', ...seasonRequestHeaders(), ...authHeader(await getAuthToken(auth)) },
      body: JSON.stringify({ teamId, memberId, ...body }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not open coach safety checks.');
    return result;
  }, [auth, teamId, memberId]);

  useEffect(() => {
    const controller = new AbortController();
    setData(null); setFeedback(''); setEditing(null);
    request({ action: 'read' }, controller.signal).then(snapshot => {
      if (!controller.signal.aborted) setData(snapshot);
    }).catch(err => { if (!controller.signal.aborted) setFeedback(err.message); });
    return () => controller.abort();
  }, [request, reload]);

  async function save(action: 'save' | 'clear') {
    if (!editing || !data || busy) return;
    if (action === 'save') {
      const error = validateCheck(editing, draft, today);
      if (error) { setFeedback(error); return; }
    }
    setBusy(true); setFeedback('');
    try {
      setData(await request({ action, checkId: editing, fields: draft, revision: data.revisions[editing] || 0 }));
      setFeedback(action === 'clear' ? 'Check marked missing.' : 'Check saved.');
      setEditing(null);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not save the check.');
    } finally { setBusy(false); }
  }

  return <section aria-label="Coach safety checks" className="w-full max-w-xl space-y-3 rounded-2xl border p-4 text-left">
    <h3 className="text-lg font-bold">Coach safety checks</h3>
    <p className="text-sm text-muted-foreground">Record verified dates here. Renewals are flagged 30 days before they are due. Review signed documents in Vault Archives.</p>
    {!data && !feedback && <p role="status">Loading checks…</p>}
    {data && safetyChecks.map(check => {
      const record = data.checks[check.id];
      const status = checkStatus(record, today);
      return <div key={check.id} className="space-y-2 border-t pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-semibold">{check.label}</h4>
          <span className={'rounded-full px-2 py-1 text-xs font-semibold ' + statusColor[status]}>{status}</span>
        </div>
        {record && <div className="space-y-1 text-sm">
          <p>{check.dateLabel} · {record.completed}{record.version && ' · Version ' + record.version}</p>
          <p>{record.renewal ? 'Renewal date · ' + record.renewal : 'No renewal date recorded'}</p>
          <p className="text-muted-foreground">Verified by {record.reviewer} · Recorded by {record.recordedBy}</p>
        </div>}
        {editing !== check.id ? <Button size="sm" variant="outline" disabled={busy} onClick={() => {
          setDraft(record ? { completed: record.completed, renewal: record.renewal, reviewer: record.reviewer, version: record.version } : { ...empty, reviewer: auth?.currentUser?.displayName || '' });
          setEditing(check.id); setFeedback(''); setConfirmClear(false);
        }}>{record ? 'Edit check' : 'Record check'}</Button> :
          <form className="space-y-3 rounded-xl bg-muted/40 p-3" onSubmit={e => { e.preventDefault(); void save('save'); }}>
            <fieldset disabled={busy} className="grid gap-3 text-sm sm:grid-cols-2">
              <label>{check.dateLabel}<Input required type="date" max={today} value={draft.completed} onChange={e => setDraft({ ...draft, completed: e.target.value })}/></label>
              <label>Renewal date (optional)<Input type="date" min={draft.completed} value={draft.renewal} onChange={e => setDraft({ ...draft, renewal: e.target.value })}/></label>
              <label>Verified by<Input required maxLength={120} value={draft.reviewer} onChange={e => setDraft({ ...draft, reviewer: e.target.value })}/></label>
              {check.policy && <label>Signed policy version<Input required placeholder="e.g. 2026–27" maxLength={100} value={draft.version} onChange={e => setDraft({ ...draft, version: e.target.value })}/></label>}
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} size="sm" type="submit">Save check</Button>
              <Button disabled={busy} size="sm" type="button" variant="outline" onClick={() => {setEditing(null); setFeedback('');}}>Cancel</Button>
              {record && <Button disabled={busy} size="sm" type="button" variant="ghost" onClick={() => confirmClear ? void save('clear') : setConfirmClear(true)}>{confirmClear ? 'Confirm mark missing' : 'Mark missing'}</Button>}
            </div>
          </form>}
      </div>;
    })}
    {feedback && <p role="status" className="text-sm">{feedback}</p>}
    {feedback && !busy && (!data || editing) && <Button variant="outline" size="sm" onClick={() => setReload(v => v+1)}>Reload checks</Button>}
  </section>;
}
