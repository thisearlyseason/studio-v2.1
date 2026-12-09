// Exact PageEditor + PageEntityProvider composition regressions. Team/auth/Next
// boundaries are controlled fixtures; GET payloads come from the real local
// authority/service. This is not a protected Next-route or owner-session test.
// Run: PLAYWRIGHT_MODULE=<existing installation> node tests/squad-pages-context-lifecycle.browser.mjs
import {build} from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(new URL('..',import.meta.url).pathname);
const output=process.env.SQUAD_CONTEXT_OUTPUT_DIR||path.join(root,'output/playwright/pages-context');
await fs.mkdir(output,{recursive:true});
const backend=await build({stdin:{contents:`export * from './src/lib/squad-pages/fixtures';export * from './src/lib/squad-pages/service';export * from './src/lib/squad-pages/authority';export * from './src/lib/squad-pages/store';`,resolveDir:root},bundle:true,platform:'node',format:'esm',packages:'external',write:false,logLevel:'silent',alias:{'@':root+'/src'},plugins:[{name:'provider-deny',setup(b){b.onResolve({filter:/firebase-admin/},()=>({path:'provider',namespace:'blocked'}));b.onLoad({filter:/.*/,namespace:'blocked'},()=>({contents:'export const adminDb=new Proxy({}, {get(){throw Error("Provider forbidden")}});',loader:'js'}));}}]});
const m=await import('data:text/javascript;base64,'+Buffer.from(backend.outputFiles[0].text).toString('base64'));const payload={};
for(const uid of ['demo-owner','demo-admin','demo-outsider']){const store=m.memoryStore(m.previewRecords()),actor={uid},entities=[],states={};for(const ref of [{kind:'club',id:'demo-owner'},{kind:'team',id:'demo-hawks'},{kind:'league',id:'demo-league'},{kind:'tournament',teamId:'demo-hawks',id:'demo-tournament'},{kind:'program',id:'demo-program'},{kind:'school',id:'demo-school'}]){try{const state=await m.editorState(store,ref,actor);entities.push({ref:state.context.ref,key:state.context.key,name:state.context.name,covered:state.context.covered,canApprove:state.context.canApprove,kind:ref.kind});states[state.context.key]=state;}catch(error){if(error.status!==403)throw error;}}payload[uid]={entities,states};}await fs.writeFile(path.join(output,'payload.json'),JSON.stringify(payload));
const teamModule=`import{useSyncExternalStore}from'react';import{flushSync}from'react-dom';let value={activeTeam:window.initialTeam||null,firebaseUser:{uid:window.initialUser||'demo-owner'},teams:window.initialTeams||[],isSchoolMode:window.initialSchoolMode||false};const listeners=new Set();window.testTeam=(next)=>{value={...value,...next};flushSync(()=>listeners.forEach(fn=>fn()))};export function useTeam(){return useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>value)}`;
const firebaseModule=`import{useTeam}from'@/components/providers/team-provider';export function useUser(){const t=useTeam();return{user:t.firebaseUser}};const auth={};export function useAuth(){const t=useTeam();auth.currentUser={uid:t.firebaseUser.uid,getIdToken:async()=> 'synthetic-'+t.firebaseUser.uid};return auth}`;
const nextModule=`import{useSyncExternalStore}from'react';import{flushSync}from'react-dom';const listeners=new Set();window.testQuery=(query)=>flushSync(()=>{history.replaceState(history.state,'',query);listeners.forEach(fn=>fn())});export function useSearchParams(){return new URLSearchParams(useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>location.search))}export function usePathname(){return'/dashboard/public-page'};export function useRouter(){throw Error('Router must not be invoked in editor composition test')}`;
const files={'@/components/providers/team-provider':teamModule,'@/firebase':firebaseModule,'next/navigation':nextModule,'next/link':`import React from'react';export default function Link(p){return React.createElement('a',p)}`,'next/image':`import React from'react';export default function Image({priority,...p}){return React.createElement('img',p)}`};
await build({stdin:{contents:`import React from 'react';import{createRoot}from'react-dom/client';import{PageEntityProvider,confirmPageContextSwitch}from'./src/components/squad-pages/entity-context';window.testSwitch=confirmPageContextSwitch;window.testChooseTeam=(team)=>{if(!confirmPageContextSwitch(team?.id??null))return false;window.testTeam({activeTeam:team});return true};import{PageEditor,WorkspacePageEditor}from'./src/components/squad-pages/editor';createRoot(document.getElementById('root')).render(window.initialBareScope?<PageEditor/>:<PageEntityProvider>{window.initialLocked ? <WorkspacePageEditor/> : <PageEditor/>}</PageEntityProvider>);`,resolveDir:root,loader:'tsx'},bundle:true,format:'iife',platform:'browser',outfile:path.join(output,'bundle.js'),jsx:'automatic',define:{'process.env.NODE_ENV':'"development"','process.env.NEXT_PUBLIC_SQUAD_PAGES_ENABLED':'"true"'},alias:{'@':root+'/src'},plugins:[{name:'boundary-fixtures',setup(b){b.onResolve({filter:/.*/},a=>files[a.path]?{path:a.path,namespace:'fixture'}:undefined);b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:files[a.path],loader:'jsx',resolveDir:root}));}}]});
await fs.writeFile(path.join(output,'index.html'),'<!doctype html><html><head><link rel="stylesheet" href="/bundle.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
let origin;const result={baselineCommit:'ea0de8a738138ad077cb5a79fd6b0122f8412c14',scope:'Real PageEditor and PageEntityProvider composition; boundary-controlled useTeam/auth/Next navigation, synthetic GET responses from actual local service. Not protected Next route or owner session.',cases:[],requests:[],errors:[],mutations:[]};let browser,server;
try{
server=http.createServer(async(req,res)=>{try{const file=new URL(req.url,origin).pathname;const map={'/':'index.html','/bundle.js':'bundle.js','/bundle.css':'bundle.css'};if(!map[file]){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(path.join(output,map[file])));}catch{res.writeHead(500);res.end();}});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({channel:'chrome',headless:true});
async function scenario(name,{uid='demo-owner',query='',team=null,hold=false,teams=[],schoolMode=false,bareScope=false}={},check){if(process.env.SQUAD_CONTEXT_CASE&&!name.includes(process.env.SQUAD_CONTEXT_CASE))return;console.log('RUN',name);const ctx=await browser.newContext({viewport:{width:1440,height:1000}});await ctx.addInitScript(({uid,team,teams,schoolMode,bareScope,locked})=>{window.initialLocked=locked;window.initialUser=uid;window.initialTeam=team;window.initialTeams=teams;window.initialSchoolMode=schoolMode;window.initialBareScope=bareScope},{uid,team,teams,schoolMode,bareScope,locked:name.startsWith("workspace-")});let release;const heldPages=new Map();const gates={accept:false};const gate=hold?new Promise(r=>release=r):Promise.resolve();const p=await ctx.newPage();p.setDefaultTimeout(8000);const dialogs=[];p.on('pageerror',e=>result.errors.push({case:name,message:e.message}));p.on('dialog',async d=>{dialogs.push(d.message());await(gates.accept?d.accept():d.dismiss())});
await p.route('**/*',async route=>{const q=route.request(),u=new URL(q.url());if(q.method()!=='GET'){result.mutations.push(q.method()+' '+q.url());return route.abort();}if(u.origin!==origin)return route.abort();const requestUid=q.headers().authorization?.replace('Bearer synthetic-','')||uid;if(u.pathname==='/api/squad-pages/entities'){result.requests.push({case:name,path:u.pathname,method:q.method(),actor:requestUid});if(requestUid===uid)await gate;try{return await route.fulfill({json:{entities:payload[requestUid].entities}})}catch{return;}}if(u.pathname==='/api/squad-pages'){result.requests.push({case:name,path:u.pathname,method:q.method(),actor:requestUid});const ref=JSON.parse(u.searchParams.get('entity'));const key=(ref.kind==='program'?'team':ref.kind)+'~'+(ref.teamId?ref.teamId+'~':'')+ref.id;const held=heldPages.get(key);if(held){heldPages.delete(key);held.started();await held.gate;}try{return await(payload[requestUid].states[key]?route.fulfill({json:payload[requestUid].states[key]}):route.fulfill({status:403,json:{error:'Entity administrator access required.'}}))}catch{return;}}return route.continue()});
try{await p.goto(origin+'/'+query,{waitUntil:'domcontentloaded'});await check(p,{release,dialogs,acceptDialogs:v=>{gates.accept=v},holdPage:key=>{let release,started;const gate=new Promise(r=>release=r),arrived=new Promise(r=>started=r);heldPages.set(key,{gate,started});return {release,arrived};}});result.cases.push({name,status:'passed'});}catch(error){result.failedView={case:name,url:p.url(),selected:await p.getByLabel('Entity',{exact:true}).inputValue().catch(()=>null),alerts:await p.getByRole('alert').allTextContents(),headline:await p.getByLabel('Headline',{exact:true}).inputValue().catch(()=>null)};await p.screenshot({path:path.join(output,'failure.png')});throw error;}finally{release?.();await ctx.close();}}
const active={id:'demo-hawks',type:'adult'};
async function settled(p,network=true){await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));if(network)await p.waitForLoadState('networkidle');}

await scenario('explicit-authorized-query-survives-late-global-team',{query:'?entity=league~demo-league'},async p=>{await p.waitForFunction(()=>document.querySelector('select[aria-label="Entity"]')?.value==='league~demo-league');await p.getByRole('button',{name:'Brand & hero',exact:true}).click();await p.getByLabel('Headline',{exact:true}).waitFor();await p.evaluate(team=>window.testTeam({activeTeam:team}),active);await settled(p);await p.waitForFunction(()=>document.querySelector('select[aria-label="Entity"]')?.value==='league~demo-league');result.explicitQueryPreserved={requested:'league~demo-league',observedAfterHydration:'league~demo-league',URLStillCarriesOriginalQuery:await p.evaluate(()=>location.search==='?entity=league~demo-league')};});
await scenario('manual-selection-dirty-edits-survive-late-team-hydration',{},async(p,{dialogs})=>{await p.waitForFunction(()=>document.querySelector('select[aria-label="Entity"]')?.value==='club~demo-owner');await p.getByRole('button',{name:'Brand & hero',exact:true}).click();await p.getByLabel('Headline',{exact:true}).waitFor();await p.getByLabel('Entity',{exact:true}).selectOption('league~demo-league');await p.getByLabel('Headline',{exact:true}).fill('Unsaved synthetic headline before hydration');await p.getByText('Unsaved changes',{exact:true}).waitFor();await p.evaluate(team=>window.testTeam({activeTeam:team}),active);await settled(p);await p.waitForFunction(()=>document.querySelector('select[aria-label="Entity"]')?.value==='league~demo-league');await p.getByLabel('Headline',{exact:true}).waitFor();const value=await p.getByLabel('Headline',{exact:true}).inputValue();assert.equal(value,'Unsaved synthetic headline before hydration');assert.deepEqual(dialogs,[]);result.manualHydrationPreserved={dirtyHeadlineRetained:true,confirmationCount:0,selected:'league~demo-league'};await p.screenshot({path:path.join(output,'manual-selection-after-hydration.png')});});
await scenario('inventory-before-team-transient-missing-club-recovers',{uid:'demo-admin'},async p=>{await p.getByRole('alert').filter({hasText:'selected context has no manageable'}).waitFor();assert(await p.getByText('Checking access…',{exact:true}).count());assert.equal(await p.getByText('Private preview · upgrade to publish',{exact:true}).count(),0);await p.evaluate(team=>window.testTeam({activeTeam:team}),active);await settled(p);await p.waitForFunction(()=>document.querySelector('select[aria-label="Entity"]')?.value==='team~demo-hawks');await p.getByRole('button',{name:'Design',exact:true}).waitFor();assert.equal(await p.getByRole('alert').count(),0);});
await scenario('team-before-inventory-selects-authorized-team',{uid:'demo-admin',hold:true},async(p,{release})=>{await p.waitForFunction(()=>typeof window.testTeam==='function');await p.evaluate(team=>window.testTeam({activeTeam:team}),active);await settled(p,false);release();await p.waitForFunction(()=>document.querySelector('select[aria-label="Entity"]')?.value==='team~demo-hawks');await p.getByRole('button',{name:'Design',exact:true}).waitFor();assert.equal(await p.getByRole('alert').count(),0);});
await scenario('unavailable-explicit-query-does-not-bypass-access-and-manual-choice-recovers',{uid:'demo-admin',query:'?entity=team~missing',team:active},async p=>{await p.getByRole('alert').filter({hasText:'selected context has no manageable'}).waitFor();assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'');await p.getByLabel('Entity',{exact:true}).selectOption('team~demo-hawks');await p.getByRole('button',{name:'Design',exact:true}).waitFor();assert.equal(await p.getByRole('alert').count(),0);});
await scenario('actual-empty-nonadmin-inventory-stays-denied',{uid:'demo-outsider',team:active},async p=>{await p.getByRole('alert').filter({hasText:'No entities are available'}).waitFor();assert.equal(await p.getByLabel('Entity',{exact:true}).isDisabled(),true);assert.equal(await p.getByRole('button',{name:'Design',exact:true}).count(),0);});

await scenario('automatic-dirty-page-survives-hydration',{},async(p,{dialogs})=>{
 await p.getByRole('button',{name:'Brand & hero',exact:true}).click();await p.getByLabel('Headline',{exact:true}).fill('Automatic page unsaved marker');
 await p.evaluate(team=>window.testTeam({activeTeam:team}),active);await settled(p);
 assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'club~demo-owner');assert.equal(await p.getByLabel('Headline',{exact:true}).inputValue(),'Automatic page unsaved marker');assert.deepEqual(dialogs,[]);
});
await scenario('manual-clean-choice-survives-hydration',{},async p=>{
 await p.getByRole('button',{name:'Design',exact:true}).waitFor();await p.getByLabel('Entity',{exact:true}).selectOption('league~demo-league');await p.getByRole('button',{name:'Design',exact:true}).waitFor();
 await p.evaluate(team=>window.testTeam({activeTeam:team}),active);await settled(p);assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'league~demo-league');
});
await scenario('explicit-unavailable-query-never-falls-back-after-hydration',{query:'?entity=team~missing'},async p=>{
 await p.getByRole('alert').filter({hasText:'selected context has no manageable'}).waitFor();await p.evaluate(team=>window.testTeam({activeTeam:team}),active);await settled(p);
 assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'');assert.equal(new URL(p.url()).searchParams.get('entity'),'team~missing');assert.equal(await p.getByRole('button',{name:'Design',exact:true}).count(),0);
});
await scenario('deliberate-team-switch-cancel-preserves-dirty-then-accept-replaces',{query:'?entity=league~demo-league'},async(p,{dialogs,acceptDialogs})=>{
 await p.getByRole('button',{name:'Brand & hero',exact:true}).click();await p.getByLabel('Headline',{exact:true}).fill('Guarded marker');
 assert.equal(await p.evaluate(team=>window.testChooseTeam(team),active),false);await settled(p);assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'league~demo-league');assert.equal(await p.getByLabel('Headline',{exact:true}).inputValue(),'Guarded marker');assert.equal(dialogs.length,1);
 acceptDialogs(true);assert.equal(await p.evaluate(team=>window.testChooseTeam(team),active),true);await settled(p);await p.getByLabel('Headline',{exact:true}).waitFor();assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'team~demo-hawks');assert.notEqual(await p.getByLabel('Headline',{exact:true}).inputValue(),'Guarded marker');assert.equal(dialogs.length,2);
});
await scenario('direct-entity-menu-switch-cancel-then-accept',{query:'?entity=league~demo-league'},async(p,{dialogs,acceptDialogs})=>{
 await p.getByRole('button',{name:'Brand & hero',exact:true}).click();await p.getByLabel('Headline',{exact:true}).fill('Menu guarded marker');await p.getByLabel('Entity',{exact:true}).selectOption('team~demo-hawks');await settled(p);assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'league~demo-league');assert.equal(await p.getByLabel('Headline',{exact:true}).inputValue(),'Menu guarded marker');
 acceptDialogs(true);await p.getByLabel('Entity',{exact:true}).selectOption('team~demo-hawks');await settled(p);assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'team~demo-hawks');assert.equal(dialogs.length,2);
});
await scenario('approved-targetless-navigation-cannot-unlock-hydration',{query:'?entity=league~demo-league'},async(p,{acceptDialogs})=>{
 await p.getByRole('button',{name:'Brand & hero',exact:true}).click();await p.getByLabel('Headline',{exact:true}).fill('Targetless marker');acceptDialogs(true);assert.equal(await p.evaluate(()=>window.testSwitch()),true);
 await p.evaluate(team=>window.testTeam({activeTeam:team}),active);await settled(p);assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'league~demo-league');assert.equal(await p.getByLabel('Headline',{exact:true}).inputValue(),'Targetless marker');
});
await scenario('approved-unauthorized-target-remains-unselected',{query:'?entity=league~demo-league'},async p=>{
 await p.getByRole('button',{name:'Design',exact:true}).waitFor();assert.equal(await p.evaluate(()=>window.testChooseTeam({id:'not-authorized',type:'adult'})),true);await settled(p);assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'');assert.equal(await p.getByRole('button',{name:'Design',exact:true}).count(),0);assert.equal(await p.getByText('Checking access…',{exact:true}).count(),1);
});
await scenario('approved-program-target-before-inventory-remembers-exact-id',{query:'?entity=league~demo-league',hold:true},async(p,{release})=>{
 await p.getByLabel('Entity',{exact:true}).waitFor();await settled(p,false);assert.equal(await p.evaluate(()=>window.testSwitch('demo-program')),true);await settled(p,false);release();await p.waitForFunction(()=>document.querySelector('select[aria-label="Entity"]')?.value==='team~demo-program');await p.getByRole('button',{name:'Design',exact:true}).waitFor();
});
await scenario('approved-club-hub-before-inventory-retains-intent',{query:'?entity=league~demo-league',hold:true},async(p,{release})=>{
 await p.getByLabel('Entity',{exact:true}).waitFor();await settled(p,false);assert.equal(await p.evaluate(()=>window.testSwitch(null)),true);await settled(p,false);release();await p.waitForFunction(()=>document.querySelector('select[aria-label="Entity"]')?.value==='club~demo-owner');await p.getByRole('button',{name:'Design',exact:true}).waitFor();
});
await scenario('approved-school-hub-before-inventory-retains-intent',{query:'?entity=league~demo-league',hold:true,schoolMode:true,teams:[{id:'demo-school',type:'school'}]},async(p,{release})=>{
 await p.getByLabel('Entity',{exact:true}).waitFor();await settled(p,false);assert.equal(await p.evaluate(()=>window.testSwitch(null)),true);await settled(p,false);release();await p.waitForFunction(()=>document.querySelector('select[aria-label="Entity"]')?.value==='school~demo-school');await p.getByRole('button',{name:'Design',exact:true}).waitFor();
});
await scenario('query-change-invalidates-approved-event-microtask',{query:'?entity=league~demo-league'},async p=>{
 await p.getByRole('button',{name:'Design',exact:true}).waitFor();await p.evaluate(()=>{window.testSwitch('demo-hawks');window.testQuery('?entity=team~missing')});await settled(p);await p.getByRole('alert').filter({hasText:'selected context has no manageable'}).waitFor();assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'');assert.equal(new URL(p.url()).searchParams.get('entity'),'team~missing');
});
await scenario('account-change-invalidates-approved-event-microtask',{query:'?entity=league~demo-league'},async p=>{
 await p.getByRole('button',{name:'Design',exact:true}).waitFor();await p.evaluate(()=>{window.testSwitch('demo-hawks');window.testTeam({firebaseUser:{uid:'demo-outsider'}})});await settled(p);await p.getByRole('alert').filter({hasText:'No entities are available'}).waitFor();assert.equal(await p.getByRole('button',{name:'Design',exact:true}).count(),0);assert.equal(await p.getByLabel('Entity',{exact:true}).isDisabled(),true);
});
await scenario('account-change-rejects-late-old-page-response',{query:'?entity=club~demo-owner'},async(p,{holdPage})=>{
 await p.getByRole('button',{name:'Design',exact:true}).waitFor();const held=holdPage('team~demo-hawks');await p.getByLabel('Entity',{exact:true}).selectOption('team~demo-hawks');await held.arrived;await p.evaluate(()=>window.testTeam({firebaseUser:{uid:'demo-admin'}}));await p.getByRole('alert').filter({hasText:'selected context has no manageable'}).waitFor();held.release();await settled(p);assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'');assert.equal(await p.getByRole('button',{name:'Design',exact:true}).count(),0);await p.getByLabel('Entity',{exact:true}).selectOption('team~demo-program');await p.getByRole('button',{name:'Design',exact:true}).waitFor();assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'team~demo-program');
});
await scenario('explicit-query-change-loads-only-new-authorized-context',{query:'?entity=league~demo-league'},async p=>{
 await p.getByRole('button',{name:'Design',exact:true}).waitFor();await p.evaluate(()=>window.testQuery('?entity=school~demo-school'));await settled(p);await p.getByRole('button',{name:'Design',exact:true}).waitFor();assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'school~demo-school');
});

await scenario('empty-context-stops-loading-without-choosing-first-entity',{bareScope:true},async p=>{
 await p.getByRole('status').filter({hasText:'Choose a page from Editing'}).waitFor();assert.equal(await p.getByLabel('Entity',{exact:true}).inputValue(),'');assert.equal(await p.getByText('Loading your page…',{exact:true}).count(),0);assert.equal(await p.getByRole('button',{name:'Design',exact:true}).count(),0);await p.getByLabel('Entity',{exact:true}).selectOption('team~demo-hawks');await p.getByRole('button',{name:'Design',exact:true}).waitFor();
});
await scenario('workspace-team-is-locked',{team:active,query:'?entity=team~demo-hawks'},async p=>{
 await p.getByRole('heading',{name:'Design',exact:true}).waitFor();
 assert.equal(await p.getByLabel('Entity',{exact:true}).count(),0);
 await p.evaluate(()=>window.testQuery('?entity=team~demo-program'));
 await p.getByRole('link',{name:'Open current landing page'}).waitFor();
 assert.equal(await p.getByRole('button',{name:'Save draft',exact:true}).count(),0);
 await p.evaluate(()=>window.testTeam({activeTeam:{id:'demo-program',schoolId:'demo-school'}}));
 await p.getByRole('heading',{name:'Design',exact:true}).waitFor();
 assert.equal(await p.getByLabel('Entity',{exact:true}).count(),0);
});
await scenario('workspace-league-link',{team:active,query:'?entity=league~demo-league'},async p=>{
 await p.getByRole('heading',{name:'Design',exact:true}).waitFor();
 assert.equal(await p.getByLabel('Entity',{exact:true}).count(),0);
});
await scenario('workspace-phone-editing-space',{team:active,query:'?entity=team~demo-hawks'},async p=>{
 const section = p.getByLabel('Editor section',{exact:true});
 for (const [width,height] of [[375,667],[844,390]]) {
   await p.setViewportSize({width,height});
   await p.getByRole('link',{name:'Back to dashboard'}).waitFor();
   await section.selectOption('Brand & hero');
   const drawer = p.getByRole('complementary',{name:'Page editing drawer'});
   const bounds = await drawer.boundingBox();
   assert(bounds.height > height * 0.65, 'most of the viewport is available for editing');
   await p.getByLabel('Headline',{exact:true}).fill('Phone workspace draft');
   await drawer.evaluate(el=>el.scrollTop=el.scrollHeight);
   assert(await drawer.evaluate(el=>el.scrollTop)>0);
 }
 await p.setViewportSize({width:1440,height:1000});
 await p.getByRole('heading',{name:'Brand, cover and headline',exact:true}).waitFor();
 assert.equal(await p.getByLabel('Headline',{exact:true}).inputValue(),'Phone workspace draft');
});
await scenario('workspace-hide-recovery',{team:active,query:'?entity=team~demo-hawks'},async(p,{acceptDialogs})=>{
 await p.setViewportSize({width:320,height:667});
 const picker=p.getByLabel('Editor section',{exact:true});
 await picker.selectOption('Brand & hero');
 await p.getByLabel('Headline',{exact:true}).fill('Keep this local edit');
 acceptDialogs(true);
 await p.reload();
 await p.getByRole('button',{name:'Hide',exact:true}).click();
 await p.reload();
 await picker.selectOption('Page settings');
 assert.equal(await p.getByRole('button',{name:/Review local edits/}).count(),0);
 await p.getByRole('button',{name:'Recover local edits'}).click();
 await picker.selectOption('Brand & hero');
 assert.equal(await p.getByLabel('Headline',{exact:true}).inputValue(),'Keep this local edit');
 const buttons=p.locator('header').getByRole('button');
 for(const b of await buttons.all()){
   if(!await b.isVisible())continue;
   assert(await b.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth),'toolbar label fits');
 }
});
await scenario('workspace-edit-from-section-list',{team:active,query:'?entity=team~demo-hawks'},async p=>{
 const picker=p.getByLabel('Editor section',{exact:true});
 await picker.selectOption('Sections');
 await p.getByRole('button',{name:'Edit about',exact:true}).click();
 assert.equal(await picker.inputValue(),'About');
 const heading=p.getByLabel('About heading',{exact:true});
 await heading.fill('Our basketball program');
 await p.frameLocator('iframe').getByRole('heading',{name:'Our basketball program',exact:true}).first().waitFor();
 await picker.selectOption('Design');
 await picker.selectOption('About');
 assert.equal(await heading.inputValue(),'Our basketball program');
});
await scenario('workspace-preview-after-mobile-edits',{team:active,query:'?entity=team~demo-hawks'},async p=>{
 await p.setViewportSize({width:390,height:800});
 await p.getByLabel('Editor section',{exact:true}).selectOption('Brand & hero');
 const field=p.getByLabel('Headline',{exact:true});
 await field.fill('Mobile practice starts Monday');
 await p.getByRole('button',{name:'Preview page',exact:true}).click();
 await p.frameLocator('iframe').getByText('Mobile practice starts Monday',{exact:true}).first().waitFor();
 await p.getByRole('button',{name:'Edit page',exact:true}).click();
 assert.equal(await field.inputValue(),'Mobile practice starts Monday');
});
await scenario('workspace-readable-custom-menu',{team:active,query:'?entity=team~demo-hawks'},async p=>{
 const picker=p.getByLabel('Editor section',{exact:true});
 await picker.selectOption('Header & menu');
 await p.getByRole('button',{name:'+ Add menu link',exact:true}).click();
 const label=p.getByLabel('Menu label',{exact:true}).last();
 await label.fill('Hnrew');
 await label.press('Tab');
 const target=p.getByLabel('Menu destination',{exact:true}).last();
 assert.equal(await target.inputValue(),'#section-Hnrew');
 await label.fill('Club news');
 await label.press('Tab');
 assert.equal(await target.inputValue(),'#section-Club-news');
 const frame=p.frameLocator('iframe');
 await frame.locator('section[id="section-Club-news"]').waitFor();
 assert(await frame.locator('a[href="#section-Club-news"]').count());
});
await scenario('workspace-hosted-tournament',{team:active,query:'?entity=tournament~demo-hawks~demo-tournament'},async p=>{
 await p.getByText('Editing River City Invitational',{exact:true}).waitFor();
 assert.equal(await p.getByLabel('Entity',{exact:true}).count(),0);
});
await scenario('workspace-tournament-other-host',{team:active,query:'?entity=tournament~other~event'},async p=>{
 await p.getByRole('link',{name:'Open current landing page'}).waitFor();
 assert.equal(await p.getByRole('button',{name:'Publish',exact:true}).count(),0);
});
assert(!result.requests.some(r=>r.case.startsWith('workspace-') && r.path.endsWith('/entities')));
assert.deepEqual(result.errors,[]);assert.deepEqual(result.mutations,[]);result.status='FIXED_LIFECYCLE_REGRESSIONS_PASSED';
}catch(e){result.status='HARNESS_FAILED';result.failure=String(e.stack).slice(0,3000);process.exitCode=1}finally{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));result.ownedBrowserAndServerClosed=true;await fs.writeFile(path.join(output,'context-lifecycle-results.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));}
