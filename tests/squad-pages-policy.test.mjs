import { fileURLToPath } from 'node:url';
import test from'node:test';import assert from'node:assert/strict';import path from'node:path';import{build}from'esbuild';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));const b=await build({stdin:{contents:`export * from './src/lib/squad-pages/model';export * from './src/lib/squad-pages/store';export * from './src/lib/squad-pages/authority';export * from './src/lib/squad-pages/service';export * from './src/lib/squad-pages/fixtures';`,resolveDir:root},bundle:true,platform:'node',format:'esm',packages:'external',write:false,logLevel:'silent',alias:{'@':root+'/src'},plugins:[{name:'no-provider',setup(x){x.onResolve({filter:/firebase-admin/},()=>({path:'sdk',namespace:'blocked'}));x.onLoad({filter:/.*/,namespace:'blocked'},()=>({contents:'export const adminDb=new Proxy({}, {get(){throw Error("Provider forbidden")}});',loader:'js'}));}}]});const m=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));const{memoryStore,previewRecords,fictionalContent,editorState,mutatePage,publicPage,resolvePageEntity}=m;const owner={uid:'demo-owner'},admin={uid:'demo-admin'};const entity={kind:'team',id:'demo-hawks'};
async function save(s,e=entity,a=owner,c=fictionalContent()){return(await mutatePage(s,a,{entity:e,action:'save',expectedVersion:0,content:c})).record}
test('free drafts allowed, publish and outsider editing rejected',async()=>{const s=memoryStore(previewRecords());const e={kind:'team',id:'demo-free-team'},a={uid:'demo-free'};const r=await save(s,e,a);await assert.rejects(mutatePage(s,a,{entity:e,action:'publish',expectedVersion:r.version,revision:r.draft.revision}),{status:403});await assert.rejects(editorState(s,e,{uid:'demo-outsider'}),{status:403});});
test('team admin needs approval and changed revision invalidates approval; draft saves preserve live',async()=>{const s=memoryStore(previewRecords());let r=await save(s,entity,admin);await assert.rejects(mutatePage(s,admin,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision}),{status:403});r=(await mutatePage(s,admin,{entity,action:'submit',expectedVersion:r.version})).record;r=(await mutatePage(s,owner,{entity,action:'approve',expectedVersion:r.version,revision:r.draft.revision})).record;r=(await mutatePage(s,admin,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision})).record;const c=fictionalContent();c.headline='Unpublished confidential draft';r=(await mutatePage(s,admin,{entity,action:'save',expectedVersion:r.version,content:c})).record;assert.equal(r.approval,null);assert.notEqual((await publicPage(s,c.slug)).content.headline,c.headline);});
test('cross-entity image metadata rejected',async()=>{const records=previewRecords();records['squadPageMedia/team~demo-free-team/items/pic']={mime:'image/png'};const c=fictionalContent();c.hero={id:'pic',alt:'photo',caption:'',x:50,y:50,overlay:0};await assert.rejects(save(memoryStore(records),entity,owner,c),{status:403});});
test('noncanonical club IDs reject rather than alias another entity',async()=>{const records=previewRecords();records['clubs/custom-club']={name:'Specific club',ownerUserId:'demo-owner'};await assert.rejects(save(memoryStore(records),{kind:'club',id:'custom-club'},owner),{status:409});});
test('canonical owner club persists stable identity',async()=>{const s=memoryStore(previewRecords());const e={kind:'club',id:'demo-owner'};let r=await save(s,e);r=(await mutatePage(s,owner,{entity:e,action:'publish',expectedVersion:r.version,revision:r.draft.revision})).record;assert.equal(r.entity.id,'demo-owner');assert.equal((await publicPage(s,r.slug)).content.name,r.live.content.name);});
test('transient entity read error propagates without altering publication',async()=>{const s=memoryStore(previewRecords());let r=await save(s);r=(await mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision})).record;const flaky={run:fn=>s.run(scope=>fn({...scope,get:async p=>{if(p==='teams/demo-hawks')throw Error('synthetic transient read failure');return scope.get(p)}}))};await assert.rejects(publicPage(flaky,r.slug),/synthetic transient read failure/);const state=await editorState(s,entity,owner);assert.equal(state.record.status,'published');assert.equal(state.record.version,r.version);assert.equal((await publicPage(s,r.slug)).revision,r.live.revision);});
test('absolute in-app foreign registration rejected after canonicalization',async()=>{const c=fictionalContent();c.registrations=[{id:'foreign',label:'Foreign registration',url:'https://thesquad.pro/register/league/foreign-league?protocol=private',formId:'private'}];await assert.rejects(save(memoryStore(previewRecords()),entity,owner,c),{status:403});});
test('old active sync does not skip grace; loss persists and reactivation requires explicit publish',async()=>{const now=Date.parse('2026-10-16T12:00:00Z');const records=previewRecords();records['teams/demo-hawks'].last_plan_sync='2026-09-01T00:00:00Z';const s=memoryStore(records);let r=await save(s);r=(await mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision},now)).record;await s.run(async scope=>{const u=await scope.get('users/demo-owner');scope.set('users/demo-owner',{...u,subscription_status:'canceled',subscription_updated_at:new Date(now).toISOString()})});const first=await publicPage(s,r.slug,now+1000);assert(first);assert.equal(first.graceUntil,new Date(now+1000+7*86400000).toISOString());assert(await publicPage(s,r.slug,now+6*86400000));assert.equal(await publicPage(s,r.slug,now+8*86400000),null);assert.equal((await editorState(s,entity,owner)).record.status,'expired');await s.run(async x=>x.set('users/demo-owner',{...await x.get('users/demo-owner'),subscription_status:'active'}));await assert.rejects(publicPage(s,r.slug,now+8*86400000),{status:404});});
for(const [name,modify,ref,want]of[
 ['single Pro team',r=>{r['users/demo-owner'].plan_type='team';r['users/demo-owner'].team_limit=1;r['teams/demo-hawks'].planId='team'},entity,true],
 ['Starter participant has no branded team coverage',()=>{}, {kind:'team',id:'demo-free-team'},false],
 ['paid club organization',()=>{}, {kind:'club',id:'demo-owner'},true],
 ['paid school hub does not consume program slot',r=>{r['users/demo-school-owner'].team_limit=1}, {kind:'program',id:'demo-program'},true],
 ['unallocated school program',r=>{r['teams/demo-program'].isPro=false}, {kind:'program',id:'demo-program'},false],
 ['covered host tournament',()=>{}, {kind:'tournament',teamId:'demo-hawks',id:'demo-tournament'},true],
 ['closed registration does not remove tournament coverage',r=>{r['teams/demo-hawks/events/demo-tournament'].registrationOpen=false}, {kind:'tournament',teamId:'demo-hawks',id:'demo-tournament'},true],
 ['covered tenant league',()=>{}, {kind:'league',id:'demo-league'},true],
 ['existing Pro pages do not depend on the number of other seats',r=>{r['users/demo-owner'].team_limit=1;r['teams/extra']={ownerUserId:'demo-owner',isPro:true,planId:'elite',type:'adult'}},entity,true],
 ['inactive subscription denies coverage',r=>{r['users/demo-owner'].subscription_status='canceled'},entity,false]
])test('actual entitlement policy: '+name,async()=>{const records=previewRecords();modify(records);const c=await memoryStore(records).run(s=>resolvePageEntity(s,ref,owner));assert.equal(c.covered,want)});
test('eligible absolute canonical form saves normalized URL and closed status remains accurate',async()=>{const records=previewRecords();const s=memoryStore(records);const e={kind:'tournament',teamId:'demo-hawks',id:'demo-tournament'};const c=fictionalContent();c.registrations=[{id:'join',label:'Register',url:'https://www.thesquad.pro/register/tournament/demo-hawks/demo-tournament?protocol=team_config',formId:'team_config'}];const r=await save(s,e,owner,c);assert.equal(r.draft.content.registrations[0].url,'/register/tournament/demo-hawks/demo-tournament?protocol=team_config');await s.run(async x=>x.set('teams/demo-hawks/events/demo-tournament',{...await x.get('teams/demo-hawks/events/demo-tournament'),registrationOpen:false}));const ctx=await s.run(x=>resolvePageEntity(x,e,owner));assert.equal(ctx.forms[0].active,false);assert.equal(ctx.covered,true);});
for(const store of ['app_store','play_store'])test(store+' existing native entitlement expiry adds no second grace',async()=>{const now=Date.parse('2026-10-16T12:00:00Z');const records=previewRecords();records['users/demo-owner']={...records['users/demo-owner'],billing_provider:store,native_subscription:{productId:'pro.thesquad.elite.monthly',plan:'elite',cycle:'monthly',capacity:8,store,expiresAt:new Date(now+3600000).toISOString()}};const s=memoryStore(records);let r=await save(s);r=(await mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision},now)).record;assert(await publicPage(s,r.slug,now+3599999));assert.equal(await publicPage(s,r.slug,now+3600000),null);assert.equal((await editorState(s,entity,owner)).record.status,'expired');});
test('coverage restoration during web grace clears loss; explicit unpublish never auto-republishes',async()=>{const now=Date.now();const s=memoryStore(previewRecords());let r=await save(s);r=(await mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision},now)).record;await s.run(async x=>x.set('users/demo-owner',{...await x.get('users/demo-owner'),subscription_status:'canceled'}));assert((await publicPage(s,r.slug,now+1000)).graceUntil);await s.run(async x=>x.set('users/demo-owner',{...await x.get('users/demo-owner'),subscription_status:'active'}));assert.equal((await publicPage(s,r.slug,now+2000)).graceUntil,null);r=(await editorState(s,entity,owner)).record;r=(await mutatePage(s,owner,{entity,action:'unpublish',expectedVersion:r.version},now+3000)).record;await assert.rejects(publicPage(s,r.slug,now+4000),{status:404});});
test('zero configured web grace expires at first observed loss',async()=>{const old=process.env.SQUAD_PAGES_GRACE_DAYS;process.env.SQUAD_PAGES_GRACE_DAYS='0';try{const now=Date.now();const s=memoryStore(previewRecords());let r=await save(s);r=(await mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision},now)).record;await s.run(async x=>x.set('users/demo-owner',{...await x.get('users/demo-owner'),subscription_status:'canceled'}));assert.equal(await publicPage(s,r.slug,now+1),null)}finally{if(old===undefined)delete process.env.SQUAD_PAGES_GRACE_DAYS;else process.env.SQUAD_PAGES_GRACE_DAYS=old}});
test('invalid nested content and oversized gallery reject as client errors',()=>{for(const update of [c=>c.gallery=[null],c=>c.links=[null],c=>c.sponsors=[null],c=>c.sections[0]=null,c=>c.extra=[null],c=>c.gallery=Array(13).fill({id:'x',alt:'',caption:'',x:50,y:50,overlay:0})]){const c=fictionalContent();update(c);assert.throws(()=>m.validateContent(c),{status:400})}});
test('unsafe URLs and reserved/path slugs rejected',()=>{for(const url of ['javascript:alert(1)','data:text/html,hi','http://example.com','https://u:p@example.com','https://127.0.0.1/a','https://localhost/a','https://example.com/\\x'])assert.throws(()=>m.safeLink(url),{status:400});for(const slug of ['api','login','demo-secret','../abc','UPPER','a','with space'])assert.throws(()=>m.validateSlug(slug),{status:400})});
test('slug claims are exclusive across covered entities',async()=>{const s=memoryStore(previewRecords());let a=await save(s);await mutatePage(s,owner,{entity,action:'publish',expectedVersion:a.version,revision:a.draft.revision});const school={kind:'school',id:'demo-school'};let b=await save(s,school);await assert.rejects(mutatePage(s,owner,{entity:school,action:'publish',expectedVersion:b.version,revision:b.draft.revision}),{status:409});assert.equal((await publicPage(s,a.draft.content.slug)).content.name,a.draft.content.name)});
test('template and footer choices survive revision saves without content reset',async()=>{const s=memoryStore(previewRecords());let c=fictionalContent();c.squadBrand=false;c.gamedayBrand=false;c.extra=[{id:'rules',heading:'Rules',text:'**Respect** every teammate.',visible:true}];c.resources=[{id:'rules-link',label:'Rules',url:'https://example.com/rules'}];let r=await save(s,entity,owner,c);for(const template of ['modern','bold','simple']){const next={...r.draft.content,template};r=(await mutatePage(s,owner,{entity,action:'save',expectedVersion:r.version,content:next})).record;assert.deepEqual({...r.draft.content,template:c.template},c)}});
test('previous live revision restores into draft only and stable slug remains reserved',async()=>{const s=memoryStore(previewRecords());let r=await save(s);r=(await mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision})).record;const first=r.live.content;let c={...r.draft.content,headline:'Second publication'};r=(await mutatePage(s,owner,{entity,action:'save',expectedVersion:r.version,content:c})).record;r=(await mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision})).record;r=(await mutatePage(s,owner,{entity,action:'restore',expectedVersion:r.version})).record;assert.deepEqual(r.draft.content,first);assert.equal((await publicPage(s,r.slug)).content.headline,'Second publication');c={...r.draft.content,slug:'another-address'};r=(await mutatePage(s,owner,{entity,action:'save',expectedVersion:r.version,content:c})).record;await assert.rejects(mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision}),{status:400})});
test('feature and fictional adapters default off and fixtures never enable in production',()=>{const keys=['SQUAD_PAGES_ENABLED','NEXT_PUBLIC_SQUAD_PAGES_ENABLED','SQUAD_PAGES_PREVIEW_FIXTURES','NODE_ENV','VERCEL'];const previous=Object.fromEntries(keys.map(k=>[k,process.env[k]]));try{for(const k of keys)delete process.env[k];assert.equal(m.pagesEnabled(),false);assert.equal(m.localPreview(),false);process.env.SQUAD_PAGES_ENABLED='true';assert.equal(m.pagesEnabled(),false);process.env.NEXT_PUBLIC_SQUAD_PAGES_ENABLED='true';assert.equal(m.pagesEnabled(),true);process.env.SQUAD_PAGES_PREVIEW_FIXTURES='true';process.env.NODE_ENV='production';assert.equal(m.localPreview(),false);process.env.NODE_ENV='development';process.env.VERCEL='1';assert.equal(m.localPreview(),false)}finally{for(const k of keys)if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k]}});
test('league page creator cannot change an unrelated billing organization publication policy',async()=>{const data=previewRecords();data['leagues/demo-league'].creatorId='demo-admin';const s=memoryStore(data);const e={kind:'league',id:'demo-league'};const state=await editorState(s,e,admin);assert.equal(state.context.canManage,true);assert.equal(state.context.canSetPolicy,false);await assert.rejects(mutatePage(s,admin,{entity:e,action:'policy',expectedVersion:0,direct:true}),{status:403})});
test('organization directory lists only covered published children and uses published names',async()=>{const data=previewRecords(),s=memoryStore(data);let r=await save(s);r=(await mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision})).record;await s.run(async x=>x.set('teams/demo-hawks',{...await x.get('teams/demo-hawks'),name:'Private internal team label'}));const club={kind:'club',id:'demo-owner'};let c=await editorState(s,club,owner);assert.deepEqual(c.context.directory,[{name:r.live.content.name,url:'/p/'+r.slug}]);await s.run(async x=>x.set('teams/demo-hawks',{...await x.get('teams/demo-hawks'),isPro:false}));assert.equal((await editorState(s,club,owner)).context.directory.length,0);await s.run(async x=>x.set('teams/demo-hawks',{...await x.get('teams/demo-hawks'),isPro:true,planId:'free'}));assert.equal((await editorState(s,club,owner)).context.directory.length,0)});
test('allocated Pro squad remains listed when the organization has no spare seats',async()=>{const s=memoryStore(previewRecords());let r=await save(s);r=(await mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision})).record;await s.run(async x=>x.set('users/demo-owner',{...await x.get('users/demo-owner'),team_limit:0}));const context=(await editorState(s,{kind:'club',id:'demo-owner'},owner)).context;assert.equal(context.covered,true);assert.deepEqual(context.directory,[{name:r.live.content.name,url:'/p/'+r.slug}])});
test('accessible text defaults retain WCAG4.5 contrast across all gray branding colors',()=>{const luminance=hex=>{const channels=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722};for(let value=0;value<256;value++){const background='#'+value.toString(16).padStart(2,'0').repeat(3),foreground=m.textOn(background),a=luminance(background),b=luminance(foreground),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);assert.ok(ratio>=4.5,`${background} foreground ${foreground}: contrast ${ratio}`)}});

test('free or unknown account cannot publish from stale active subscription and allocated paid team flags',async()=>{
 for(const plan of ['free','starter','unknown-plan','constructor','__proto__','toString']){const records=previewRecords();records['users/demo-owner'].plan_type=plan;const s=memoryStore(records);let r=await save(s);const state=await editorState(s,entity,owner);assert.equal(state.context.covered,false,plan);await assert.rejects(mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision}),{status:403});}
});
test('another school allocation cannot hide the current Pro program',async()=>{
 const records=previewRecords();records['users/demo-school-owner'].team_limit=1;records['teams/second-program']={...records['teams/demo-program']};const s=memoryStore(records);
 assert.equal((await editorState(s,{kind:'program',id:'demo-program'},owner)).context.covered,true);
});

test('unknown allocated team plans cannot inherit object keys as paid coverage',async()=>{
 for(const plan of ['unknown-plan','constructor','__proto__','toString']){const records=previewRecords();records['teams/demo-hawks'].planId=plan;const s=memoryStore(records);assert.equal((await editorState(s,entity,owner)).context.covered,false,plan);let r=await save(s);await assert.rejects(mutatePage(s,owner,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision}),{status:403});}
});

test('incomplete legacy team fails closed before an invalid Firestore owner path; valid team remains manageable',async()=>{
 const records=previewRecords();records['teams/incomplete-team']={name:'Legacy incomplete',type:'adult'};
 const store=memoryStore(records);const strict={run:work=>store.run(scope=>work({...scope,get:p=>{assert(!p.endsWith('/'),'invalid Firestore document path');return scope.get(p)}}))};
 await assert.rejects(strict.run(scope=>resolvePageEntity(scope,{kind:'team',id:'incomplete-team'},owner)),{status:409});
 assert.equal((await editorState(strict,entity,owner)).context.canManage,true);
});

test('tournament participation alone never grants coverage or publishing even to superadmin; independent paid allocation qualifies',async()=>{
 const now=Date.now(),r=previewRecords(),ref={kind:'team',id:'demo-free-team'};r['teams/demo-free-team'].participatingTournamentIds=['demo-tournament'];
 const s=memoryStore(r),superadmin={uid:'audit-superadmin',role:'superadmin'};
 for(const actor of [{uid:'demo-free'},superadmin]) {
  const st=await editorState(s,ref,actor);assert(st.context.canManage);assert.equal(st.context.covered,false);
 }
 let draft=await save(s,ref,superadmin);await assert.rejects(mutatePage(s,superadmin,{entity:ref,action:'publish',expectedVersion:draft.version,revision:draft.draft.revision},now),{status:403});
 await s.run(async q=>{q.set('users/demo-free',{...r['users/demo-free'],plan_type:'team',subscription_status:'active',team_limit:1});q.set('teams/demo-free-team',{...r['teams/demo-free-team'],isPro:true,planId:'team'});});
 assert.equal((await editorState(s,ref,{uid:'demo-free'})).context.covered,true);
 draft=(await mutatePage(s,{uid:'demo-free'},{entity:ref,action:'publish',expectedVersion:draft.version,revision:draft.draft.revision},now)).record;assert(await publicPage(s,draft.slug,now));
 const org=previewRecords();org['teams/demo-hawks'].participatingTournamentIds=['demo-tournament'];assert.equal((await editorState(memoryStore(org),entity,owner)).context.covered,true);
});

test('legacy standalone Pro team can save, publish and be read without owner billing fields', async () => {
  const records = previewRecords();
  records['users/demo-owner'] = { role: 'coach' };
  records['teams/demo-hawks'] = { name: 'DVSS', ownerUserId: owner.uid, isPro: true, planId: 'team', type: 'adult' };
  const store = memoryStore(records);
  const draft = await save(store);
  const live = (await mutatePage(store, owner, { entity, action: 'publish', expectedVersion: draft.version, revision: draft.draft.revision })).record;
  assert.equal((await publicPage(store, live.slug)).content.headline, live.live.content.headline);
  for (const billing of [{ plan_type: 'free' }, { subscription_status: 'canceled' }, { plan_type: 'unknown-plan' }, { billing_provider: 'app_store' }]) {
    const other = memoryStore({ ...records, 'users/demo-owner': billing });
    assert.equal((await editorState(other, entity, owner)).context.covered, false);
  }
});

test('ownerless legacy allocations retain Pro eligibility without granting unrelated people page access', async () => {
  for (const planId of ['team', 'squad_pro', 'squad_organization', 'club_custom', 'starter_squad', 'free']) {
    const records = previewRecords();
    records['teams/demo-hawks'] = { name: 'Legacy', isPro: true, planId };
    const s = memoryStore(records);
    const paid = !['starter_squad','free'].includes(planId);
    await assert.rejects(editorState(s, entity, owner), {status:403});
    const r = await save(s,entity,admin);
    const publish = mutatePage(s,admin,{entity,action:'publish',expectedVersion:r.version,revision:r.draft.revision});
    if (paid) { const live=(await publish).record; assert(await publicPage(s,live.slug)); }
    else await assert.rejects(publish,{status:403});
  }
});

test('new squads, programs, schools, clubs, leagues and tournaments enforce draft versus publish at the server', async () => {
  const examples = [
    [entity, 'teams/demo-hawks'],
    [{kind:'program', id:'demo-program'}, 'teams/demo-program'],
    [{kind:'school', id:'demo-school'}, 'teams/demo-school'],
    [{kind:'club', id:owner.uid}, 'clubs/demo-owner'],
    [{kind:'league', id:'demo-league'}, 'leagues/demo-league'],
    [{kind:'tournament',teamId:'demo-hawks',id:'demo-tournament'}, 'teams/demo-hawks/events/demo-tournament'],
  ];
  for (const [ref,path] of examples) for (const paid of [true,false]) {
    const records=previewRecords();
    records[path]={...records[path], ownerUserId: records[path]?.ownerUserId || owner.uid, isPro:paid, planId:paid?'team':'starter_squad'};
    const store=memoryStore(records);
    const actor={uid:owner.uid,role:'superadmin'};
    const draft=await save(store,ref,actor);
    const publish=mutatePage(store,actor,{entity:ref,action:'publish',expectedVersion:draft.version,revision:draft.draft.revision});
    if (paid) assert(await publicPage(store,(await publish).record.slug));
    else await assert.rejects(publish,{status:403});
  }
});
test('missing historical school does not hide allocated program or grant organization authority', async () => {
  const data=previewRecords();delete data['teams/demo-school'];
  const ref={kind:'program',id:'demo-program'},store=memoryStore(data);
  assert.equal((await editorState(store,ref,{uid:'demo-school-owner'})).context.covered,true);
  await assert.rejects(editorState(store,ref,{uid:'outsider'}),{status:403});
});
