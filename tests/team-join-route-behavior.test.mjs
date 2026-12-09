import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { build } from 'esbuild';

async function loadRoute() {
  const stubs = {
    'next/server': `
      export class NextResponse extends Response {
        static json(body, init={}) { return new NextResponse(JSON.stringify(body), { ...init, headers: { 'content-type': 'application/json', ...(init.headers || {}) } }); }
      }
      export class NextRequest extends Request { constructor(url, init) { super(url, init); this.nextUrl = new URL(url); } }
    `,
    '@/lib/firebase-admin': `export const adminDb = globalThis.__TASK4_JOIN_DB;`,
    '@/lib/api-auth': `
      export async function verifyFirebaseToken() { return globalThis.__TASK4_JOIN_AUTH; }
      export function assertNonAnonymous() { return null; }
    `,
    '@/lib/server-request-guards': `
      export class RequestBodyError extends Error { constructor(message, status=400) { super(message); this.status=status; } }
      export async function enforceUserRateLimit() { return null; }
      export async function readJsonBodyWithLimit(request) { return request.json(); }
    `,
    '@/lib/staff-position': `export function hasStaffRole(data) { return ['Admin','Coach','Head Coach'].includes(data?.position); }`,
    '@/lib/server-team-access': `export async function findActiveTeamMember() { return null; }`,
    '@/lib/public-portal-data': `export function permitsLegacyOrPaidPortals() { return globalThis.__TASK4_JOIN_PUBLIC_PORTAL_ENTITLED ?? true; }`,
    'firebase-admin/firestore': `
      export const FieldValue = { arrayUnion: (...values) => ({ __arrayUnion: values }), delete: () => ({ __delete: true }), serverTimestamp: () => 'server-time' };
      export const Timestamp = { fromMillis: value => ({ toMillis: () => value, toDate: () => new Date(value) }) };
    `,
  };
  const result = await build({
    entryPoints: [fileURLToPath(new URL('../src/app/api/teams/join/route.ts', import.meta.url))],
    bundle: true, format: 'esm', platform: 'node', target: 'node20', write: false, logLevel: 'silent',
    plugins: [{ name: 'stubs', setup(esbuild) {
      esbuild.onResolve({ filter: /.*/ }, args => Object.hasOwn(stubs, args.path) ? { path: args.path, namespace: 'stub' } : null);
      esbuild.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: stubs[args.path], loader: 'js' }));
    } }],
  });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}#${Date.now()}-${Math.random()}`);
}

function memoryDb(initial) {
  const records = new Map(Object.entries(initial).map(([path, value]) => [path, structuredClone(value)]));
  const snapshot = ref => ({
    id: ref.id, ref, exists: records.has(ref.path),
    data: () => structuredClone(records.get(ref.path)),
  });
  const applyMerge = (prior, value) => Object.fromEntries(Object.entries({ ...(prior || {}), ...value })
    .filter(([, item]) => !item?.__delete)
    .map(([key, item]) => [
      key,
      item?.__arrayUnion ? [...new Set([...(prior?.[key] || []), ...item.__arrayUnion])] : item,
    ]));
  class DocRef {
    constructor(path) { this.path = path; this.id = path.split('/').at(-1); }
    collection(name) { return new CollectionRef(`${this.path}/${name}`); }
    async get() { return snapshot(this); }
    async set(value, options) { records.set(this.path, options?.merge ? applyMerge(records.get(this.path), value) : structuredClone(value)); }
  }
  class Query {
    constructor(path, filters=[]) { this.path=path; this.filters=filters; }
    where(field, _operator, value) { return new Query(this.path, [...this.filters, [field, value]]); }
    limit() { return this; }
    async get() {
      const depth = this.path.split('/').length + 1;
      const docs = [...records.entries()].filter(([path, value]) => path.startsWith(`${this.path}/`) && path.split('/').length === depth && this.filters.every(([field, expected]) => value[field] === expected)).map(([path]) => snapshot(new DocRef(path)));
      return { docs, empty: docs.length === 0, size: docs.length };
    }
  }
  class CollectionRef extends Query { doc(id='generated') { return new DocRef(`${this.path}/${id}`); } }
  const db = {
    collection(name) { return new CollectionRef(name); },
    async runTransaction(work) {
      const writes = [];
      const transaction = {
        get(ref) { return ref.get(); },
        create(ref, value) { if (records.has(ref.path)) throw new Error('ALREADY_EXISTS'); writes.push(['set', ref, value, false]); },
        set(ref, value, options) { writes.push(['set', ref, value, options?.merge]); },
        update(ref,value) { writes.push(['set',ref,value,true]); },
        delete(ref) { writes.push(['delete', ref]); },
      };
      const result = await work(transaction);
      for (const [kind, ref, value, merge] of writes) {
        if (kind === 'delete') records.delete(ref.path);
        else records.set(ref.path, merge ? applyMerge(records.get(ref.path), value) : structuredClone(value));
      }
      return result;
    },
  };
  return { db, records };
}

function request(path, body) {
  return new Request(`http://127.0.0.1${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
}

test('inactive code-only preview and consumption both fail closed without membership writes', async () => {
  const { db, records } = memoryDb({
    'teams/inactive-team': { id: 'inactive-team', name: 'Inactive', code: 'INACTIVE1', isActive: false },
    'users/adult-1': { id: 'adult-1', role: 'adult_player', fullName: 'Adult One' },
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = { uid: 'adult-1', email: 'adult@example.test', role: 'adult_player' };
  const route = await loadRoute();
  const preview = await route.GET({ nextUrl: new URL('http://127.0.0.1/api/teams/join?code=INACTIVE1'), headers: new Headers() });
  const consume = await route.POST(request('/api/teams/join', { code: 'INACTIVE1' }));
  assert.equal(preview.status, 404);
  assert.equal(consume.status, 409);
  assert.equal([...records.keys()].some(path => path.includes('/members/') || path.includes('/teamMemberships/')), false);
});

test('authenticated squad-code enrollment does not require a premium public-portal plan', async () => {
  const { db, records } = memoryDb({
    'teams/demo_club_team_1': { id: 'demo_club_team_1', name: 'City Central United', teamCode: 'DEMO_C', planId: 'club_custom' },
    'users/adult-1': { id: 'adult-1', role: 'adult_player', fullName: 'Adult One' },
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = { uid: 'adult-1', email: 'adult@example.test', role: 'adult_player' };
  globalThis.__TASK4_JOIN_PUBLIC_PORTAL_ENTITLED = false;
  const route = await loadRoute();
  const preview = await route.GET({ nextUrl: new URL('http://127.0.0.1/api/teams/join?code=DEMO_C'), headers: new Headers() });
  const consume = await route.POST(request('/api/teams/join', { code: 'DEMO_C', enrollmentIntent: 'player' }));
  const publicRapidJoin = await route.GET({
    nextUrl: new URL('http://127.0.0.1/api/teams/join?teamId=demo_club_team_1&code=DEMO_C'),
    headers: new Headers(),
  });
  delete globalThis.__TASK4_JOIN_PUBLIC_PORTAL_ENTITLED;
  assert.equal(preview.status, 200);
  assert.equal(consume.status, 200);
  assert.equal(records.get('users/adult-1/teamMemberships/demo_club_team_1').teamId, 'demo_club_team_1');
  assert.equal(publicRapidJoin.status, 404);
});

test('guardian child enrollment preserves the accountless child identity', async () => {
  const { db, records } = memoryDb({
    'teams/team-a': { id: 'team-a', name: 'Team A', code: 'TEAMCODE1', isActive: true },
    'users/parent-1': { id: 'parent-1', role: 'parent', fullName: 'Parent One' },
    'players/p_child': { id: 'p_child', firstName: 'Child', lastName: 'One', parentId: 'parent-1', userId: null, hasLogin: false, joinedTeamIds: [] },
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = { uid: 'parent-1', email: 'parent@example.test', role: 'parent' };
  const route = await loadRoute();
  const response = await route.POST(request('/api/teams/join', { code: 'TEAMCODE1', playerId: 'p_child', enrollmentIntent: 'player' }));
  assert.equal(response.status, 200);
  assert.equal(records.get('players/p_child').userId, null);
  assert.equal(records.get('players/p_child').hasLogin, false);
  assert.equal(records.get('teams/team-a/members/p_child').userId, null);
  assert.equal(records.get('teams/team-a/members/p_child').parentId, 'parent-1');
  assert.equal(records.get('users/parent-1/teamMemberships/team-a').teamId, 'team-a');
});

test('guardian enrollment accepts server-issued child ids without weakening ownership checks', async () => {
  const { db, records } = memoryDb({
    'teams/team-a': { id: 'team-a', name: 'Team A', code: 'TEAMCODE1', isActive: true },
    'users/parent-1': { id: 'parent-1', role: 'parent', fullName: 'Parent One' },
    'players/child_runtime1': { id: 'child_runtime1', firstName: 'Run', lastName: 'Child', parentId: 'parent-1', userId: null, joinedTeamIds: [] },
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = { uid: 'parent-1', email: 'parent@example.test', role: 'parent' };
  const route = await loadRoute();
  const response = await route.POST(request('/api/teams/join', { code: 'TEAMCODE1', playerId: 'child_runtime1', enrollmentIntent: 'player' }));
  assert.equal(response.status, 200);
  assert.equal(records.get('players/child_runtime1').parentId, 'parent-1');
  assert.equal(records.get('teams/team-a/members/child_runtime1').userId, null);
});

test('adult self enrollment resolves the persisted player identity from the authenticated account', async () => {
  const { db, records } = memoryDb({
    'teams/team-a': { id: 'team-a', name: 'Team A', code: 'TEAMCODE1', isActive: true },
    'users/adult-1': { id: 'adult-1', role: 'adult_player', fullName: 'Adult One' },
    'players/p_existing-adult': {
      id: 'p_existing-adult', firstName: 'Adult', lastName: 'One', userId: 'adult-1',
      parentId: null, hasLogin: true, joinedTeamIds: ['team-old'],
    },
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = { uid: 'adult-1', email: 'adult@example.test', role: 'adult_player' };
  const route = await loadRoute();
  const response = await route.POST(request('/api/teams/join', { code: 'TEAMCODE1', enrollmentIntent: 'player' }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.playerId, 'p_existing-adult');
  assert.deepEqual(records.get('players/p_existing-adult').joinedTeamIds, ['team-old', 'team-a']);
  assert.equal(records.has('players/p_adult-1'), false);
  assert.equal(records.get('teams/team-a/members/adult-1').playerId, 'p_existing-adult');
});

test('verified adult signup consumes its pending squad code and clears it atomically', async () => {
  const { db, records } = memoryDb({
    'teams/team-a': { id: 'team-a', name: 'Team A', code: 'TEAMCODE1', isActive: true },
    'users/adult-1': {
      id: 'adult-1', role: 'adult_player', fullName: 'Adult One', pendingTeamJoinCode: 'TEAMCODE1',
    },
    'players/p_adult-1': {
      id: 'p_adult-1', firstName: 'Adult', lastName: 'One', userId: 'adult-1', joinedTeamIds: [],
    },
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = { uid: 'adult-1', email: 'adult@example.test', emailVerified: true, role: 'adult_player' };
  const route = await loadRoute();
  const response = await route.POST(request('/api/teams/join', {
    usePendingSignupCode: true,
    enrollmentIntent: 'player',
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.pendingEnrollment, true);
  assert.equal(body.teamId, 'team-a');
  assert.equal(records.get('users/adult-1').pendingTeamJoinCode, undefined);
  assert.equal(records.get('users/adult-1/teamMemberships/team-a').teamId, 'team-a');
  assert.equal(records.get('teams/team-a/members/adult-1').playerId, 'p_adult-1');
});

test('pending signup enrollment is a no-op for non-athlete accounts', async () => {
  const { db, records } = memoryDb({
    'teams/team-a': { id: 'team-a', name: 'Team A', code: 'TEAMCODE1', isActive: true },
    'users/parent-1': { id: 'parent-1', role: 'parent', fullName: 'Parent One', pendingTeamJoinCode: 'TEAMCODE1' },
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = { uid: 'parent-1', email: 'parent@example.test', emailVerified: true, role: 'parent' };
  const route = await loadRoute();
  const response = await route.POST(request('/api/teams/join', {
    usePendingSignupCode: true,
    enrollmentIntent: 'player',
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.pendingEnrollment, false);
  assert.equal(records.has('users/parent-1/teamMemberships/team-a'), false);
  assert.equal(records.has('teams/team-a/members/parent-1'), false);
});

test('adult self enrollment accepts the canonical player id submitted by the join page', async () => {
  const { db, records } = memoryDb({
    'teams/team-a': { id: 'team-a', name: 'Team A', code: 'TEAMCODE1', isActive: true },
    'users/adult-1': { id: 'adult-1', role: 'coach', fullName: 'Guest Coach', isBetaTester: true, isDemo: true },
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = { uid: 'adult-1', email: 'adult@example.test', name: 'Tyler A', role: 'coach' };
  const route = await loadRoute();
  const response = await route.POST(request('/api/teams/join', {
    code: 'TEAMCODE1',
    playerId: 'p_adult-1',
    enrollmentIntent: 'player',
  }));
  assert.equal(response.status, 200);
  assert.equal(records.get('players/p_adult-1').userId, 'adult-1');
  assert.equal(records.get('players/p_adult-1').firstName, 'Tyler');
  assert.equal(records.get('players/p_adult-1').lastName, 'A');
  assert.equal(records.get('teams/team-a/members/adult-1').playerId, 'p_adult-1');
  assert.equal(records.get('teams/team-a/members/adult-1').name, 'Tyler A');
  assert.equal(records.get('teams/team-a/members/adult-1').enrollmentRole, 'player');
  assert.equal(records.get('teams/team-a/members/adult-1').position, 'Player');
});

test('a parent invitation grants ordinary parent membership without enrolling an athlete', async () => {
  const { db, records } = memoryDb({
    'teams/team-a': { name: 'Team A', code: 'TEAMCODE1', isActive: true },
    'users/adult': { role: 'adult_player', fullName: 'Alex Smith' },
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = { uid: 'adult' };
  const route = await loadRoute();
  const response = await route.POST(request('/api/teams/join', {
    code: 'TEAMCODE1', enrollmentIntent: 'parent',
  }));
  assert.equal(response.status, 200);
  const member = records.get('teams/team-a/members/adult');
  assert.equal(member.role, 'Member');
  assert.equal(member.position, 'Parent');
  assert.equal(member.playerId, null);
  assert.equal(records.has('players/p_adult'), false);
  assert.equal(records.get('users/adult/teamMemberships/team-a').enrollmentRole, 'parent');
  assert.equal(records.get('users/adult').role, 'adult_player');
});

test('parent enrollment cannot claim a child or replace existing staff membership', async () => {
  const { db, records } = memoryDb({
    'teams/team-a': { name: 'Team A', code: 'TEAMCODE1', isActive: true },
    'users/adult': { role: 'coach' },
    'teams/team-a/members/adult': { userId: 'adult', position: 'Coach' },
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = { uid: 'adult' };
  const route = await loadRoute();
  const join = playerId => route.POST(request('/api/teams/join', {
    code: 'TEAMCODE1', enrollmentIntent: 'parent', playerId,
  }));
  assert.equal((await join('child1')).status, 400);
  assert.equal((await join('p_adult')).status, 409);
  assert.equal(records.get('teams/team-a/members/adult').position, 'Coach');
  assert.equal(records.has('users/adult/teamMemberships/team-a'), false);
});

test('personal invitation requires verified recipient, honors approval and stops reminders on acceptance', async () => {
  const invitationId = 'a'.repeat(48);
  const recordPath = 'team_invitations/'+invitationId;
  const {db,records} = memoryDb({
    [recordPath]: {teamId:'team-a', email:'family@example.test',role:'parent',requiresApproval:true,state:'outstanding',expiresAt:Date.now()+60000},
    'teams/team-a':{name:'Test squad'},
    'users/parent':{role:'parent'},
  });
  globalThis.__TASK4_JOIN_DB=db;
  globalThis.__TASK4_JOIN_AUTH={uid:'parent',email:'other@example.test',emailVerified:true};
  const route=await loadRoute();
  const accept=()=>route.POST(request('/api/teams/join',{invitationId,enrollmentIntent:'parent'}));
  assert.equal((await accept()).status,403);
  globalThis.__TASK4_JOIN_AUTH.email='family@example.test';
  assert.equal((await accept()).status,202);
  assert.equal(records.has('teams/team-a/members/parent'),false);
  records.get(recordPath).approved=true;
  assert.equal((await accept()).status,200);
  assert.equal(records.get(recordPath).state,'joined');
  assert.equal(records.get(recordPath).remindAt,null);
  assert.equal((await accept()).status,200);
  records.get(recordPath).state='revoked';
  assert.equal((await accept()).status,410);
  records.get(recordPath).state='outstanding';
  records.get(recordPath).expiresAt=0;
  assert.equal((await accept()).status,410);
});

test('a guardian can link two invited roster profiles only when ownership and team scope still match', async () => {
  const seed = {'teams/team-a':{name:'Test squad'},'users/parent':{role:'parent'}};
  for (const [i,letter] of ['a','b','c'].entries()) {
    seed['team_invitations/'+letter.repeat(48)] = {teamId:'team-a',guardianMember:'member-'+i,email:'family@example.test',role:'parent',state:'outstanding',expiresAt:Date.now()+60000};
    seed['teams/team-a/members/member-'+i] = {playerId:'child-'+i,parentEmail:'family@example.test'};
    seed['players/child-'+i] = {parentId:i===2?'another-parent':null,joinedTeamIds:['team-a']};
  }
  const {db,records}=memoryDb(seed);
  globalThis.__TASK4_JOIN_DB=db;
  globalThis.__TASK4_JOIN_AUTH={uid:'parent',email:'family@example.test',emailVerified:true};
  const route=await loadRoute();
  for (const [i,letter] of ['a','b','c'].entries()) {
    const response=await route.POST(request('/api/teams/join',{invitationId:letter.repeat(48),enrollmentIntent:'parent'}));
    assert.equal(response.status,i===2?409:200);
    assert.equal(records.get('players/child-'+i).parentId,i===2?'another-parent':'parent');
  }
});

test('an invited adult activates the selected roster profile without creating a second player', async () => {
  const invitationId = 'd'.repeat(48);
  const { db, records } = memoryDb({
    ['team_invitations/'+invitationId]: {teamId:'team-a',playerMember:'roster-a',targetPlayerId:'existing',email:'athlete@example.test',role:'player',state:'outstanding',expiresAt:Date.now()+60000},
    'teams/team-a':{name:'Test squad'},
    'teams/team-a/members/roster-a':{playerId:'existing',email:'athlete@example.test'},
    'players/existing': {firstName:'Test',lastName:'Athlete',joinedTeamIds:['team-a']},
    'users/athlete':{role:'adult_player'},
  });
  globalThis.__TASK4_JOIN_DB=db;
  globalThis.__TASK4_JOIN_AUTH={uid:'athlete',email:'athlete@example.test',emailVerified:true};
  const route=await loadRoute();
  assert.equal((await route.POST(request('/api/teams/join',{invitationId,enrollmentIntent:'player'}))).status,200);
  assert.equal(records.get('teams/team-a/members/roster-a').userId,'athlete');
  assert.equal(records.get('players/existing').userId,'athlete');
  assert.equal(records.has('players/p_athlete'),false);
});

test('current-season enrollment writes its scoped roster and ignores former staff membership', async () => {
  const {db,records} = memoryDb({
    'teams/falcons': {name:'Falcons',teamCode:'FALC123'},
    'users/player': {role:'adult_player',name:'Player'},
    'teams/falcons/members/player': {userId:'player',position:'Coach'},
    'seasonWorkspaces/falcons': {currentSeasonId:'new'},
    'seasonWorkspaces/falcons/seasons/new': {status:'current'},
  });
  globalThis.__TASK4_JOIN_DB = db;
  globalThis.__TASK4_JOIN_AUTH = {uid:'player',email:'player@example.test',role:'adult_player'};
  const route = await loadRoute();
  const result = await route.POST(request('/api/teams/join',{code:'FALC123',enrollmentIntent:'player'}));
  assert.equal(result.status,200);
  assert.equal(records.get('teams/falcons/members/player').position,'Coach');
  assert.equal(records.get('seasonWorkspaces/falcons/seasons/new/seasonMembers/player').enrollmentRole,'player');
  assert.equal(records.get('seasonWorkspaces/falcons/seasons/new/seasonAccess/player').memberId,'player');
});
