import { permitsLegacyOrPaidPortals } from '@/lib/public-portal-data';
import { CALENDAR_TYPES, type CalendarType, type EntityRef, type CalendarEntry } from './model';
import type { Scope } from './store';

export async function teamPageFeatures(scope: Scope, ref: EntityRef, types: readonly CalendarType[], join: boolean, now: number) {
  const entries: CalendarEntry[] = [];
  let joinUrl = '';
  if (!['team', 'school', 'program'].includes(ref.kind)) return { entries, joinUrl };
  if (join) {
    const team = await scope.get(`teams/${ref.id}`);
    const code = [team?.teamCode, team?.code, team?.inviteCode].find(value => typeof value === 'string' && value.trim());
    if (team && code && team.isArchived !== true && team.isActive !== false && team.rapidJoinEnabled !== false &&
        permitsLegacyOrPaidPortals(team.planId, team.plan_type, team.subscriptionPlanId)) {
      joinUrl = `/register/squad/${encodeURIComponent(ref.id)}?code=${encodeURIComponent(code.trim())}`;
    }
  }
  if (types.length && scope.upcoming) {
    const from = new Date(now).toISOString().slice(0, 10);
    const until = new Date(Date.parse(from) + 90 * 86400000).toISOString().slice(0,10);
    const rows = await scope.upcoming(`teams/${ref.id}/events`, from);
    for (const row of rows) {
      if ((row.teamId && row.teamId !== ref.id) || row.isPrivate || row.isDeleted || row.isArchived || row.isCancelled || row.isPublic === false || row.isPublished === false || row.isActive === false ||
          (row.visibility && !['public','everyone'].includes(String(row.visibility).toLowerCase())) ||
          (row.audience && !['public','everyone','all'].includes(String(row.audience).toLowerCase())) ||
          ['cancelled','canceled','draft','private','deleted'].includes(String(row.status).toLowerCase())) continue;
      const raw = String(row.eventType || '').toLowerCase();
      const type: CalendarType = row.isTournament ? 'tournament' : row.isLeagueGame ? 'game' : CALENDAR_TYPES.includes(raw as CalendarType) ? raw as CalendarType : 'other';
      if (!types.includes(type)) continue;
      const value = typeof row.date === 'string' ? row.date : row.date?.toDate?.()?.toISOString();
      const date = value?.slice(0, 10);
      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < from || date >= until) continue;
      entries.push({type, date, title: String(row.title || type).slice(0, 160), time: String(row.startTime || '').slice(0, 32)});
    }
  }
  function minutes(time: string) {
    const match = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(time.trim());
    if (!match) return 1440;
    const hour = Number(match[1]);
    return 60 * (match[3] ? hour % 12 + (match[3].toLowerCase() === 'pm' ? 12 : 0) : hour) + Number(match[2] || 0);
  }
  entries.sort((a,b) => a.date.localeCompare(b.date) || minutes(a.time) - minutes(b.time) || a.title.localeCompare(b.title));
  return {entries, joinUrl};
}
