import { normalizeTeamEventInterval, teamEventIntervalsOverlap } from './team-event-interval';
import { eventDate } from './team-home-events';
import { format } from 'date-fns';

type Row = Record<string, unknown>;
const display = (v: unknown) => v == null ? '' : String(v).trim();
export function scheduleChanges(before: Row, update: Row) {
  const labels = { date: 'Date', startTime: 'Start time', endTime: 'End time', location: 'Venue', jerseyInstructions: 'Jersey' };
  const changes = Object.entries(labels).flatMap(([key, label]) => {
    const value = (row: Row) => key === 'date' && eventDate(row[key]) ? format(eventDate(row[key])!, 'yyyy-MM-dd') : display(row[key]);
    if (!(key in update) || value(before) === value(update)) return [];
    return [{ label, before: value(before), after: value(update) }];
  });
  return changes.length ? { lastScheduleChanges: changes } : {};
}
export function fixtureInputTime(time?: string) {
  const interval = normalizeTeamEventInterval({date:'2000-01-01',startTime:time});
  if (!interval) return '';
  return [Math.floor(interval.startMinute / 60), interval.startMinute % 60].map(n => String(n).padStart(2,'0')).join(':');
}
export function activityOrder(row: Row) {
  const date = eventDate(row.date);
  if (!date) return Infinity;
  const start = normalizeTeamEventInterval({ date: format(date,'yyyy-MM-dd'), startTime: row.startTime || row.time });
  return new Date(date.getFullYear(),date.getMonth(),date.getDate(),0,start?.startMinute ?? 1439).getTime();
}
export function venueConflict(a: Row,b: Row) {
  if (a === b || (a.sourceGameId && a.sourceGameId === b.sourceGameId)) return false;
  const sameVenue = a.resourceId && b.resourceId ? a.resourceId === b.resourceId : display(a.location).toLowerCase() === display(b.location).toLowerCase() && !!display(a.location);
  const interval = (r: Row) => normalizeTeamEventInterval({ ...r, date: eventDate(r.date) && format(eventDate(r.date)!,'yyyy-MM-dd'), endTime: r.endTime || undefined });
  return !!sameVenue && teamEventIntervalsOverlap(interval(a), interval(b));
}
export function gameAttention(game: Row, now = new Date()) {
  if (game.isArchived || game.isCancelled || /cancel|postpone/i.test(display(game.status))) return '';
  if (game.isCompleted) return game.score1 == null || game.score2 == null ? 'Enter final score' : '';
  const day = eventDate(game.date);
  if (!day) return 'Set date and time';
  const today = new Date(now.getFullYear(),now.getMonth(),now.getDate());
  if (day < today) return 'Confirm result';
  const limit = new Date(today); limit.setDate(limit.getDate()+7);
  if (day >= limit) return '';
  return [!display(game.time) && 'Set time', !display(game.location) && 'Set venue'].filter(Boolean).join(' · ');
}
