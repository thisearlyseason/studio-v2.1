export type ClockFormat = '12' | '24';

export function formatActivityTime(value?: string | null, mode: ClockFormat = '12'): string {
  const input = value?.trim();
  if (!input) return 'TBD';
  const match = /^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?\s*(am|pm)?$/i.exec(input);
  if (!match) return input;
  let hour = Number(match[1]);
  const period = match[3]?.toUpperCase();
  if (hour > 23 || (period && (hour < 1 || hour > 12))) return input;
  if (period) hour = hour % 12 + (period === 'PM' ? 12 : 0);
  if (mode === '24') return String(hour).padStart(2, '0') + ':' + match[2];
  return (hour % 12 || 12) + ':' + match[2] + (hour < 12 ? ' AM' : ' PM');
}
