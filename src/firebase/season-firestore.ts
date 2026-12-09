import { collection as rawCollection, doc as rawDoc } from 'firebase/firestore';
import { clientSeasonScope } from '@/lib/client-season-scope';
import { seasonCollectionName, teamSeasonPath } from '@/lib/season-path';
export * from 'firebase/firestore';

function seasonReference(factory: (...args: any[]) => any, base: any, ...parts: string[]) {
  const scope = clientSeasonScope();
  // No path selects Firebase's auto-ID overload on an already scoped collection.
  if (!scope || scope.seasonId === 'original' || !parts.length) return factory(base, ...parts);
  const supplied = parts.join('/').split('/');
  const parent: string[] = base?.path ? base.path.split('/') : [];
  const path = [...parent, ...supplied];
  if (path[0] === 'teams' && path[1] === scope.teamId && path.length > 2) {
    return factory(base.firestore || base, ...teamSeasonPath(scope.teamId, scope.seasonId, ...path.slice(2)));
  }
  // A relative read beneath an already rewritten document must also rewrite its
  // subcollection IDs, so a signature or message never joins a legacy query.
  if (parent[0] === 'seasonWorkspaces' && parent[2] === 'seasons' && parent.length >= 4) {
    const relative = supplied.map((value, index) =>
      (parent.length + index) % 2 === 0 ? seasonCollectionName(value) : value
    );
    return factory(base, ...relative);
  }
  return factory(base, ...parts);
}

export const collection = ((...args: Parameters<typeof rawCollection>) =>
  seasonReference(rawCollection, ...args)) as typeof rawCollection;
export const doc = ((...args: Parameters<typeof rawDoc>) =>
  seasonReference(rawDoc, ...args)) as typeof rawDoc;
