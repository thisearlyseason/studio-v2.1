import {NextRequest,NextResponse} from 'next/server';
import {getAdminAuth,adminDb} from '@/lib/firebase-admin';
import {verifyFirebaseToken} from '@/lib/api-auth';
import {getSeasonAuthority,checkSeasonWrite,seasonGameTrackingRef} from '@/lib/server-season-access';
import {grantsFor,delegatedRole} from '@/lib/server-team-roles';
import {eligibleAdult,parentRow,validTeamRole,teamRoles} from '@/lib/team-roles';
import {hasStaffRole} from '@/lib/staff-position';
import {readJsonBodyWithLimit,RequestBodyError} from '@/lib/bounded-json';
const isCoach=(row:Record<string,unknown>|undefined)=>!!row&&/^(coach|head coach|assistant coach)$/i.test(String(row.position||row.role||''));
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const id=(v:unknown):v is string=>typeof v==='string'&&/^[\w-]{1,160}$/.test(v);
export async function POST(req:NextRequest){
 const auth=await verifyFirebaseToken(req);if(auth instanceof NextResponse)return auth;
 try{
 const b=await readJsonBodyWithLimit<Record<string,unknown>>(req,4096);if(!id(b.teamId))return reply({error:'Select a team.'},400);
 const s=await getSeasonAuthority(b.teamId,auth.uid,auth.role,req.headers,true,auth);
 if(!s||s.status!=='current'||s.teamData.isArchived||s.teamData.isActive===false)return reply({error:'Open an active team and current season.'},403);
 const grants=grantsFor(b.teamId,s.seasonId),members=s.collection('members');
 if(b.action==='mine'){const g=await grants.doc(auth.uid).get();return reply({roles:s.member&&parentRow(s.member.data)&&s.member.ref.id===g.get('memberId')?g.get('roles')||{}:{}})}
 if(b.action==='dues'||b.action==='remind'){
 if(!s.isStaff&&!await delegatedRole(s,auth.uid,'payments'))return reply({error:'Payment Manager access required.'},403);
 if(b.action==='dues'){
 const q=await s.collection('householdPayments').get();
 return reply({items:q.docs.map(d=>({id:d.id,child:String(d.get('childName')||'Athlete'),description:String(d.get('description')||'Team dues'),amount:d.get('amount'),status:d.get('status')}))});
 }
 if(!id(b.paymentId))return reply({error:'Select a payment.'},400);
 const payment=s.collection('householdPayments').doc(b.paymentId);
 return await adminDb.runTransaction(async tx=>{
 await checkSeasonWrite(tx,s);if(!s.isStaff&&!await delegatedRole(s,auth.uid,'payments',tx))return reply({error:'Payment Manager access changed.'},403);
 const charge=await tx.get(payment);if(!charge.exists||!id(charge.get('parentId'))||charge.get('status')==='paid')return reply({error:'Select an outstanding payment.'},409);
 const ref=s.collection('alerts').doc('dues_'+payment.id+'_'+new Date().toISOString().slice(0,10));
 if(!(await tx.get(ref)).exists)tx.create(ref,{title:'Team dues reminder',message:'Open Family payments to review your outstanding team dues.',audience:'parents',targetUserId:charge.get('parentId'),createdAt:new Date().toISOString(),createdBy:auth.uid});
 return reply({ok:true});
 });
 }
 if(b.action==='summary'){
 if(!s.member&&!s.isStaff)return reply({error:'Membership required.'},403);
 if(!['equipment','fundraising','scores'].includes(String(b.area)))return reply({error:'Unknown summary.'},400);
 if(b.area==='scores'){const q=await seasonGameTrackingRef(b.teamId,s.seasonId).collection('sheets').where('finished','==',true).get();return reply({items:q.docs.map(d=>({id:d.id,name:String(d.get('opponent')||'Game'),detail:String(d.get('score')||0)+' – '+String(d.get('opponentScore')||0),stats:(d.get('counters')||[]).map((c:{id:string;name:string})=>({name:c.name,total:Object.values(d.get('rows')||{}).reduce<number>((n,row)=>n+(Number((row as Record<string,unknown>)[c.id])||0),0)}))}))});}
 const equipment=b.area==='equipment',q=await s.collection(equipment?'equipment':'fundraising').get();
 return reply({items:q.docs.map(d=>({id:d.id,name:String(d.get('name')||d.get('title')||'Untitled'),detail:equipment?String(d.get('availableQuantity')||0)+' available':String(d.get('currentAmount')||0)+' raised'}))});
 }
 if(!s.isOwner&&!isCoach(s.member?.data))return reply({error:'Team coach access required.'},403);
 if(b.action==='list'){
 const [m,g,games]=await Promise.all([members.get(),grants.get(),seasonGameTrackingRef(b.teamId,s.seasonId).collection('sheets').get()]);
 const byUid=new Map(g.docs.map(d=>[d.id,d.data()]));return reply({owner:s.isOwner,rows:m.docs.flatMap(d=>{const row=d.data(),uid=row.userId,grant=byUid.get(uid);
 if(!uid||uid===s.teamData.ownerUserId||row.isDeleted||row.status==='removed'||!parentRow(row)&&!(grant?.promotedParent&&hasStaffRole(row)))return [];
 return [{id:d.id,name:row.name||'Team member',promoted:!!grant?.promotedParent&&hasStaffRole(row),roles:grant?.memberId===d.id?grant.roles||{}:{},games:games.docs.filter(x=>!x.get('finished')&&(x.get('scorekeeper')===uid||x.get('statskeeper')===uid)).map(x=>({id:x.id,name:x.get('opponent')||x.id}))}];})});
 }
 const role=b.role,memberId=b.memberId,enabled=b.enabled,action=b.action;
 if(!id(memberId)||typeof enabled!=='boolean'||!(action==='grant'&&validTeamRole(role)||action==='coach'&&s.isOwner))return reply({error:'Assignment not permitted.'},403);
 const ref=members.doc(memberId),old=await ref.get(),uid=old.get('userId');if(!id(uid)||uid===s.teamData.ownerUserId)return reply({error:'Choose an active parent account.'},400);
 const account=await getAdminAuth().getUser(uid);
 if(enabled&&(!account.emailVerified||account.disabled))return reply({error:'The member must finish email verification.'},409);
 const grant=grants.doc(uid),profile=adminDb.collection('users').doc(uid);
 return await adminDb.runTransaction(async tx=>{
 await checkSeasonWrite(tx,s);
 const [memberDoc,g,u,team,actor]=await Promise.all([tx.get(ref),tx.get(grant),tx.get(profile),tx.get(s.stableTeamRef),s.member?tx.get(s.member.ref):null]);
 const owner=team.get('ownerUserId')===auth.uid;
 if(!owner && (!actor||actor.get('status')==='removed'||actor.get('isDeleted')||!isCoach(actor.data())))return reply({error:'Coach permission changed.'},403);
 if(action==='coach'&&!owner)return reply({error:'Team owner access required.'},403);
 const m=memberDoc.data();if(!m||m.userId!==uid||m.isDeleted||m.status==='removed'||(enabled&&!eligibleAdult(u.data(),m)))return reply({error:'Choose an active adult member.'},409);
 if(action==='grant'){
 if(!validTeamRole(role)||!parentRow(m)||hasStaffRole(m))return reply({error:'Choose an active parent.'},409);
 tx.set(grant,{memberId,roles:{[role]:enabled}},{merge:true});
 }else{
 if(enabled? !parentRow(m)||hasStaffRole(m):!g.get('promotedParent')||!hasStaffRole(m)||g.get('memberId')!==memberId)return reply({error:'Role has changed. Refresh the directory.'},409);
 const changes=enabled?{role:'Staff',position:'Coach',enrollmentRole:null}:{role:'Member',position:'Parent',enrollmentRole:'parent'};
 tx.update(ref,changes);
 tx.set(profile.collection('teamMemberships').doc(s.stableTeamRef.id),{...changes,teamId:s.stableTeamRef.id,status:'active',isDeleted:false},{merge:true});
 tx.set(grant,{memberId,promotedParent:enabled,roles:Object.fromEntries(Object.keys(teamRoles).map(k=>[k,false]))},{merge:true});
 }
 tx.create(grant.collection('history').doc(),{actor:auth.uid,memberId,action,role:action==='coach'?'coach':role,enabled,at:new Date()});return reply({ok:true});
 });
 }catch(e){return reply({error:e instanceof RequestBodyError?e.message:'Could not complete the team role request.'},e instanceof RequestBodyError?e.status:503)}
}
