'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { SeasonCatalog, SeasonSummary } from '@/lib/season-contract';
import { publishSeasonScope } from '@/lib/client-season-scope';

export type TeamSeason = SeasonSummary;
type Selection = { key: string; catalog: SeasonCatalog; selected: string };
const demoCatalog: SeasonCatalog = {
  currentSeasonId: 'original',
  seasons: [{ id: 'original', name: 'Original season', status: 'current' }],
  canManage: false,
};

function availableSeason(catalog: SeasonCatalog, preferred: string | null) {
  return [preferred, catalog.currentSeasonId, catalog.seasons[0]?.id].find(
    id => id && catalog.seasons.some(season => season.id === id)
  );
}

export function useTeamSeasons(user: User | null, teamId?: string) {
  const key = user && teamId ? JSON.stringify([user.uid, teamId]) : '';
  const [state, setState] = useState<Selection | null>(null);
  const [failure, setFailure] = useState<{key: string; message: string} | null>(null);
  const generation = useRef(0);

  const refreshSeasons = useCallback(async (preferredId?: string) => {
    const request = ++generation.current;
    if (!user || !teamId) {
      publishSeasonScope(null);
      return;
    }
    setFailure(null);
    try {
      let catalog = demoCatalog;
      if (!user.isAnonymous) {
        const token = await user.getIdToken();
        const response = await fetch('/api/teams/seasons', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({action: 'catalog', teamId}),
          cache: 'no-store',
        });
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload.seasons)) {
          throw new Error(payload.error || 'Unable to load seasons.');
        }
        catalog = payload;
      }
      if (generation.current !== request) return;
      const saved = preferredId || sessionStorage.getItem('squad-season:' + key);
      const selected = availableSeason(catalog, saved);
      if (!selected) throw new Error('You do not have access to a season for this squad.');
      if (preferredId) sessionStorage.setItem('squad-season:' + key, selected);
      publishSeasonScope({teamId, seasonId: selected, currentSeasonId: catalog.currentSeasonId});
      setState({key, catalog, selected});
    } catch (error) {
      if (generation.current !== request) return;
      publishSeasonScope(null);
      setState(null);
      setFailure({key, message: error instanceof Error ? error.message : 'Unable to load seasons.'});
    }
  }, [user, teamId, key]);

  useEffect(() => {
    void refreshSeasons();
    return () => {
      ++generation.current;
      publishSeasonScope(null);
    };
  }, [refreshSeasons]);

  useEffect(() => {
    if (!teamId || !user || user.isAnonymous) return;
    const visible = () => { if (document.visibilityState === 'visible') void refreshSeasons(); };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, [teamId, user, refreshSeasons]);

  const value = state?.key === key ? state : null;
  const selectSeason = useCallback((id: string) => {
    if (!teamId || !value || !value.catalog.seasons.some(season => season.id === id)) return;
    sessionStorage.setItem('squad-season:' + key, id);
    publishSeasonScope({teamId, seasonId: id, currentSeasonId: value.catalog.currentSeasonId});
    setState({...value, selected: id});
  }, [key, teamId, value]);

  return useMemo(() => ({
    seasons: value?.catalog.seasons || [],
    currentSeasonId: value?.catalog.currentSeasonId || '',
    selectedSeasonId: value?.selected || '',
    seasonsError: failure?.key === key ? failure.message : null,
    seasonsLoading: !!key && !value && failure?.key !== key,
    canManageSeasons: !!value?.catalog.canManage,
    selectSeason,
    refreshSeasons,
  }), [value, failure, key, selectSeason, refreshSeasons]);
}
