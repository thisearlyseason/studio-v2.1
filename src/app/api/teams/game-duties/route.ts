import {NextRequest,NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
import {adminDb} from '@/lib/firebase-admin';
import {verifyFirebaseToken} from '@/lib/api-auth';
import {checkSeasonWrite,getSeasonAuthority,SeasonClosed} from '@/lib/server-season-access';
import {readJsonBodyWithLimit,RequestBodyError,enforceUserRateLimit} from '@/lib/server-request-guards';
import {delegatedRole} from '@/lib/server-team-roles';
import {applyDuty,dutyClock,gameStillOpen,rosterChoices} from '@/lib/game-duties';

const fail=(error:string,status:number)=>NextResponse.json({error},{status});
const valid=(id:unknown):id is string=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,200}$/.test(id);
class Conflict extends Error {}
export async function POST(req:NextRequest) {
  try {
    const auth=await verifyFirebaseToken(req);
    if(auth instanceof NextResponse) return auth;
    const limited=await enforceUserRateLimit(auth.uid,'game-duties',180,3600000);
    if(limited) return limited;
    const b=await readJsonBodyWithLimit<Record<string,any>>(req,80000);
    if(!valid(b.teamId)) return fail('Choose a valid squad.',400);
    const access=await getSeasonAuthority(b.teamId,auth.uid,auth.role,req.headers,true,auth);
    if(!access || (!access.isStaff && !await delegatedRole(access,auth.uid,'volunteers'))) return fail('Staff access to an editable season is required.',403);
    if(!access.isSuperAdmin && access.teamData.isPro!==true) return fail('The Volunteer Hub requires a Pro squad.',403);
    const memberRows=(await access.collection('members').get()).docs.map(d=>({...d.data(),id:d.id}));
    const choices=rosterChoices(memberRows,access.teamData.ownerUserId);
    const unnamed=choices.filter(c=>c.name.startsWith('Guardian of ') || c.name==='Team owner').filter(c=>valid(c.id));
    for(let i=0;i<unnamed.length;i+=100){
      const group=unnamed.slice(i,i+100);
      const users=await adminDb.getAll(...group.map(c=>adminDb.collection('users').doc(c.id)));
      users.forEach((u,j)=>{const name=u.get('name') || u.get('displayName');if(typeof name==='string' && name.trim()){group[j].label=name+' · '+group[j].label;group[j].name=name;}});
    }
    if(b.action==='choices') return NextResponse.json({choices});
    const rows=b.games;
    if(!['add','edit'].includes(b.action) || typeof b.title!=='string' || !b.title.trim() || b.title.trim().length>100 || !Array.isArray(rows) || !rows.length || rows.length>400 || rows.some(r=>!r || !valid(r.id)) || new Set(rows.map(r=>r.id)).size!==rows.length) return fail('Check the duty name and selected games (up to 400).',400);
    if(b.action==='edit' && (rows.length!==1 || !valid(b.dutyId) || !(b.prior===null || typeof b.prior==='string'))) return fail('Choose one existing duty.',400);
    let clock;try {clock=dutyClock(String(b.zone));}catch{return fail('Invalid time zone.',400);}
    const {day,time}=clock;
    const owners=rows.map(r=>{
      if(r.person==='open') return {id:null,name:null};
      if(r.person==='guest' && typeof r.name==='string' && r.name.trim() && r.name.trim().length<=100) return {id:'guest-'+randomUUID(),name:r.name.trim()};
      const m=choices.find(c=>'member:'+c.id===r.person);
      if(m) return {id:m.id,name:m.name};
      throw new Conflict('Choose an active team member or enter a volunteer name.');
    });
    const changed=await adminDb.runTransaction(async tx=>{
      await checkSeasonWrite(tx,access);
      if(!access.isStaff && !await delegatedRole(access,auth.uid,'volunteers',tx))throw new Conflict('Volunteer Manager access was removed.');
      const snaps=await tx.getAll(...rows.map(r=>access.collection('events').doc(r.id)));
      let count=0;
      snaps.forEach((snap,i)=>{
        const data=snap.data();
        if(!data || !gameStillOpen(data.isHome==null && rows[i].confirmHome===true && b.action==='add'?{...data,isHome:true}:data,day,time)) throw new Conflict('A selected game is no longer an upcoming home game. Refresh and try again.');
        const before=data.assignments || [];
        let after;try {after=applyDuty(before,b.title.trim(),owners[i],randomUUID(),b.action==='edit'?{id:b.dutyId,prior:b.prior}:undefined);}catch(e){throw new Conflict((e as Error).message);}
        if(after!==before){tx.update(snap.ref,{assignments:after,...(data.isHome==null?{isHome:true}:{})});count++;}
      });
      return count;
    });
    return NextResponse.json({changed,skipped:rows.length-changed});
  }catch(e){
    if(e instanceof Conflict || e instanceof SeasonClosed) return fail(e.message,409);
    if(e instanceof RequestBodyError) return fail(e.message,e.status);
    console.error('Game duty update failed',e);return fail('Could not update game duties. Please try again.',500);
  }
}
