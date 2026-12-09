import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { NextResponse } from 'next/server.js';

function load(file, imports) {
  const src = fs.readFileSync(file, 'utf8');
  const js = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const result = {};
  new Function('require', 'exports', js)((key) => {
    assert.ok(key in imports, key);
    return imports[key];
  }, result);
  return result;
}
const counters = load('src/lib/team-game-stats.ts', {});
test('keeper roles, frozen definitions, corrections and profile/export agreement', async () => {
  const data = new Map();
  const put = (p, v) => data.set(p, structuredClone(v));
  const team = 'teams/home';
  for (const [id, position] of [
    ['coach', 'Coach'],
    ['scorer', 'Parent'],
    ['keeper', 'Parent'],
    ['p1', 'Player'],
    ['other', 'Player'],
  ])
    put(team + '/members/' + id, {
      userId: id,
      position,
      name: id,
      jersey: '12',
    });
  for(const id of ['scorer','keeper']) put('users/'+id,{role:'parent'});
  for (const id of ['g1', 'g2', 'g3', 'g4'])
    put(team + '/events/' + id, {
      eventType: 'game',
      date: '2026-12-0' + id[1],
      opponent: id,
    });
  class Ref {
    constructor(path, filters = []) {
      this.path = path;
      this.filters = filters;
      this.id = path.split('/').at(-1);
    }
    collection(k) {
      return new Collection(this.path + '/' + k);
    }
    async get() {
      const v = data.get(this.path);
      return {
        id: this.id,
        exists: !!v,
        get: (k) => v?.[k],
        data: () => structuredClone(v),
      };
    }
  }
  class Collection extends Ref {
    doc(k) {
      return new Ref(this.path + '/' + k);
    }
    where(k, op, v) {
      return new Collection(this.path, [...this.filters, [k, v]]);
    }
    limit() {
      return this;
    }
    orderBy() {
      return this;
    }
    async get() {
      const docs = [];
      for (const [p, v] of data)
        if (
          p.startsWith(this.path + '/') &&
          !p.slice(this.path.length + 1).includes('/') &&
          this.filters.every(([k, val]) => v[k] === val)
        )
          docs.push(await new Ref(p).get());
      return { docs, empty: !docs.length };
    }
  }
  let queue = Promise.resolve();
  const db = {
    collection: (k) => new Collection(k),
    runTransaction: (fn) => {
      const next = queue.then(async () => {
        const writes = [];
        const tx = {
          get: (r) => r.get(),
          set: (r, v, o) =>
            writes.push(() =>
              put(r.path, o?.merge ? { ...data.get(r.path), ...v } : v),
            ),
          create: (r, v) =>
            writes.push(() => {
              assert.ok(!data.has(r.path));
              put(r.path, v);
            }),
          update: (r, v) =>
            writes.push(() => put(r.path, { ...data.get(r.path), ...v })),
        };
        const result = await fn(tx);
        writes.forEach((f) => f());
        return result;
      });
      queue = next.catch(() => {});
      return next;
    },
  };
  const { POST } = load('src/app/api/teams/game-stats/route.ts', {
    'next/server': { NextResponse },
    '@/lib/api-auth': { verifyFirebaseToken: (r) => ({ uid: r.actor }) },
    '@/lib/firebase-admin': { adminDb: db,getAdminAuth:()=>({getUser:async()=>({emailVerified:true})}) },
    '@/lib/team-membership-security': { isActiveTeamMembership: () => true },
    '@/lib/staff-position': { hasStaffRole: (d) => d.position === 'Coach' },
    '@/lib/team-roles': load('src/lib/team-roles.ts',{}),
    '@/lib/server-team-roles': load('src/lib/server-team-roles.ts',{'@/lib/firebase-admin':{adminDb:db},'@/lib/team-roles':load('src/lib/team-roles.ts',{})}),
    '@/lib/server-season-access': {
      SeasonClosed: class extends Error {},
      checkSeasonWrite: async () => {},
      seasonGameTrackingRef: teamId => db.collection('teamGameTracking').doc(teamId),
      getSeasonAuthority: (_, uid) => ({
        isStaff: uid === 'coach',
        seasonId:'original',
        collection: name => db.collection('teams').doc('home').collection(name),
        status:'current',stableTeamRef:db.collection('teams').doc('home'),
        member:{data:data.get(team+'/members/'+uid),ref:db.collection('teams').doc('home').collection('members').doc(uid)},
        teamData: { sport: 'basketball' },
      }),
    },
    '@/lib/bounded-json': {
      readJsonBodyWithLimit: (r) => r.body,
      RequestBodyError: class extends Error {},
    },
    '@/lib/team-game-stats': counters,
  });
  async function call(actor, action, body = {}, status = 200) {
    const res = await POST({
      actor,
      body: {
        teamId: 'home',
        gameId: 'g1',
        requestId: crypto.randomUUID(),
        action,
        ...body,
      },
    });
    const r = await res.json();
    assert.equal(res.status, status, JSON.stringify(r));
    return r;
  }
  put(team+'/events/duty-check',{eventType:'game',date:'2026-12-01',opponent:'Test'});
  const grantPath='teamRoleAssignments/home/seasons/original/grants/scorer';
  for(const role of ['equipment','payments','fundraising','volunteers','scorekeeper','revoked']){
    put(grantPath,{memberId:'scorer',roles:{[role]:true}});
    await call('scorer','score',{gameId:'duty-check',value:1},role==='scorekeeper'?200:403);
  }
  data.delete(grantPath);
  data.delete('teamGameTracking/home/sheets/duty-check');
  put(team+'/events/score-only',{eventType:'game',sport:'Hockey',date:'2026-11-01',opponent:'Visitors'});
  await call('coach','finish',{gameId:'score-only',finalScore:1,finalOpponentScore:0,expectedStarted:false,expectedSequence:0});
  assert.equal(data.get('teamGameTracking/home')?.defaultSport,undefined);
  await call('coach', 'start', { gameId: 'g3' });
  await call('coach', 'custom', {
    id: 'custom-d',
    name: 'Deflection',
    scope: 'player',
  });
  await call('coach', 'custom', {
    id: 'custom-p',
    name: 'Press break',
    scope: 'team',
  });
  await call('coach', 'custom', {
    id: 'custom-x',
    name: 'Screen',
    scope: 'player',
  });
  await call(
    'coach',
    'custom',
    { id: 'custom-y', name: 'Box out', scope: 'player' },
    400,
  );
  await call('coach', 'assign', {
    scorekeeper: 'scorer',
    statskeeper: 'keeper',
    periods: 2,
  });
  await call('keeper', 'start');
  await call('keeper', 'score', { value: 2 }, 403);
  await call('other', 'view', {}, 403);
  const basket = { requestId: 'official', value: 2 };
  await Promise.all([
    call('scorer', 'score', basket),
    call('keeper', 'stat', { stat: 'points', player: 'p1', value: 2 }),
  ]);
  await call('scorer', 'score', basket);
  await call('keeper', 'stat', {
    stat: 'custom-d',
    player: 'p1',
    value: 1,
    requestId: 'deflection',
  });
  await call('keeper', 'stat', { stat: 'custom-p', value: 1 });
  await call('keeper', 'stat', { stat: 'foul', player: 'p1', value: 1 });
  await call('scorer', 'period', { period: 2 });
  await call('keeper', 'stat', { stat: 'foul', value: 1 });
  await call('keeper', 'stat', { stat: 'turnover', value: 1 });
  await call('coach', 'custom', {
    id: 'custom-d',
    name: 'Pass deflected',
    scope: 'player',
  });
  await call('coach', 'custom', { id: 'custom-p', retire: true });
  const next = (await call('coach', 'start', { gameId: 'g2' })).sheet;
  assert.equal(
    next.counters.find((c) => c.id === 'custom-d').name,
    'Pass deflected',
  );
  const created = await call('scorer', 'newGuest', { name: 'Sam', jersey: '00' });
  const guest = created.guests[0];
  assert.equal(guest.jersey, '00');
  await call('keeper', 'stat', {stat:'assist',player:guest.id,value:1});
  const removed = await call('scorer','removeGuest',{player:guest.id});
  assert.equal(removed.sheet.rows[guest.id].assist,1);
  await call('keeper','stat',{stat:'assist',player:guest.id,value:1},400);
  const otherGame = await call('coach','view',{gameId:'g2'});
  assert.ok(otherGame.sheet.roster.some(p => p.id === 'p1'));
  assert.ok(!otherGame.sheet.roster.some(p => p.id === guest.id));
  const added = await call('coach','addGuest',{gameId:'g2',player:guest.id});
  assert.ok(added.sheet.roster.some(p => p.id === guest.id));
  await call('coach','deleteGuest',{gameId:'g2',player:guest.id});
  assert.deepEqual((await call('keeper','view')).guests,[]);
  await call('coach','profile',{player:guest.id},403);
  assert.ok(!next.counters.some((c) => c.id === 'custom-p'));
  const final = (await call('scorer', 'finish')).sheet;
  assert.equal(final.score, 2);
  assert.equal(final.rows.p1.points, 2);
  assert.deepEqual(final.fouls, { 'team-1': 1, 'team-2': 1 });
  assert.equal(final.totals.foul, 2);
  assert.equal(final.rows.p1.foul, 1);
  assert.equal(final.totals.turnover, 1);
  assert.equal(final.totals['custom-p'], 1);
  assert.equal(final.rows.p1['custom-p'], undefined);
  await call('keeper', 'undo', { target: 'deflection' }, 403);
  await call('coach', 'undo', { target: 'deflection' });
  const line = (await call('p1', 'profile', { player: 'p1' })).lines[0];
  assert.equal(line.counters.find((c) => c.name === 'Deflection').value, 0);
  assert.ok(!line.counters.some((c) => c.name === 'Press break'));
  const csv = (await call('scorer', 'export', { gameId: '' })).csv;
  assert.match(csv, /Deflection/);
  assert.match(csv, /"Team total"/);
  assert.doesNotMatch(csv, /"g2"/);
  const all = (await call('coach', 'export', { gameId: '' })).csv;
  assert.match(all, /Pass deflected/);
  const cells = (line) => line.slice(1, -1).split('","');
  const lines = all.split('\r\n').map(cells);
  const col = lines[0].indexOf('Pass deflected');
  assert.equal(lines.find((l) => l[2] === 'g3' && l[3] === 'p1')[col], '');
  assert.equal(lines.find((l) => l[2] === 'g2' && l[3] === 'p1')[col], '0');
  await call('coach', 'score', { gameId: 'g2', value: 3, requestId: 'three' });
  const credited = (
    await call('coach', 'credit', {
      gameId: 'g2',
      target: 'three',
      stat: 'points',
      player: 'p1',
    })
  ).sheet;
  assert.equal(credited.score, 3);
  assert.equal(credited.rows.p1.points, 3);
  const undone = (
    await call('coach', 'undo', { gameId: 'g2', target: 'three' })
  ).sheet;
  assert.equal(undone.score, 0);
  assert.equal(undone.rows.p1.points, 0);
  const scoreOnly = (await call('coach','finish',{gameId:'g4',finalScore:7,finalOpponentScore:4,expectedStarted:false,expectedSequence:0})).sheet;
  assert.equal(scoreOnly.score,7);
  assert.equal(scoreOnly.roster.length,0);
  assert.equal(data.get(team+'/games/tracked_g4').opponentScore,4);
  assert.doesNotMatch((await call('coach','export',{gameId:'',date:'2026-12-01'})).csv,/"g4"/);
  await call('coach','finish',{gameId:'g2',expectedStarted:true,expectedSequence:999,finalScore:4,finalOpponentScore:2},409);
  await call('coach','assign',{gameId:'g3',scorekeeper:'scorer',statskeeper:''});
  await call('scorer','stat',{gameId:'g3',stat:'assist',player:'p1',value:1},403);
  await call('coach','assign',{gameId:'g3',scorekeeper:'scorer',statskeeper:'scorer'});
  const parentEntry = (await call('scorer','stat',{gameId:'g3',stat:'assist',player:'p1',value:1})).sheet;
  assert.equal(parentEntry.rows.p1.assist,1);
  await call('other','finish',{gameId:'g3'},403);
  const away = (await call('scorer','venue',{gameId:'g3',isHome:false})).sheet;
  assert.equal(away.isHome,false);
  const bucket = {gameId:'g3',stat:'points',player:'p1',side:'team',value:2,requestId:'attributed-basket'};
  await call('scorer','score',bucket);
  const combined = (await call('scorer','score',bucket)).sheet;
  assert.equal(combined.score,2);
  assert.equal(combined.rows.p1.points,2);
  const opponent = {gameId:'g3',stat:'points',player:'00',side:'opponent',value:3,requestId:'away-basket'};
  const vs = (await call('scorer','score',opponent)).sheet;
  assert.equal(vs.opponentScore,3);
  assert.equal(vs.opponentRows['00'].points,3);
  assert.equal(vs.rows.p1.points,2);
  const branded = (await call('scorer','export',{gameId:'g3'})).csv;
  assert.match(branded,/The Squad \| Game Stats/);
  assert.match(branded,/"Home"/);
  const report = (await call('scorer','export',{gameId:'g3',layout:'report'})).csv;
  assert.match(report,/^"THE SQUAD","GAME STATS REPORT"/);
  assert.match(report,/"SCOREBOARD"/);
  assert.match(report,/"In progress"/);
  assert.match(report,/"Opponent player","00"/);
  assert.match(report,/"TEAM TOTAL"/);
  assert.ok(!report.includes('"g4"'));

  assert.match(branded,/"Away"/);
  const undoneOpponent = (await call('scorer','undo',{gameId:'g3',target:'away-basket'})).sheet;
  assert.equal(undoneOpponent.opponentScore,0);
  assert.equal(undoneOpponent.opponentRows['00'],undefined);
  const undoneTeam = (await call('scorer','undo',{gameId:'g3',target:'attributed-basket'})).sheet;
  assert.equal(undoneTeam.rows.p1.points,0);
  assert.equal(undoneTeam.score,0);
  const parentFinal = (await call('scorer','finish',{gameId:'g3',expectedStarted:true,expectedRevision:undoneTeam.revision,expectedSequence:undoneTeam.sequence,finalScore:2,finalOpponentScore:1})).sheet;
  assert.equal(parentFinal.finished,true);
  assert.equal(data.get(team + '/games/tracked_g1').myScore, 2);
  assert.equal(data.get('teamGameTracking/home').defaultSport,'basketball');
  for(const sport of ['Basketball','Soccer','Hockey','Lacrosse','Volleyball','Baseball','Softball','Other']) {
    const gameId = 'verify-'+sport;
    put(team+'/events/'+gameId,{eventType:'game',date:'2026-12-03',opponent:'Visitors'});
    assert.equal((await call('coach','view',{gameId})).sheet.sport,'basketball');
    const sheet = (await call('coach','start',{gameId,sport})).sheet;
    for(const counter of sheet.counters) {
      const scoring = counters.scoringCounter(counter.id);
      await call('coach',scoring?'score':'stat',{gameId,stat:counter.id,side:'team',value:1,player:counter.scope==='player'?'p1':''});
    }
    await call('coach','finish',{gameId});
    const profile = (await call('p1','profile',{player:'p1'})).lines.find(l=>l.id===gameId);
    assert.deepEqual(profile.counters,sheet.counters.filter(c=>c.scope==='player').map(c=>({name:c.name,value:1})));
  }
  assert.equal(data.get('teamGameTracking/home').defaultSport,'basketball');

});

test('sport presets expose the expected counters and leave other sports open for custom tracking', () => {
  const expected = {
    Basketball: ['Points', 'Rebound', 'Assist', 'Foul', 'T-Foul', 'Turnover'],
    Soccer: ['Goal', 'Assist', 'Save', 'Foul'],
    'Ice Hockey': ['Goal', 'Assist', 'Save', 'Penalty'],
    Lacrosse: ['Goal', 'Assist', 'Ground ball', 'Save', 'Turnover', 'Penalty'],
    Volleyball: ['Kill', 'Ace', 'Point-winning block', 'Dig'],
    Baseball: ['Hit', 'Run', 'RBI', 'Strikeout pitched'],
    Softball: ['Hit', 'Run', 'RBI', 'Strikeout pitched'],
    Curling: [],
  };
  for (const [sport, labels] of Object.entries(expected)) {
    assert.deepEqual(counters.presets(sport).map(counter => counter.name), labels);
  }
});
