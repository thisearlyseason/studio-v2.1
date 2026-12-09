import type { TeamEvent } from '@/components/providers/team-provider';

export function ActivityKit({ event }: { event: TeamEvent }) {
  const equipment = event.assignments?.filter(task => task.kind === 'equipment');
  if (!event.jerseyInstructions && !equipment?.length && !event.lastScheduleChanges?.length) return null;
  return (
    <div className="space-y-3 break-words border-t border-white/15 pt-3">
      {!!event.lastScheduleChanges?.length && <div><p className="text-xs font-semibold">Latest activity change</p>{event.lastScheduleChanges.map(change=><p key={change.label}>{change.label}: {change.before || 'Not set'} → {change.after || 'Not set'}</p>)}</div>}
      {event.jerseyInstructions && <div><p className="text-xs font-semibold">Jersey or uniform</p><p>{event.jerseyInstructions}</p></div>}
      {!!equipment?.length && <div>
        <p className="text-xs font-semibold">Equipment to bring</p>
        <ul className="space-y-1">{equipment.map(task => (
          <li key={task.id}>{task.title} · {task.assigneeName || task.assignedToName || 'Volunteer needed'}</li>
        ))}</ul>
      </div>}
    </div>
  );
}
