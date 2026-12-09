// Distinct collection IDs keep existing Firestore collection-group queries in their original season.
import {seasonCollectionName} from './season-contract';
export {seasonCollectionName};

export function teamSeasonPath(teamId: string, seasonId: string, ...segments: string[]) {
  if (!seasonId || seasonId === 'original') return ['teams', teamId, ...segments];
  return ['seasonWorkspaces', teamId, 'seasons', seasonId,
    ...segments.map((value, i) => i % 2 === 0 ? seasonCollectionName(value) : value)];
}
