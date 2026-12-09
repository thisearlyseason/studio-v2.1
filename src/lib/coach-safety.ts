export const safetyChecks = [
  { id: 'screening', label: 'Background screening', dateLabel: 'Review date', policy: false },
  { id: 'training', label: 'Safe sport or ethics training', dateLabel: 'Training completed', policy: false },
  { id: 'conduct', label: 'Code of conduct', dateLabel: 'Date signed', policy: true },
  { id: 'ruleOfTwo', label: 'Rule of Two policy', dateLabel: 'Date signed', policy: true },
] as const;

export type SafetyCheckId = typeof safetyChecks[number]['id'];
export type CheckFields = { completed: string; renewal: string; reviewer: string; version: string };
export type SafetyRecord = CheckFields & { revision: number; updatedAt: string; recordedBy: string };
export type CoachSafetyRecords = Partial<Record<SafetyCheckId, SafetyRecord>>;

export function isCoachProfile(member?: { position?: unknown; role?: unknown } | null) {
  return !!member && [member.position, member.role].some(value =>
    ['coach', 'head coach', 'assistant coach', 'coach guest'].includes(String(value || '').trim().toLowerCase()));
}

export function checkStatus(record: CheckFields | undefined, today: string) {
  if (!record?.completed) return 'Missing';
  if (!record.renewal) return 'Recorded';
  const days = (Date.parse(record.renewal) - Date.parse(today)) / 86400000;
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Due today';
  return days <= 30 ? 'Due soon' : 'Current';
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().startsWith(value + 'T');
}

export function validateCheck(id: SafetyCheckId, value: CheckFields, today: string) {
  if (!validDate(value.completed) || value.completed > today) return 'Choose a completion date of today or earlier.';
  if (value.renewal && (!validDate(value.renewal) || value.renewal < value.completed)) return 'Renewal must be on or after completion.';
  if (!value.reviewer.trim() || value.reviewer.length > 120) return 'Enter the name of the person who verified this check.';
  if (value.version.length > 100 || (safetyChecks.some(c => c.id === id && c.policy) && !value.version.trim())) return 'Enter the signed policy version.';
  return '';
}
