type Scope = {teamId: string; seasonId: string; currentSeasonId: string};
let scope: Scope | null = null;
export function publishSeasonScope(next: Scope | null) { scope = next; }
export function clientSeasonScope() { return scope; }
export function seasonRequestHeaders(): Record<string,string> {
  return scope ? {'x-squad-season-team':scope.teamId, 'x-squad-season':scope.seasonId} : {};
}
