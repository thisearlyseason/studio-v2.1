import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const emulator = process.env.FIRESTORE_EMULATOR_HOST;
test(
  'season drafts, roster scope, immutable history, atomic activation and retries',
  { skip: !emulator },
  async () => {
    assert.match(emulator, /^(localhost|127\.0\.0\.1):\d+$/);
    const { adminDb: db } = require('../src/lib/firebase-admin.ts');
    const {
      handleSeasonRequest: request,
    } = require('../src/lib/server-team-seasons.ts');
    const prefix = randomUUID();
    const owner = { uid: prefix + '-owner' },
      head = { uid: prefix + '-head' },
      guardian = { uid: prefix + '-parent' };
    const assistant = { uid: prefix + '-assistant' },
      student = { uid: prefix + '-student' };
    const hub = prefix + '-hub',
      a = prefix + '-a',
      b = prefix + '-b',
      unrelated = prefix + '-unrelated';
    const team = (id) => db.collection('teams').doc(id);
    const season = (teamId, seasonId) =>
      db.doc('seasonWorkspaces/' + teamId + '/seasons/' + seasonId);
    const seed = db.batch();
    seed.set(db.doc('users/' + owner.uid), {
      plan_type: 'school',
      subscription_status: 'active',
    });
    seed.set(team(hub), { ownerUserId: owner.uid, type: 'school' });
    for (const t of [a, b])
      seed.set(team(t), { ownerUserId: owner.uid, schoolId: hub, name: t });
    seed.set(team(unrelated), { ownerUserId: owner.uid, name: 'Other team' });
    for (const [member, data] of [
      [
        'p',
        {
          name: 'Player',
          position: 'Player',
          userId: student.uid,
          parentId: guardian.uid,
          medical: 'private',
        },
      ],
      [
        'parent',
        { name: 'Parent', position: 'Guardian', userId: guardian.uid },
      ],
      ['head', { name: 'Head', position: 'Head Coach', userId: head.uid }],
      [
        'staff',
        {
          name: 'Assistant',
          position: 'Assistant Coach',
          userId: assistant.uid,
        },
      ],
    ])
      seed.set(team(a).collection('members').doc(member), data);
    const source = team(a).collection('documents').doc('waiver');
    seed.set(source, {
      title: 'Regional consent',
      content: 'Version five',
      version: 5,
      type: 'waiver',
      assignedTo: ['p'],
      isClubMaster: true,
      deploymentId: 'prior',
    });
    seed.set(team(a).collection('files').doc('handbook'), {
      name: 'Handbook',
      category: 'Documents',
      url: 'data:application/pdf;base64,YQ==',
    });
    seed.set(
      team(a)
        .collection('members')
        .doc('p')
        .collection('signatures')
        .doc('old'),
      { signedBy: guardian.uid },
    );
    for (const [path, data] of [
      ['events/session', { title: 'Training', date: '2026-04-10' }],
      ['games/match', { opponent: 'Visitors', myScore: 2, opponentScore: 1 }],
      [
        'payments/mine',
        {
          payerUserId: guardian.uid,
          paymentItemName: 'Fees',
          amount: 2500,
          currency: 'cad',
        },
      ],
      [
        'payments/other',
        {
          payerUserId: owner.uid,
          paymentItemName: 'Private',
          amount: 4000,
          currency: 'cad',
        },
      ],
      [
        'archived_waivers/ours',
        {
          memberId: 'p',
          waiverTitle: 'Consent',
          waiverText: 'Prior text',
          signerName: 'Parent',
          signedAt: '2026-03-10',
        },
      ],
      ['archived_waivers/theirs', { memberId: 'else', waiverTitle: 'Private' }],
      ['feedPosts/parents', { audience: 'parents', content: 'Parents post' }],
      [
        'feedPosts/coaches',
        { audience: 'coaches', content: 'Private staff post' },
      ],
      ['groupChats/mine', { name: 'Family chat', memberIds: [guardian.uid] }],
      ['groupChats/private', { name: 'Private chat', memberIds: [head.uid] }],
      ['groupChats/mine/messages/old', { content: 'Historical message' }],
    ])
      seed.set(db.doc('teams/' + a + '/' + path), data);
    for (let i = 0; i < 29; i++)
      seed.set(
        team(a)
          .collection('events')
          .doc('event' + i),
        { title: 'Fixture ' + i },
      );
    const collision = prefix + '-collision';
    seed.set(team(a).collection('members').doc(collision), {
      userId: prefix + '-other-account',
      role: 'Admin',
    });
    await seed.commit();
    await assert.rejects(
      request({ uid: collision }, { action: 'catalog', teamId: a }),
      /access unavailable/,
    );
    const body = {
      action: 'create',
      scope: 'school',
      workspaceId: hub,
      teamIds: [a],
      requestId: 'first',
      details: { name: '2027' },
      mode: 'copy',
      sourceSeasonIds: { [a]: 'original' },
      selections: {
        [a]: {
          players: ['p'],
          coaches: ['head'],
          parents: ['parent'],
          waivers: ['waiver'],
          files: ['handbook'],
        },
      },
    };
    assert.equal(
      (await request(assistant, { action: 'catalog', teamId: a })).canManage,
      false,
    );
    assert.equal(
      (await request(head, { action: 'catalog', teamId: a })).canManage,
      true,
    );
    await assert.rejects(
      request(assistant, { ...body, scope: 'team', workspaceId: a }),
      /permission/,
    );
    const created = await request(owner, body);
    const s = created.seasonId;
    assert.deepEqual(created.teamIds, [a, b].sort());
    assert.deepEqual(await request(owner, body), created);
    await assert.rejects(
      request(owner, { ...body, details: { name: 'Changed' } }),
      /different season/,
    );
    assert.equal(
      (await request(owner, { action: 'catalog', teamId: a })).currentSeasonId,
      'original',
    );
    assert.deepEqual(
      (await request(guardian, { action: 'catalog', teamId: a })).seasons.map(
        (x) => x.id,
      ),
      ['original'],
    );
    await assert.rejects(
      request(guardian, { action: 'preview', teamId: a, seasonId: s }),
      /permission/,
    );
    const staged = season(a, s),
      waiver = (
        await staged.collection('seasonDocuments').doc('waiver').get()
      ).data();
    assert.equal(waiver.version, 1);
    assert.equal(waiver.isClubMaster, true);
    assert.notEqual(waiver.deploymentId, 'prior');
    assert.deepEqual(waiver.assignedTo, ['p']);
    assert.equal(
      (
        await staged
          .collection('seasonDocuments')
          .doc('waiver')
          .collection('seasonVersions')
          .doc('1')
          .get()
      ).get('immutable'),
      true,
    );
    assert.deepEqual(
      (await staged.collection('seasonMembers').doc('p').get()).data(),
      {
        name: 'Player',
        position: 'Player',
        userId: student.uid,
        parentId: guardian.uid,
        guardianIds: [],
      },
    );
    assert.equal(
      (await staged.collection('seasonAccess').doc(guardian.uid).get()).get(
        'memberId',
      ),
      'parent',
    );
    assert.equal(
      (await staged.collection('seasonMembers').doc('p').listCollections())
        .length,
      0,
    );
    assert.equal(
      (await season(b, s).collection('seasonMembers').get()).empty,
      true,
    );
    const go = {
      action: 'activate',
      scope: 'school',
      workspaceId: hub,
      seasonId: s,
    };
    await assert.rejects(
      request(owner, { action: 'activate', teamId: a, seasonId: s }),
      /organization/,
    );
    await Promise.all([request(owner, go), request(owner, go)]);
    for (const t of [a, b])
      assert.equal(
        (await request(owner, { action: 'catalog', teamId: t }))
          .currentSeasonId,
        s,
      );
    assert.equal(
      (await request(owner, { action: 'catalog', teamId: unrelated }))
        .currentSeasonId,
      'original',
    );
    const history = await request(guardian, {
      action: 'preview',
      teamId: a,
      seasonId: 'original',
    });
    assert.deepEqual(
      history.players.map((r) => r.id),
      ['p'],
    );
    assert.equal(history.coaches.length, 0);
    const section = (key) => history.archive.find((r) => r.key === key);
    const ids = (key) => section(key).items.map((row) => row.id);
    assert.deepEqual(ids('payments'), ['mine']);
    assert.match(section('payments').items[0].detail, /25.00/);
    assert.deepEqual(ids('archived_waivers'), ['ours']);
    assert.deepEqual(ids('feedPosts'), ['parents']);
    assert.deepEqual(ids('groupChats'), ['mine']);
    assert.match(section('games').items[0].detail, /2 – 1/);
    const page = { action: 'history', teamId: a, seasonId: 'original' };
    assert.deepEqual(
      (await request(guardian, { ...page, section: 'signatures/p' })).items.map(
        (row) => row.id,
      ),
      ['old'],
    );
    await assert.rejects(
      request(guardian, { ...page, section: 'signatures/head' }),
      /permission/,
    );
    assert.equal(
      (await request(guardian, { ...page, section: 'messages/mine' })).items
        .length,
      1,
    );
    await assert.rejects(
      request(guardian, { ...page, section: 'messages/private' }),
      /permission/,
    );
    assert.equal(section('events').items.length, 25);
    assert.equal(
      (
        await request(guardian, {
          ...page,
          section: 'events',
          cursor: section('events').nextCursor,
        })
      ).items.length,
      5,
    );
    assert.equal((await source.get()).get('version'), 5);
    assert.equal(
      (
        await team(a)
          .collection('members')
          .doc('p')
          .collection('signatures')
          .doc('old')
          .get()
      ).get('signedBy'),
      guardian.uid,
    );
    assert.equal(
      (await request(assistant, { action: 'catalog', teamId: a })).seasons.some(
        (x) => x.id === s,
      ),
      false,
    );
  },
);

test(
  'club blank seasons affect only selected squads and keep the original name',
  { skip: !emulator },
  async () => {
    assert.match(emulator, /^(localhost|127\.0\.0\.1):\d+$/);
    const { adminDb: db } = require('../src/lib/firebase-admin.ts');
    const {
      handleSeasonRequest: request,
    } = require('../src/lib/server-team-seasons.ts');
    const prefix = randomUUID(),
      owner = { uid: prefix },
      teamId = prefix + '-alpha',
      other = prefix + '-beta';
    const batch = db.batch();
    batch.set(db.doc('users/' + prefix), {
      plan_type: 'elite',
      subscription_status: 'active',
    });
    for (const id of [teamId, other])
      batch.set(db.doc('teams/' + id), { ownerUserId: prefix, name: id });
    batch.set(db.doc('teams/' + teamId + '/members/player'), {
      name: 'Returning',
      position: 'Player',
      parentId: prefix + '-guardian',
    });
    await batch.commit();
    await request(owner, {
      action: 'rename',
      teamId,
      seasonId: 'original',
      name: '2026',
    });
    const candidates = await request(owner, { action: 'candidates', teamId });
    assert.equal(candidates.parents[0].userId, prefix + '-guardian');
    const body = {
      action: 'create',
      scope: 'club',
      workspaceId: prefix,
      teamIds: [teamId],
      requestId: 'prepare',
      details: { name: '2027' },
      mode: 'blank',
      selections: {},
      sourceSeasonIds: {},
    };
    const [first, retry] = await Promise.all([
      request(owner, body),
      request(owner, body),
    ]);
    assert.deepEqual(first, retry);
    assert.deepEqual(first.teamIds, [teamId]);
    assert.equal(
      (
        await request(owner, {
          action: 'preview',
          teamId,
          seasonId: first.seasonId,
        })
      ).players.length,
      0,
    );
    await request(owner, {
      action: 'activate',
      seasonId: first.seasonId,
      scope: 'club',
      workspaceId: prefix,
    });
    const { seasons } = await request(owner, { action: 'catalog', teamId });
    assert.equal(seasons.find((s) => s.id === 'original').name, '2026');
    assert.equal(
      (await request(owner, { action: 'catalog', teamId: other }))
        .currentSeasonId,
      'original',
    );
    assert.equal(
      (await db.doc('teams/' + teamId + '/members/player').get()).get('name'),
      'Returning',
    );
  },
);

test(
  'copied library bytes survive changing the source object',
  { skip: !emulator || !process.env.FIREBASE_STORAGE_EMULATOR_HOST },
  async () => {
    assert.match(emulator, /^(localhost|127\.0\.0\.1):\d+$/);
    assert.match(
      process.env.FIREBASE_STORAGE_EMULATOR_HOST,
      /^(localhost|127\.0\.0\.1):\d+$/,
    );
    const {
      adminDb: db,
      getAdminStorageBucketName,
    } = require('../src/lib/firebase-admin.ts');
    const { getStorage } = require('firebase-admin/storage');
    const {
      handleSeasonRequest: request,
    } = require('../src/lib/server-team-seasons.ts');
    const id = randomUUID(),
      actor = { uid: id },
      fileId = 'handbook';
    const bucketName = getAdminStorageBucketName();
    const bucket = getStorage().bucket(bucketName),
      sourcePath = 'teams/' + id + '/library/' + fileId + '/content';
    const source = bucket.file(sourcePath);
    await db.doc('teams/' + id).set({ ownerUserId: id });
    await db
      .doc('teams/' + id + '/files/' + fileId)
      .set({ category: 'Documents', name: 'Guide', storagePath: sourcePath });
    await source.save(Buffer.from('original bytes'), { resumable: false });
    const body = {
      action: 'create',
      scope: 'team',
      workspaceId: id,
      teamIds: [id],
      requestId: 'copy',
      details: { name: 'Next' },
      mode: 'copy',
      selections: { [id]: { files: [fileId] } },
      sourceSeasonIds: {},
    };
    const draft = await request(actor, body);
    const copy = await db
      .doc(
        'seasonWorkspaces/' +
          id +
          '/seasons/' +
          draft.seasonId +
          '/seasonFiles/' +
          fileId,
      )
      .get();
    assert.notEqual(copy.get('storagePath'), sourcePath);
    await source.save(Buffer.from('updated source'), { resumable: false });
    assert.equal(
      (await bucket.file(copy.get('storagePath')).download())[0].toString(),
      'original bytes',
    );
    assert.deepEqual(await request(actor, body), draft);
  },
);

for (const plan of ['free','team','elite','league','school']) {
  test(`authenticated season management on the ${plan} subscription`, {skip:!emulator || !process.env.FIREBASE_AUTH_EMULATOR_HOST}, async () => {
    assert.match(emulator, /^(localhost|127\.0\.0\.1):\d+$/);
    const {adminDb:db,getAdminAuth}=require('../src/lib/firebase-admin.ts');
    const {POST}=require('../src/app/api/teams/seasons/route.ts');
    const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;
    assert.match(host,/^(localhost|127\.0\.0\.1):\d+$/);
    const prefix=randomUUID();
    async function signIn(role) {
      const uid=prefix+'-'+role, email=uid+'@example.test', password='emulator-test-only';
      await getAdminAuth().createUser({uid,email,password,emailVerified:true});
      const response=await fetch('http://'+host+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true}),
      });
      assert.ok(response.ok);
      return {uid,token:(await response.json()).idToken};
    }
    const [owner,coach,director,outsider]=await Promise.all(['owner','coach','director','outsider'].map(signIn));
    async function request(actor,body) {
      const response=await POST(new Request('http://localhost/api/teams/seasons',{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+actor.token},body:JSON.stringify(body),
      }));
      const data=await response.json();
      if(!response.ok)throw Object.assign(new Error(data.error),{status:response.status});
      return data;
    }
    const teamId=prefix+'-team', hub=prefix+'-school';
    const batch=db.batch();
    batch.set(db.doc('users/'+owner.uid),{plan_type:plan,subscription_status:plan==='free'?'free':'active'});
    batch.set(db.doc('teams/'+hub),{type:'school',ownerUserId:owner.uid,schoolAdminIds:[director.uid]});
    batch.set(db.doc('teams/'+teamId),{name:'Hawks',ownerUserId:owner.uid,schoolId:hub});
    batch.set(db.doc('teams/'+teamId+'/members/coach'),{userId:coach.uid,position:'Head Coach'});
    await batch.commit();
    for(const scope of ['team',plan==='school'?'school':'club']){
      const workspaceId=scope==='team'?teamId:scope==='school'?hub:owner.uid;
      const actor=scope==='team'?coach:scope==='school'?director:owner;
      const create={action:'create',scope,workspaceId,teamIds:[teamId],requestId:'check-'+scope,details:{name:'Spring'},mode:'blank'};
      if(scope==='club' && ['free','team'].includes(plan)){
        await assert.rejects(request(actor,create),e=>e.status===403);
        continue;
      }
      const {seasonId}=await request(actor,create);
      const target={teamId,seasonId,scope,workspaceId}, edit={...target,action:'edit',details:{name:'Fall',startsOn:'2027-09-01'}};
      await assert.rejects(request(outsider,edit),e=>e.status===403);
      await request(actor,edit);
      const catalog=()=>request(actor,{action:'catalog',teamId});
      assert.equal((await catalog()).seasons.find(x=>x.id===seasonId).name,'Fall');
      await assert.rejects(request(outsider,{...target,action:'delete'}),e=>e.status===403);
      await request(actor,{...target,action:'delete'});
      assert.ok(!(await catalog()).seasons.some(x=>x.id===seasonId));
      await assert.rejects(request(actor,{...target,action:'activate'}),e=>e.status===409);
      assert.equal((await catalog()).currentSeasonId,'original');
    }
    const live=await request(owner,{action:'create',scope:'team',workspaceId:teamId,teamIds:[teamId],requestId:'active',details:{name:'Live'},mode:'blank'});
    const target={scope:'team',teamId,workspaceId:teamId,seasonId:live.seasonId};
    await request(owner,{...target,action:'activate'});
    await assert.rejects(request(owner,{...target,action:'delete'}),e=>e.status===409);
  });
}

test('a parent can open the season catalog when the team has a blank school ID', { skip: !emulator }, async () => {
  assert.match(emulator, /^(localhost|127\.0\.0\.1):\d+$/);
  const { adminDb } = require('../src/lib/firebase-admin.ts');
  const { handleSeasonRequest } = require('../src/lib/server-team-seasons.ts');
  const teamId = randomUUID();
  const team = adminDb.collection('teams').doc(teamId);
  const seed = adminDb.batch();
  seed.set(team, { name: 'Basketball', ownerUserId: 'coach', schoolId: '' });
  seed.set(team.collection('members').doc('parent'), { userId: 'parent', position: 'Parent', status: 'active' });
  await seed.commit();
  const query = { action: 'catalog', teamId };
  const catalog = await handleSeasonRequest({ uid: 'parent' }, query);
  assert.equal(catalog.currentSeasonId, 'original');
  assert.equal(catalog.canManage, false);
  assert.ok(catalog.seasons.some(season => season.id === 'original'));
  await assert.rejects(handleSeasonRequest({ uid: 'outsider' }, query), error => error.status === 403);
});
