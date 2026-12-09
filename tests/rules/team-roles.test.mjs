import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,deleteDoc} from 'firebase/firestore';

test('an equipment grant is team-specific, cannot be self-assigned, and stops authorizing writes on removal',async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-team-role-grants',firestore:{rules:readFileSync('firestore.rules','utf8')}});
 try {
 const grant='teamRoleAssignments/a/seasons/original/grants/p';
 const admin=(fn)=>env.withSecurityRulesDisabled(ctx=>fn(ctx.firestore()));
 await admin(async db=>{await setDoc(doc(db,'users/p'),{role:'parent'});for(const team of ['a','b']){
 await setDoc(doc(db,'teams/'+team),{ownerUserId:'owner',isPro:true});
 await setDoc(doc(db,'teams/'+team+'/members/p'),{userId:'p',role:'Member',position:'Parent'});
 }await setDoc(doc(db,'players/child'),{parentId:'p',userId:'child'});});
 const db=env.authenticatedContext('p',{email_verified:true}).firestore();
 const write=path=>setDoc(doc(db,path),{name:'Test'});
 const value={memberId:'p',roles:{equipment:true}};
 await assertFails(setDoc(doc(db,grant),value));
 await assertFails(write('teams/a/equipment/item'));
 await admin(db=>setDoc(doc(db,grant),value));
 await assertSucceeds(write('teams/a/equipment/item'));
 await assertFails(write('teams/b/equipment/item'));
 await assertFails(write('teams/a/volunteers/shift'));
 await assertFails(write('players/child/stats/points'));
 await admin(db=>deleteDoc(doc(db,grant)));
 await assertFails(write('teams/a/equipment/item'));
 }finally{await env.cleanup();}
});
