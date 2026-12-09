import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('team membership projections prefer the squad name over the member identity name', async () => {
  const source = await readFile(new URL('../src/components/providers/team-provider.tsx', import.meta.url), 'utf8');
  const projection = source.match(/const membershipTeams = useMemo[\s\S]*?\n  \}\), \[teamsData, generateTeamCode\]\);/)?.[0] || '';
  assert.match(projection, /name: m\.teamName \|\| m\.name \|\| 'Squad'/);
  assert.doesNotMatch(projection, /name: m\.name \|\| m\.teamName/);
});

test('team selection and the subsquad list exclude confirmed deletions', async () => {
  const source = await readFile(new URL('../src/components/providers/team-provider.tsx', import.meta.url), 'utf8');
  const filter = source.match(/\(\) => (membershipTeams\.filter\([^\n]+\)),/)[1];
  const visible = new Function('membershipTeams', 'teamSummaries', 'return ' + filter);
  const memberships = [{ id: 'deleted' }, { id: 'current' }, { id: 'loading' }];
  assert.deepEqual(visible(memberships, { deleted: null, current: {} }), memberships.slice(1));
  assert.match(source, /!snapshot\.metadata\.fromCache && !snapshot\.metadata\.hasPendingWrites/);
  assert.match(source, /else summaries\[team\.id\] = null/);
  assert.match(source, /const found = teamsRaw\.find/);
  assert.match(source, /const teams = useMemo\(\(\) => teamsRaw\.map/);
});
