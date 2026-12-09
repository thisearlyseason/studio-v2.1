'use client';

import { useMemo } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import { and, collection, or, orderBy, query, where, type Firestore } from '@/firebase/season-firestore';
import { useCollection, useMemoFirebase } from '@/firebase';
import type { TeamEvent } from '@/components/providers/team-provider';
import { normalizeTeamEvent } from '@/lib/team-event-normalization';

// Historical records include both ISO dates and Firestore timestamps.
export function dateWindow(field: string, from: string, until?: string) {
  const lower = parseISO(from);
  const end = until ? addDays(parseISO(until), 1) : parseISO('9999-12-31');
  // ISO instant strings can cross a local-day boundary in either direction. Views apply the exact local interval.
  return or(
    and(where(field, '>=', format(addDays(lower, -1), 'yyyy-MM-dd')), where(field, '<', until ? format(addDays(end, 1), 'yyyy-MM-dd') : '9999-12-31')),
    and(where(field, '>=', lower), where(field, '<', end)),
  );
}

export function useScheduleWindow(db: Firestore | null, teamId?: string, from?: string, until?: string, includeLeagueDirectory = false, unordered = false, readAttempt = 0, seasonId?:string) {
  const events = useMemoFirebase(() => db && teamId ? collection(db, 'teams', teamId, 'events') : null, [db, teamId, readAttempt, seasonId]);
  const dates = useMemoFirebase(() => events ? from ? query(events, dateWindow('date', from, until)) : unordered ? events : query(events, orderBy('date')) : null, [events, from, until, unordered]);
  // A long-running activity can start before AND end after the displayed period.
  const endings = useMemoFirebase(() => events && from ? query(events, dateWindow('endDate', from)) : null, [events, from]);
  // Match dates live inside tournament documents and can move independently of the parent.
  const competitions = useMemoFirebase(() => events && from ? includeLeagueDirectory
    ? query(events, or(where('isTournament', '==', true), where('isLeagueGame', '==', true), where('eventType', '==', 'game')))
    : query(events, where('isTournament', '==', true)) : null, [events, from, includeLeagueDirectory]);
  const starts = useCollection<TeamEvent>(dates);
  const ends = useCollection<TeamEvent>(endings);
  const tournaments = useCollection<TeamEvent>(competitions);
  const data = useMemo(() => {
    const byId = new Map<string, TeamEvent>();
    for (const rows of [starts.data, ends.data, tournaments.data]) {
      for (const row of rows || []) {
        const event = normalizeTeamEvent(row, teamId);
        if (event) byId.set(row.id, event);
      }
    }
    return Array.from(byId.values());
  }, [starts.data, ends.data, tournaments.data, teamId]);
  return { data, isLoading: starts.isLoading || ends.isLoading || tournaments.isLoading, error: starts.error || ends.error || tournaments.error };
}
