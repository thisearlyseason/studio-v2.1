import { fileURLToPath } from 'node:url';
import test from 'node:test';import assert from 'node:assert/strict';import path from 'node:path';import {build} from 'esbuild';
const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const built=await build({stdin:{contents:`export * from './src/lib/squad-pages/registration-forms';export * from './src/lib/squad-pages/authority';export * from './src/lib/squad-pages/service';export * from './src/lib/squad-pages/fixtures';export * from './src/lib/squad-pages/store';`,resolveDir:root},bundle:true,platform:'node',format:'esm',packages:'external',write:false,logLevel:'silent',alias:{'@':root+'/src'},plugins:[{name:'no-provider',setup(b){b.onResolve({filter:/firebase-admin/},()=>({path:'provider',namespace:'blocked'}));b.onLoad({filter:/.*/,namespace:'blocked'},()=>({contents:'export const adminDb=new Proxy({}, {get(){throw Error("Provider forbidden")}});',loader:'js'}));}}]});
const m=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const now=Date.parse('2026-10-16T18:00:00Z'),team={kind:'team',id:'demo-hawks'},owner={uid:'demo-owner'};
function records(){const r=m.previewRecords();r['teams/demo-hawks/events/open-camp']={title:'Open camp',date:'2027-01-01',registrationOpen:true,customFormFields:[{id:'private-schema',label:'Do not copy schemas'}]};return r;}
async function ctx(store,ref=team){return store.run(scope=>m.resolvePageEntity(scope,ref,owner,now));}
async function published(store,form){const content=m.fictionalContent();content.registrations=[{id:'selected',formId:form.id,url:form.url,label:'My custom CTA'}];let r=(await m.mutatePage(store,owner,{entity:team,action:'save',expectedVersion:0,content},now)).record;await store.run(async s=>s.set('squadPagePolicies/club~demo-owner',{directTeamPublication:true}));r=(await m.mutatePage(store,owner,{entity:team,action:'publish',expectedVersion:r.version,revision:r.draft.revision},now)).record;return r;}
test('team discovers only nested events/tournaments and exact tenant leagues; no collisions or duplicate URLs',async()=>{const r=records();r['leagues/demo-league'].tenantId='demo-hawks';r['leagues/other']={...r['leagues/demo-league'],tenantId:'another-team'};r['leagues/other/registration/player_config']={title:'Unrelated same-owner form',is_active:true};r['teams/demo-hawks/events/demo-tournament/registration/player_config']={title:'Player form',is_active:true};const forms=(await ctx(m.memoryStore(r))).forms;assert.equal(forms.length,4);assert.equal(new Set(forms.map(f=>f.id)).size,4);assert.equal(new Set(forms.map(f=>f.url)).size,4);assert.ok(forms.some(f=>f.url==='/events/register/demo-hawks?eventId=open-camp'));assert.ok(forms.some(f=>f.url==='/register/league/demo-league?protocol=player_config'));assert.ok(forms.some(f=>f.url==='/register/tournament/demo-hawks/demo-tournament?protocol=player_config'));assert.ok(forms.every(f=>!f.label.includes('Unrelated')));assert.ok(forms.every(f=>Object.keys(f).sort().join(',')==='active,id,label,url'));});
test('private draft archived cancelled expired mismatched-team and unpublished forms stay hidden; invite codes never projected',async()=>{const r=records();for(const [id,patch] of Object.entries({private:{visibility:'private'},draft:{status:'draft'},archived:{isArchived:true},cancelled:{status:'cancelled'},past:{date:'2020-01-01'},mismatch:{teamId:'foreign'},unpublished:{isPublished:false},closed:{registrationOpen:false}}))r[`teams/demo-hawks/events/${id}`]={...r['teams/demo-hawks/events/open-camp'],...patch,title:id};r['teams/demo-hawks'].invitationCode='DO-NOT-EXPOSE';r['teams/demo-hawks/events/demo-tournament/registration/private']={title:'Hidden title',is_active:true,visibility:'private'};r['teams/demo-hawks/events/demo-tournament/registration/draft']={title:'Draft title',is_active:false};const forms=(await ctx(m.memoryStore(r))).forms;assert.equal(forms.length,3);assert.ok(!JSON.stringify(forms).includes('DO-NOT-EXPOSE'));assert.ok(!JSON.stringify(forms).includes('private-schema'));});
test('current titles and availability are read afresh without creating form copies',async()=>{const s=m.memoryStore(records());const before=(await ctx(s)).forms;await s.run(async q=>q.set('teams/demo-hawks/events/open-camp',{title:'Renamed camp',date:'2027-01-01',registrationOpen:true,registrationCapacity:1,registrationCount:1}));const after=(await ctx(s)).forms;assert.equal(after.find(f=>f.url.includes('open-camp')).id,before.find(f=>f.url.includes('open-camp')).id);assert.equal(after.find(f=>f.url.includes('open-camp')).label,'Renamed camp');assert.equal(after.find(f=>f.url.includes('open-camp')).active,false);});
test('unknown legacy count remains advisory while invalid/full counts close; deadlines and bracket locks close',async()=>{const r=records(),event='teams/demo-hawks/events/open-camp';r[event].registrationCapacity=1;const s=m.memoryStore(r);assert.equal((await ctx(s)).forms.find(f=>f.url.includes('open-camp')).active,true);await s.run(async q=>q.set(event,{...r[event],registrationCount:-1}));assert.equal((await ctx(s)).forms.find(f=>f.url.includes('open-camp')).active,false);const tournament='teams/demo-hawks/events/demo-tournament';await s.run(async q=>q.set(tournament,{...r[tournament],registrationCloseAt:'2020-01-01'}));assert.equal((await ctx(s)).forms.find(f=>f.url.includes('/tournament/')).active,false);await s.run(async q=>{q.set(tournament,{...r[tournament],tournamentGames:[{id:'game'}]});q.set(tournament+'/registration/team_config',{title:'Team',is_active:true,type:'team'});});assert.equal((await ctx(s)).forms.find(f=>f.url.includes('/tournament/')).active,false);});
test('published links hide removed/private forms immediately without editing live revisions or copying schemas',async()=>{const s=m.memoryStore(records()),form=(await ctx(s)).forms.find(f=>f.url.includes('open-camp')),r=await published(s,form);await s.run(async q=>q.set('teams/demo-hawks/events/open-camp',{title:'Updated',date:'2027-01-01',registrationOpen:true,customFormFields:[{id:'new-field'}]}));let page=await m.publicPage(s,r.slug,now);assert.equal(page.content.registrations[0].label,'My custom CTA');assert.equal(page.content.registrations[0].url,form.url);await s.run(async q=>q.set('teams/demo-hawks/events/open-camp',{title:'Private changed title',date:'2027-01-01',registrationOpen:true,visibility:'private'}));page=await m.publicPage(s,r.slug,now);assert.deepEqual(page.content.registrations,[]);assert.ok(!JSON.stringify(page).includes('Private changed title'));const stored=(await m.editorState(s,team,owner)).record;assert.deepEqual(stored.live,r.live);assert.equal(stored.version,r.version);});
test('deleted tournament configs disappear publicly; closed tournament forms remain disabled',async()=>{const s=m.memoryStore(records()),form=(await ctx(s)).forms.find(f=>f.url.includes('/tournament/')),r=await published(s,form);await s.run(async q=>{const e=await q.get('teams/demo-hawks/events/demo-tournament');q.set('teams/demo-hawks/events/demo-tournament',{...e,registrationOpen:false});});let page=await m.publicPage(s,r.slug,now);assert.equal(page.forms[0].active,false);assert.equal(page.content.registrations.length,1);await s.run(async q=>q.set('teams/demo-hawks/events/demo-tournament/registration/team_config',null));page=await m.publicPage(s,r.slug,now);assert.deepEqual(page.content.registrations,[]);assert.deepEqual(page.forms,[]);});
test('cross-team references and duplicate selected forms reject server-side',async()=>{const r=records();r['teams/demo-free-team/events/foreign']={title:'Foreign',date:'2027-01-01',registrationOpen:true};r['teams/demo-free-team'].planId='team';const s=m.memoryStore(r),foreign=(await ctx(s,{kind:'team',id:'demo-free-team'})).forms[0];const c=m.fictionalContent();c.registrations=[{id:'foreign',formId:foreign.id,url:foreign.url,label:'Foreign'}];await assert.rejects(m.mutatePage(s,owner,{entity:team,action:'save',expectedVersion:0,content:c},now),{status:403});const own=(await ctx(s)).forms[0];c.registrations=['one','two'].map(id=>({id,formId:own.id,url:own.url,label:id}));await assert.rejects(m.mutatePage(s,owner,{entity:team,action:'save',expectedVersion:0,content:c},now),{status:400});});
test('unpublished config rejects save and publication after draft was saved',async()=>{const s=m.memoryStore(records()),form=(await ctx(s)).forms.find(f=>f.url.includes('/tournament/'));const c=m.fictionalContent();c.registrations=[{id:'form',formId:form.id,url:form.url,label:'Join'}];const r=(await m.mutatePage(s,owner,{entity:team,action:'save',expectedVersion:0,content:c},now)).record;await s.run(async q=>{q.set('squadPagePolicies/club~demo-owner',{directTeamPublication:true});q.set('teams/demo-hawks/events/demo-tournament/registration/team_config',{title:'Now draft',is_active:false});});await assert.rejects(m.mutatePage(s,owner,{entity:team,action:'publish',expectedVersion:r.version,revision:r.draft.revision},now),{status:409});});
test('new draft auto-connects exactly one open form; multiple choices and existing drafts remain explicit',async()=>{const only=m.previewRecords();only['leagues/demo-league'].tenantId='another-team';const s=m.memoryStore(only);const state=await m.editorState(s,team,owner);assert.equal(state.initial.registrations.length,1);assert(state.initial.registrations[0].formId);const many=m.memoryStore(records());const unselected=(await m.editorState(many,team,owner)).initial.registrations;assert.deepEqual(unselected,[]);const c=m.fictionalContent();c.registrations=[];await m.mutatePage(s,owner,{entity:team,action:'save',expectedVersion:0,content:c},now);assert.deepEqual((await m.editorState(s,team,owner)).record.draft.content.registrations,[]);});
test('team form discovery does not fall back to unpaid teams or unrelated ownership',async()=>{const r=records();r['teams/demo-hawks'].planId='free';r['leagues/demo-league'].tenantId='unrelated';assert.deepEqual((await ctx(m.memoryStore(r))).forms,[]);});

test('legacy team_config respects bracket lock and event capacity even without type',async()=>{const r=records(),key='teams/demo-hawks/events/demo-tournament';r[key].tournamentGames=[{id:'game'}];r[key+'/registration/team_config'].max_registrations=999;const s=m.memoryStore(r);assert.equal((await ctx(s)).forms.find(f=>f.url.includes('/tournament/')).active,false);await s.run(async q=>q.set(key,{...r[key],tournamentGames:[],registrationCapacity:1,registrationEntryCount:1}));assert.equal((await ctx(s)).forms.find(f=>f.url.includes('/tournament/')).active,false);});

test('historical closed event volume is not scanned and selected form lists remain bounded',async()=>{const r=records();for(let i=0;i<300;i++)r['teams/demo-hawks/events/old-'+i]={title:'Old',date:'2020-01-01',registrationOpen:false};const s=m.memoryStore(r);let broad=false;const bounded={run:fn=>s.run(q=>fn({...q,list:async(p,f,v)=>{if(p==='teams/demo-hawks/events'&&!f){broad=true;throw Error('Broad event scan forbidden')};return q.list(p,f,v)}}))};assert.equal((await ctx(bounded)).forms.length,3);assert.equal(broad,false);});

test('canonical absolute cross-entity form destination without reference is rejected',async()=>{const s=m.memoryStore(records()),c=m.fictionalContent();c.registrations=[{id:'foreign',label:'Foreign',url:'https://www.thesquad.pro/events/register/foreign-team?eventId=foreign'}];await assert.rejects(m.mutatePage(s,owner,{entity:team,action:'save',expectedVersion:0,content:c},now),{status:403});});

test('custom HTTP and HTTPS buttons save and publish with labels while internal absolute foreign destinations cannot bypass entity checks',async()=>{
 for(const url of ['http://registration.example.com/join','https://registration.example.com/join']) {
  const s=m.memoryStore(records()),c=m.fictionalContent();c.registrations=[{id:'external',label:'Register with our organizer',url}];
  let r=(await m.mutatePage(s,owner,{entity:team,action:'save',expectedVersion:0,content:c},now)).record;
  r=(await m.mutatePage(s,owner,{entity:team,action:'publish',expectedVersion:r.version,revision:r.draft.revision},now)).record;
  const p=await m.publicPage(s,r.slug,now);assert.equal(p.content.registrations[0].url,url);assert.equal(p.content.registrations[0].label,c.registrations[0].label);
 }
 for(const url of ['http://thesquad.pro/events/register/foreign?eventId=x','https://www.thesquad.pro/register/league/foreign?protocol=x']){
  const c=m.fictionalContent();c.registrations=[{id:'foreign',label:'Foreign',url}];await assert.rejects(m.mutatePage(m.memoryStore(records()),owner,{entity:team,action:'save',expectedVersion:0,content:c},now),{status:403});
 }
});
test('custom registration rejects unsafe protocols private addresses credentials malformed URLs and unlabeled destinations',async()=>{
 for(const url of ['javascript:alert(1)','data:text/html,x','ftp://example.com/join','//example.com/join','http://127.0.0.1/join','http://localhost/join','http://service.internal/join','https://u:p@example.com/join','https://example.com/a b','https://example.com/\\escape','not-a-url']){
  const c=m.fictionalContent();c.registrations=[{id:'external',label:'Register',url}];await assert.rejects(m.mutatePage(m.memoryStore(records()),owner,{entity:team,action:'save',expectedVersion:0,content:c},now),{status:400});
 }
 const c=m.fictionalContent();c.registrations=[{id:'external',label:'  ',url:'https://example.com/join'}];await assert.rejects(m.mutatePage(m.memoryStore(records()),owner,{entity:team,action:'save',expectedVersion:0,content:c},now),{status:400});
});
test('switching entity server state never returns prior forms or drafts, even for the same authorized owner',async()=>{
 const r=records();r['teams/sibling']={...r['teams/demo-hawks'],name:'Sibling'};r['teams/sibling/events/only-b']={title:'Sibling public form',date:'2027-01-01',registrationOpen:true};
 r['teams/sibling/events/secret']={title:'PRIVATE_TITLE',date:'2027-01-01',registrationOpen:true,isPublished:false,customFormFields:[{id:'PRIVATE_FIELD'}]};
 const s=m.memoryStore(r);let a=await m.editorState(s,team,owner),b=await m.editorState(s,{kind:'team',id:'sibling'},owner);
 assert.equal(b.record,null);assert.equal(b.context.forms.length,1);assert(b.context.forms[0].url.includes('/sibling?'));assert(!JSON.stringify(b).includes('PRIVATE_'));assert(!b.context.forms.some(f=>a.context.forms.some(x=>x.url===f.url)));
 assert.deepEqual((await m.editorState(s,team,owner)).context.forms,a.context.forms);
 await assert.rejects(m.editorState(s,{kind:'team',id:'demo-free-team'},owner),{status:403});
});

test('published team calendar and membership button follow the saved choices and current team data', async () => {
  const data = records();
  data['teams/demo-hawks'].teamCode = 'FIRST';
  const game = {eventType:'game', date:'2026-10-18', title:'Home game', startTime:'6 PM', userRsvps:{private:'yes'}};
  for (const [id, patch] of Object.entries({home:{}, practice:{eventType:'practice'}, staff:{visibility:'private'}, foreign:{teamId:'another'}, later:{date:'2028-01-01'}})) {
    data['teams/demo-hawks/events/'+id] = {...game, ...patch};
  }
  const store = m.memoryStore(data);
  const content = m.fictionalContent();
  content.calendarTypes = ['game'];
  content.teamRegistration = true;
  content.extra = [{id:'values',heading:'Team values',text:'Play fair',visible:true}];
  content.menu = [{id:'values-link',label:'Team values',target:'#extra-values',visible:true,automatic:true}];
  const {record} = await m.mutatePage(store,owner,{entity:team,action:'save',expectedVersion:0,content},now);
  await store.run(async scope=>scope.set('squadPagePolicies/club~demo-owner',{directTeamPublication:true}));
  await m.mutatePage(store,owner,{entity:team,action:'publish',expectedVersion:record.version,revision:record.draft.revision},now);
  const page = await m.publicPage(store,content.slug,now);
  assert.equal(page.joinUrl,'/register/squad/demo-hawks?code=FIRST');
  assert.deepEqual(page.entries,[{type:'game',date:game.date,title:game.title,time:game.startTime}]);
  assert.equal(page.content.menu[0].target,'#extra-values');
  await store.run(async scope=>scope.set('teams/demo-hawks',{...data['teams/demo-hawks'],rapidJoinEnabled:false}));
  assert.equal((await m.publicPage(store,content.slug,now)).joinUrl,'');
});

test('hosted league aliases must agree and a newly selected competition must still be open on save',async()=>{
  const data = records();
  const league = data['leagues/demo-league'];
  delete league.tenantId;
  league.hostTeamId = team.id;
  data['leagues/conflicting'] = {...league, tenantId:'another-team'};
  data['leagues/conflicting/registration/player_config'] = data['leagues/demo-league/registration/player_config'];
  const store = m.memoryStore(data);
  const forms = (await ctx(store)).forms;
  const form = forms.find(f=>f.url.startsWith('/register/league/demo-league?'));
  assert.match(form.label,/River City League/);
  assert(!forms.some(f=>f.url.includes('/conflicting?')));
  const content = m.fictionalContent();
  content.registrations=[{id:'chosen',formId:form.id,url:form.url,label:'Join league'}];
  await store.run(async s=>s.set('leagues/demo-league',{...league,registrationOpen:false}));
  await assert.rejects(m.mutatePage(store,owner,{entity:team,action:'save',expectedVersion:0,content},now),/Registration has closed/);
});
