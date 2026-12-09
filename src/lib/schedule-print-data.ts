import { collection, getDocs, type Firestore } from '@/firebase/season-firestore';
import {getAuth} from 'firebase/auth';
import {squadScheduleSeason} from './client-squad-season';
import {teamSeasonPath} from './season-path';
import { format } from 'date-fns';
import { calendarEventDate } from './calendar-event-date';
import { expandTournamentMatches } from './team-home-events';
import { normalizeTeamEvent } from './team-event-normalization';
import type { TeamEvent } from '@/components/providers/team-provider';

type PrintAthlete = { name: string; color: string };
export type PrintSquad = { id: string; name: string; athletes: PrintAthlete[] };
export type ScheduleLine = {
  start: string; end: string; time: string; title: string; opponent: string;
  location: string; squad: string; athletes: PrintAthlete[]; game: boolean; kind: string;
};

export async function readPrintSchedule(db: Firestore, squads: PrintSquad[]): Promise<ScheduleLine[]> {
  const groups = await Promise.all(squads.map(async squad => {
    const seasonId = await squadScheduleSeason(squad.id, getAuth(db.app).currentUser);
    if (!seasonId) return [];
    const read = (kind: string) => {
      const [root,...segments] = teamSeasonPath(squad.id,seasonId,kind);
      return getDocs(collection(db,root,...segments));
    };
    const [activities, ledger] = await Promise.all([read('events'), read('games')]);
    const events = activities.docs.flatMap(doc => {
      const row = normalizeTeamEvent({ ...doc.data(), id: doc.id } as TeamEvent, squad.id);
      return row ? [row] : [];
    });
    const matches = expandTournamentMatches(events, squad);
    const scheduled = new Map([...events, ...matches].map(event => [event.id, event]));
    const sourceIds = new Set(events.map(event => event.sourceGameId).filter(Boolean));
    for (const doc of ledger.docs) {
      const game = doc.data();
      if (sourceIds.has(doc.id) || scheduled.has(game.eventId) || (game.teamId && game.teamId !== squad.id)) continue;
      scheduled.set('ledger:' + doc.id, { ...game, id: doc.id, teamId: squad.id, title: game.title || 'Game result', eventType: 'game' } as TeamEvent);
    }
    return [...scheduled.values()].flatMap(event => {
      const day = calendarEventDate(event.date);
      if (!day || event.isArchived || event.title?.includes('TBD VS TBD')) return [];
      const start = format(day, 'yyyy-MM-dd');
      const end = format(calendarEventDate(event.endDate) || day, 'yyyy-MM-dd');
      return [{ start, end: end < start ? start : end, time: event.startTime || '',
        title: event.title || 'Team event', opponent: event.opponent || '', location: event.location || '',
        squad: squad.name, athletes: squad.athletes, kind: event.eventType || 'other',
        game: event.eventType === 'game' || !!event.isTournamentMatch || !!event.isLeagueGame }];
    });
  }));
  return groups.flat();
}
