'use client';
import { useClockFormat } from '@/hooks/use-clock-format';
import { formatActivityTime } from '@/lib/format-activity-time';
type Activity = {title: string; type: string; date: string; time: string; location: string; participants: {id: string; name: string}[]; isHome: boolean};

export function LeagueTeamActivities({league}: {league: {id:string; linkedActivities?: Record<string,Activity>}}) {
  const clockMode = useClockFormat();
  const activities = Object.entries(league.linkedActivities || {}).sort(([,a],[,b]) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  if (!activities.length) return null;
  return <section className="mb-5 rounded-2xl border bg-card p-5">
    <h2 className="text-lg font-bold">From team schedules</h2>
    <ul className="divide-y">{activities.map(([id,a])=><li key={id} className="py-3">
      <span className="text-xs font-semibold text-muted-foreground">{a.type === 'practice' ? 'League practice' : 'League game'}</span>
      <p className="font-semibold">{a.type === 'practice' ? a.title || 'Practice' : (a.isHome ? a.participants : [...a.participants].reverse()).map(p=>p.name).join(' vs ')}</p>
      <p className="text-sm text-muted-foreground">{[a.type === 'practice' && a.participants.map(p=>p.name).join(', '), a.date, a.time && formatActivityTime(a.time, clockMode), a.location].filter(Boolean).join(' · ')}</p>
    </li>)}</ul>
  </section>;
}
