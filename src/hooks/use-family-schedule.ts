'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, type DocumentData } from '@/firebase/season-firestore';
import { useFirestore, useUser } from '@/firebase';
import { useScopedSnapshotState } from '@/firebase/firestore/use-scoped-snapshot-state';
import { useTeam, type TeamEvent } from '@/components/providers/team-provider';
import { readParentDemoFamily, releaseParentDemoFamily } from '@/lib/parent-demo-family';
import {squadScheduleSeason} from '@/lib/client-squad-season';
import {teamSeasonPath} from '@/lib/season-path';
import { normalizeTeamEvent } from '@/lib/team-event-normalization';

type FamilyGame = TeamEvent & { team1?: string; team2?: string; time?: string; matchTeamIds?: string[] };
const emptySchedule: FamilyGame[] = [];

export function useFamilySchedule(enabled = true) {
  const db = useFirestore();
  const { user } = useUser();
  const { myChildren, isParent: parentContext, homeDataStatus, activeTeam, teams, selectedSeasonId } = useTeam();
  const isParent = parentContext || myChildren.length > 0;
  const [initial] = useState(() => readParentDemoFamily(user?.uid));
  const seed = isParent && initial?.uid === user?.uid ? initial : null;
  useEffect(() => {
    // Resolving the selected squad remounts Shell and this hook. The first mount
    // must leave the committed schedule available to the settled shell.
    if (enabled && initial) releaseParentDemoFamily(initial, activeTeam?.id);
  }, [enabled, initial, activeTeam?.id]);
  // The parent's linked children define the schedule, independently of when
  // the squad switcher resolves or which squad is currently selected.
  const teamKey = JSON.stringify(enabled && isParent && user
    ? [...new Set([...myChildren.flatMap(child => child.joinedTeamIds || []), ...teams.filter(team => team.enrollmentRole === 'parent' || (parentContext && team.id === activeTeam?.id)).map(team => team.id)])].filter(Boolean).sort()
    : []);
  const teamIds = useMemo<string[]>(() => JSON.parse(teamKey), [teamKey]);
  const { data, setData } = useScopedSnapshotState<{ events: TeamEvent[]; games: FamilyGame[]; ready: boolean }>(teamIds);

  useEffect(() => {
    if (!db || !teamIds.length) return;
    const events = new Map<string, TeamEvent[]>();
    const games = new Map<string, TeamEvent[]>();
    const failed = new Set<string>();
    const initialTeams = seed?.teamIds || [];
    const seeded = seed && teamIds.every(id => initialTeams.includes(id));
    if (seeded) {
      for (const id of teamIds) {
        events.set(id, seed.events.filter(event => event.teamId === id));
        games.set(id, seed.games.filter(game => game.teamId === id));
      }
    }
    const publish = () => setData({ events: [...events.values()].flat(), games: [...games.values()].flat(), ready: !failed.size && events.size + games.size === teamIds.length * 2 });
    publish();
    let active = true;
    const stops: Array<() => void> = [];
    const controller = new AbortController();
    const fallbackTeams = new Set<string>();
    const pending = new Set<string>();
    const refreshFamily = async (teamId: string) => {
      if (!user || user.isAnonymous || pending.has(teamId)) return;
      fallbackTeams.add(teamId);
      pending.add(teamId);
      try {
        const response = await fetch('/api/family/schedule?teamId=' + encodeURIComponent(teamId), {
          headers: {Authorization: 'Bearer ' + await user.getIdToken()}, signal: controller.signal, cache: 'no-store',
        });
        if (!response.ok && response.status !== 403) throw new Error('Schedule unavailable');
        const rows = response.ok ? await response.json() : {events: [], games: []};
        if (!active) return;
        events.set(teamId, rows.events);
        games.set(teamId, rows.games);
        for (const key of [teamId, teamId + 'events', teamId + 'games']) failed.delete(key);
      } catch {
        if (!active) return;
        failed.add(teamId);
        events.delete(teamId);
        games.delete(teamId);
      } finally {
        pending.delete(teamId);
        if (active) publish();
      }
    };
    const refreshVisible = () => {
      if (!document.hidden) for (const id of fallbackTeams) void refreshFamily(id);
    };
    const interval = window.setInterval(refreshVisible, 30000);
    document.addEventListener('visibilitychange', refreshVisible);
    window.addEventListener('focus', refreshVisible);
    const listen = (teamId: string, seasonId: string, kind:'events'|'games') => {
      const target = kind === 'events' ? events : games;
      const key = teamId + kind;
      let confirmed = false;
      const apply = (docs: readonly { id: string; data(): DocumentData }[]) => {
        if (!active || fallbackTeams.has(teamId)) return;
        const rows = docs.flatMap(doc => {
          const event = normalizeTeamEvent({ ...doc.data(), id: doc.id } as TeamEvent, teamId);
          return event ? [event] : [];
        });
        target.set(teamId, rows);
        failed.delete(key);
        publish();
      };
      // The streaming transport can wait a full polling interval in WebKit.
      // Fetch the collection directly if a new anonymous demo is still waiting.
      const directRead = user?.isAnonymous && process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== 'true';
      const timer = directRead ? window.setTimeout(async () => {
        if (confirmed || !active) return;
        try {
          const lite = await import('firebase/firestore/lite');
          if (confirmed || !active) return;
          const snapshot = await lite.getDocs(lite.collection(lite.getFirestore(db!.app), 'teams', teamId, kind));
          if (!confirmed) apply(snapshot.docs);
        } catch {
          // The authorized live listener remains responsible for error state and recovery.
        }
      }, 900) : undefined;
      const [first,...rest] = teamSeasonPath(teamId,seasonId,kind);
      const stop = onSnapshot(collection(db!, first, ...rest), { includeMetadataChanges: !!seeded || !!user?.isAnonymous }, snapshot => {
        if (!snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
          confirmed = true;
          window.clearTimeout(timer);
        } else if (seeded || confirmed) {
          return;
        }
        apply(snapshot.docs);
      }, error => {
        confirmed = true;
        window.clearTimeout(timer);
        if (!active) return;
        if (error.code === 'permission-denied' && user && !user.isAnonymous) { void refreshFamily(teamId); return; }
        target.delete(teamId);
        failed.add(key);
        publish();
      });
      return () => { window.clearTimeout(timer); stop(); };
    };
    for (const teamId of teamIds) {
      void squadScheduleSeason(teamId,user,controller.signal).then(id=>{
        if (!active) return;
        if (!id && user && !user.isAnonymous) { void refreshFamily(teamId); return; }
        if (!id) { events.set(teamId,[]); games.set(teamId,[]); publish(); return; }
        stops.push(listen(teamId,id,'events'),listen(teamId,id,'games'));
      }).catch(()=>{ if (active && user && !user.isAnonymous) void refreshFamily(teamId); else if (active) {failed.add(teamId);publish();} });
    }
    return () => { active = false; window.clearInterval(interval); document.removeEventListener('visibilitychange', refreshVisible); window.removeEventListener('focus', refreshVisible); stops.forEach(stop => stop()); controller.abort(); };
  }, [db, teamIds, setData, seed, user, activeTeam?.id, selectedSeasonId]);
  return {
    teamIds,
    householdEvents: data?.events || emptySchedule,
    householdGames: data?.games || emptySchedule,
    ready: homeDataStatus.childrenReady && (teamIds.length ? !!data?.ready : !seed),
  };
}
