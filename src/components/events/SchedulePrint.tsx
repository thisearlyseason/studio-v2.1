'use client';

import { useClockFormat } from '@/hooks/use-clock-format';
import { familyScheduleColors } from '@/lib/family-schedule-colors';
import { useState } from 'react';
import { format } from 'date-fns';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useTeam } from '@/components/providers/team-provider';
import { shareNativeFile } from '@/lib/native-documents';
import type { PrintLayout } from '@/lib/schedule-print-pdf';

type Props = { date: Date; master: boolean; agenda: boolean; selectedChildren: string[]; types: string[]; search: string; autoOpen: boolean };
const inputStyle = 'mt-1 block min-h-11 w-full rounded-md border bg-background px-3 text-foreground';

export function SchedulePrint({ date, master, agenda, selectedChildren, types, search, autoOpen }: Props) {
  const clockMode = useClockFormat();
  const { db, activeTeam, teams, myChildren, isParent } = useTeam();
  const currentMonth = format(date, 'yyyy-MM');
  const [open,setOpen] = useState(autoOpen);
  const [layout,setLayout] = useState<PrintLayout>(agenda ? 'agenda' : 'calendar');
  const [range,setRange] = useState('month');
  const [first,setFirst] = useState(currentMonth);
  const [last,setLast] = useState(currentMonth);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const family = master && isParent && !!myChildren?.length;
  const colors = familyScheduleColors(myChildren || []);
  const children = (myChildren || []).filter(child => !selectedChildren.length || selectedChildren.includes(child.id));
  const names = (id: string) => teams.find(team => team.id === id)?.name || (id === activeTeam?.id ? activeTeam?.teamName : '') || 'Team';
  const teamIds = family ? [...new Set(children.flatMap(child => child.joinedTeamIds || []))] : activeTeam ? [activeTeam.id] : [];
  const squads = teamIds.map(id => ({
    id, name: names(id),
    athletes: family ? children.filter(child => child.joinedTeamIds?.includes(id)).map(child => ({ name: child.firstName?.trim() || 'Athlete', color: colors.get(child.id)! })) : [],
  }));
  const scope = family ? 'Family schedule' : squads[0]?.name || 'Team schedule';
  const allGames = layout === 'agenda' && range === 'games';
  const validMonth = (v: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
  const valid = allGames || (validMonth(first) && (range !== 'range' || (validMonth(last) && last >= first)));
  function toggle(next: boolean) {
    if (busy) return;
    if (next) { setFirst(currentMonth);setLast(currentMonth);setLayout(agenda?'agenda':'calendar');setRange('month');setError(''); }
    setOpen(next);
  }
  async function download() {
    if (!db || !valid || !squads.length || busy) return;
    setBusy(true);setError('');
    try {
      const [{ buildSchedulePdf }, { readPrintSchedule }] = await Promise.all([import('@/lib/schedule-print-pdf'),import('@/lib/schedule-print-data')]);
      const loadLogo = async (name: string) => {
        const res = await fetch('/schedule-print/' + name + '.png');
        if (!res.ok) throw new Error('Logo unavailable');
        return new Uint8Array(await res.arrayBuffer());
      };
      const [events,squadLogo,gamedayLogo] = await Promise.all([readPrintSchedule(db,squads),loadLogo('squad'),loadLogo('gameday')]);
      const filtered = allGames ? events : events.filter(row => types.includes(row.kind) && row.title.toLowerCase().includes(search.toLowerCase()));
      const pdf = buildSchedulePdf(filtered,{clockMode,layout,first,last:range==='range'?last:first,allGames,scope},[squadLogo,gamedayLogo]);
      const filename = 'The Squad - ' + (allGames ? 'All games' : first + (range==='range' && first!==last ? ' to '+last : '')) + ' - ' + layout + '.pdf';
      if (!shareNativeFile(filename,new Uint8Array(pdf.output('arraybuffer')))) pdf.save(filename);
      setOpen(false);
    } catch { setError('The PDF could not be prepared. Check your connection and try again.'); }
    finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={toggle}>
    <DialogTrigger asChild><Button variant="outline" size="sm" aria-label="Print schedule" title="Print schedule"><Printer className="h-4 w-4"/><span className="hidden sm:inline">Print schedule</span></Button></DialogTrigger>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
      <DialogHeader><DialogTitle>Print schedule</DialogTitle><DialogDescription>{family ? 'Includes events for ' + children.map(c=>c.firstName || 'Athlete').join(', ') + ' across their linked teams.' : scope}</DialogDescription></DialogHeader>
      <label className="text-sm font-medium">Layout<select className={inputStyle} value={layout} onChange={e=>{setLayout(e.target.value as PrintLayout);if(range==='games')setRange('month');}}>
        <option value="calendar">Monthly calendar · Landscape</option><option value="agenda">Agenda · Portrait</option>
      </select></label>
      <label className="text-sm font-medium">Print range<select className={inputStyle} value={range} onChange={e=>setRange(e.target.value)}>
        <option value="month">One month</option><option value="range">Month range</option>{layout==='agenda' && <option value="games">All games · All dates</option>}
      </select></label>
      {!allGames && <div className="flex flex-wrap gap-3"><label className="min-w-0 flex-1 text-sm font-medium">{range==='range'?'From':'Month'}<input required type="month" className={inputStyle} value={first} onChange={e=>{setFirst(e.target.value);if(e.target.value>last)setLast(e.target.value);}}/></label>
        {range==='range' && <label className="min-w-0 flex-1 text-sm font-medium">Through<input required type="month" min={first} className={inputStyle} value={last} onChange={e=>setLast(e.target.value)}/></label>}</div>}
      <p className="text-sm text-muted-foreground">{allGames ? 'Includes games and tournament matches across all dates.' : layout==='calendar' ? 'One landscape page per month, using your activity and search filters.' : 'Activities grouped by day. Each month starts on a new page.'}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button disabled={busy || !db || !squads.length || !valid} onClick={download}>{busy?'Preparing PDF…':'Get printable PDF'}</Button>
    </DialogContent>
  </Dialog>;
}
