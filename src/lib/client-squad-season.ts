import type { User } from 'firebase/auth';
import { clientSeasonScope } from './client-season-scope';
import type { SeasonCatalog } from './season-contract';

export async function squadScheduleSeason(teamId: string, user: User | null, signal?: AbortSignal) {
  if (!user) return null;
  if (user.isAnonymous) return 'original';
  const scope = clientSeasonScope();
  if (scope?.teamId === teamId) return scope.seasonId;
  const token = await user.getIdToken();
  const response = await fetch('/api/teams/seasons', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + token},
    body: JSON.stringify({action: 'catalog', teamId}),
    signal,
  });
  if (response.status === 403) return null;
  if (!response.ok) throw new Error('Squad schedule unavailable.');
  const catalog: SeasonCatalog = await response.json();
  return catalog.seasons.some(season => season.id === catalog.currentSeasonId) ? catalog.currentSeasonId : null;
}
