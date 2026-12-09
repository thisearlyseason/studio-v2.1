'use client';
import {ArrivalLabel} from '@/components/events/ArrivalTime';
import { useAttendancePlayers } from '@/hooks/use-attendance-players';
import { useClockFormat } from '@/hooks/use-clock-format';
import { format } from 'date-fns';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useTeam, type TeamEvent } from '@/components/providers/team-provider';
import { useFamilySchedule } from '@/hooks/use-family-schedule';
import { activityOrder } from '@/lib/activity-priorities';
import { eventDate, nextTeamEvent, expandTournamentMatches, homeEventDateLabel } from '@/lib/team-home-events';
import { rsvpParticipantId } from '@/lib/team-rsvp-policy';

const panel = 'mb-4 space-y-3 rounded-2xl border bg-card p-5 text-card-foreground';
export function FamilyTimeline() {
  const schedule = useFamilySchedule();
  return <FamilyScheduleList {...schedule}/>;
}
export function FamilyScheduleList({householdEvents,householdGames,ready,squadNames,teamIds=[]}:Omit<ReturnType<typeof useFamilySchedule>,'teamIds'> & {teamIds?:string[]} & {squadNames?:{id:string;name?:string}[]}) {
  const clockMode = useClockFormat();
  const {teams,updateRSVP} = useTeam();
  const myChildren = useAttendancePlayers(true);
  const [selected,select] = useState('');
  const [chosenDay,setChosenDay] = useState('');
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState('');
  const childrenTeams = new Set(myChildren.flatMap(child => child.joinedTeamIds || []));
  const directTeams = [...new Set([...teamIds, ...householdEvents.map(e => e.teamId), ...householdGames.map(g => g.teamId)])].filter(id => id && !childrenTeams.has(id));
  const subjects = [...myChildren, ...directTeams.map(teamId => ({id:'team/'+teamId,firstName:'',lastName:'',joinedTeamIds:[teamId!]}))];
  const rows = subjects.filter(c => !selected || c.id === selected).flatMap(child =>
    [...new Set(child.joinedTeamIds || [])].flatMap(teamId => {
      const team = squadNames?.find(t => t.id === teamId) || teams.find(t => t.id === teamId);
      const events = householdEvents.filter(e => e.teamId === teamId);
      const matches = expandTournamentMatches(events,team || {id:teamId});
      const games = householdGames.filter(g => g.teamId === teamId && !events.some(e => e.id === g.id || e.sourceGameId === g.id)).map(g => ({...g,title:g.title || [g.team1,g.team2].filter(Boolean).join(' vs ') || 'Game',startTime:g.startTime || g.time || ''}));
      const parents = new Set(matches.map(m=>m.parentTournamentId));
      return [...events.filter(e=>!parents.has(e.id)),...matches,...games].filter(e => nextTeamEvent([e],teamId)).map(event => ({event,child,team,respond:!child.id.startsWith('team/') && !games.includes(event as typeof games[number])}));
    })).sort((a,b) => activityOrder(a.event)-activityOrder(b.event));
  const byDay = new Map<string, typeof rows>();
  for (const row of rows) {
    const date = eventDate(row.event.date);
    if (!date) continue;
    const key = format(date,'yyyy-MM-dd');
    const group = byDay.get(key);
    if (group) group.push(row);
    else byDay.set(key,[row]);
  }
  const days = [...byDay.keys()].sort();
  const day = byDay.has(chosenDay) ? chosenDay : days[0];
  const field = 'mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900';
  return <section aria-label="Family schedule" className="mb-4 min-w-0 overflow-hidden rounded-2xl border bg-card shadow-sm">
    <header className="flex items-center gap-3 border-l-4 border-[#cf1029] bg-[#0b2140] px-4 py-4 text-white sm:px-6">
      <CalendarDays aria-hidden="true" size={23}/><h2 className="text-xl font-bold text-white">Family schedule</h2>
    </header>
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap gap-3">
        {myChildren.length > 1 && <label className="min-w-0 flex-1 basis-40 text-sm font-semibold">Player
          <select className={field} value={selected} onChange={e=>{select(e.target.value);setFeedback('');}}>
            <option value="">All players</option>{myChildren.map(c=><option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}
          </select></label>}
        {days.length > 0 && <label className="min-w-0 flex-1 basis-48 text-sm font-semibold">Choose a day
          <select className={field} value={day} onChange={e=>{setChosenDay(e.target.value);setFeedback('');}}>
            {days.map(key=><option key={key} value={key}>{format(eventDate(key)!, 'EEEE, MMM d, yyyy')}</option>)}
          </select></label>}
      </div>
      {!ready && <p role="status" className="text-sm text-muted-foreground">Loading family schedule…</p>}
      {ready && !rows.length && <p className="text-sm text-muted-foreground">No upcoming activities.</p>}
      {(byDay.get(day) || []).map(({event,child,team,respond}) => {
        const participant = rsvpParticipantId(child);
        const parent = 'parentTournamentId' in event ? String(event.parentTournamentId) : '';
        return <article key={[child.id,event.teamId,event.id].join('/')} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/25 p-4">
          <div className="min-w-0 flex-1 basis-48">
            <h3 className="break-words text-base font-bold">{event.title}</h3>
            <p className="mt-1 text-sm">{[child.firstName,child.lastName].filter(Boolean).join(' ')}{child.firstName && ' · '}{team?.name || 'Squad'}</p>
            <p className="text-sm text-muted-foreground">{homeEventDateLabel(event, clockMode)}{event.location && ' · '+event.location}</p>
            <ArrivalLabel event={event}/>
          </div>
          {respond && <label className="min-w-32 text-sm font-semibold">{parent ? 'Tournament RSVP' : 'RSVP'}
            <select className={field} disabled={busy} value={event.userRsvps?.[participant] || ''} onChange={async e=>{
              setBusy(true);setFeedback('');
              try {await updateRSVP(parent || event.id,e.target.value,event.teamId,participant);setFeedback('Availability saved for '+child.firstName+'.');}
              catch {setFeedback('Could not save availability. Please try again.');} finally {setBusy(false);}
            }}><option value="" disabled>Select response</option><option value="going">Going</option><option value="declined">Decline</option><option value="maybe">Maybe</option></select>
          </label>}
        </article>;
      })}
      <p role="status" className="text-sm empty:hidden">{feedback}</p>
    </div>
  </section>;
}
export function RolePriorities() {
  const {user,isParent,isStaff,isPlayer,activeTeam,activeTeamEvents} = useTeam();
  if (!user) return null;
  const matches = expandTournamentMatches(activeTeamEvents,activeTeam);
  const parents = new Set(matches.map(match=>match.parentTournamentId));
  const events = [...activeTeamEvents.filter(event=>!parents.has(event.id)),...matches];
  const next = activeTeam && nextTeamEvent(events,activeTeam.id);
  const event = next as TeamEvent | undefined;
  return <>{isParent && <FamilyTimeline/>}{event && (isStaff || (isPlayer && (event.jerseyInstructions || event.assignments?.length))) && <EventPriorities event={event} standalone/>}</>;
}

export function EventPriorities({event, standalone = false}: {event: TeamEvent; standalone?: boolean}) {
  const clockMode = useClockFormat();
  const {user, isPlayer, isStaff, activeTeam, members, isMembersLoading} = useTeam();
  if (!user) return null;
  const roster = members.filter(m=>m.teamId===activeTeam?.id && m.status!=='removed' && (!('enrollmentRole' in m) || m.enrollmentRole!=='parent') && !/coach|manager|parent|staff/i.test(m.position || ''));
  const mine = new Set([user.id,...roster.filter(m=>m.userId===user.id || m.id===user.id).flatMap(m=>[m.id,m.playerId,m.userId])].filter(Boolean));
  const equipment = event?.assignments?.filter(a=>a.kind==='equipment') || [];
  const bring = equipment.filter(a=>mine.has(a.assigneeId || a.assignedToId || ''));
  const status = (m: typeof roster[number]) => event?.userRsvps?.[m.userId] || event?.userRsvps?.[m.id] || event?.userRsvps?.[m.playerId];
  const groups = [
    {label:'Going',items:roster.filter(m=>status(m)==='going').map(m=>m.name)},
    {label:'No response',items:roster.filter(m=>!status(m) || status(m)==='no_response').map(m=>m.name)},
    {label:'Open equipment',items:equipment.filter(a=>!a.assigneeId && !a.assignedToId && !a.assigneeName && !a.assignedToName && a.status!=='completed').map(a=>a.title)}
  ];
  const visibleGroups = groups.filter(group => group.items.length > 0);
  const showGear = isPlayer && (bring.length > 0 || Boolean(event.jerseyInstructions));
  if (!isStaff && !showGear) return null;
  const content = <>
    {showGear && <div className="space-y-1 text-sm"><h3 className="font-semibold">Wear &amp; bring</h3>
      {event.jerseyInstructions && <p>Wear {event.jerseyInstructions}</p>}
      {bring.map(item => <p key={item.id}>Bring {item.title}</p>)}
    </div>}
    {isStaff && <details className="group text-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-semibold focus-visible:outline-ring">
        Team readiness <ChevronDown aria-hidden="true" className="h-4 w-4 group-open:rotate-180"/>
      </summary>
      {isMembersLoading ? <p role="status">Loading roster…</p> : visibleGroups.length
        ? visibleGroups.map(group => <div key={group.label} className="mb-3">
          <h4 className="font-semibold">{group.label} ({group.items.length})</h4>
          <ul className="text-muted-foreground">{group.items.map((item,index) => <li key={index}>{item}</li>)}</ul>
        </div>)
        : <p className="pb-2 text-muted-foreground">No attendance or equipment updates.</p>}
    </details>}
  </>;
  return standalone ? <section className={panel}><h2 className="text-xl font-bold">{event.title}</h2><p>{homeEventDateLabel(event, clockMode)}</p>{content}</section>
    : <div className="mt-3 border-t pt-2">{content}</div>;
}
