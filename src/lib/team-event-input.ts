import {arrivalOptions} from './arrival-time';
import { normalizeTeamEventInterval } from './team-event-interval';

function cleanCalendarDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

function clockMinutes(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours <= 23 && minutes <= 59 ? (hours * 60) + minutes : null;
}

/** Server-side validation shared by create, update, and series mutations. */
export function validateTeamEventInput(value: Record<string, unknown>): void {
  if (value.arrivalMinutes !== undefined && value.arrivalMinutes !== 0 && (!arrivalOptions.some(n=>n===value.arrivalMinutes) || !['game','practice'].includes(String(value.eventType)))) throw new Error('Choose a valid arrival time for a game or practice.');
  if (value.jerseyInstructions !== undefined &&
      (typeof value.jerseyInstructions !== 'string' || value.jerseyInstructions.length > 200)) {
    throw new Error('Jersey instructions must be text of 200 characters or fewer.');
  }
  const title = typeof value.title === 'string' ? value.title.trim() : '';
  if (!title || title.length > 200) throw new Error('A valid event title is required.');
  const date = cleanCalendarDate(value.date);
  const startTime = value.startTime ?? value.time;
  const timePending = startTime === undefined || startTime === '';
  if (timePending && value.endTime) throw new Error('Set a start time before setting an end time.');
  if (!date || (!timePending && !normalizeTeamEventInterval(value))) throw new Error('A valid event date and time are required.');
  if (value.endDate === undefined) return;
  const endDate = cleanCalendarDate(value.endDate);
  if (!endDate || endDate < date) throw new Error('A valid event end date is required.');
  const start = clockMinutes(value.startTime);
  const end = clockMinutes(value.endTime);
  if (endDate === date && start !== null && end !== null && end <= start) {
    throw new Error('An event end time must follow its start time on the same day.');
  }

}
