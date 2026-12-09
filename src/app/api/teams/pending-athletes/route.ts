import {NextRequest,NextResponse} from 'next/server';
import {pendingCoachInviteMatches,pendingParentInviteMatches} from '@/lib/pending-athlete-signups';
import {getAuth} from 'firebase-admin/auth';
import {verifyFirebaseToken} from '@/lib/api-auth';
import {adminDb} from '@/lib/firebase-admin';
import {getTeamAuthority} from '@/lib/server-team-access';
import {enforceUserRateLimit,readJsonBodyWithLimit,RequestBodyError} from '@/lib/server-request-guards';
import {getResend} from '@/lib/server-resend-client';
import {isApprovedLocalMailSink} from '@/lib/server-outbound-provider-policy';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req:NextRequest) {
  const auth=await verifyFirebaseToken(req);
  if(auth instanceof NextResponse)return auth;
  try {
    const {teamId,action,uid}=await readJsonBodyWithLimit<Record<string,unknown>>(req,2000);
    if(typeof teamId!=='string'||!/^[-\w]{1,200}$/.test(teamId)||!['list','remind'].includes(String(action)))return reply({error:'Invalid request.'},400);
    const scope=await getTeamAuthority(teamId,auth.uid,auth.role);
    if(!scope?.isStaff||scope.teamData.isArchived||scope.teamData.isActive===false)return reply({error:'Active team staff access required.'},403);
    if(req.headers.get('x-squad-season') && req.headers.get('x-squad-season')!==scope.season.seasonId)return reply({rows:[]},action==='list'?200:409);
    const signups=adminDb.collection('pendingAthleteRosters/'+teamId+'/seasons/'+scope.season.seasonId+'/signups');
    const members=scope.season.collection('members');
    const lookup=async(d:FirebaseFirestore.DocumentSnapshot)=>{
      if(!d.exists||!(d.get('expiresAt')?.toMillis()>Date.now()))return null;
      const [profile,direct,linked]=await Promise.all([adminDb.doc('users/'+d.id).get(),members.doc(d.id).get(),members.where('userId','==',d.id).limit(1).get()]);
      if(direct.exists||!linked.empty)return null;
      const coachId=/^\/invitation\/([a-f0-9]{48})$/.exec(String(d.get('invitation')||''))?.[1];
      const parent=profile.get('role')==='parent';
      if(!parent && (coachId ? profile.get('role')!=='coach' : !['adult_player','youth_player'].includes(profile.get('role'))))return null;
      let account;
      try { account=await getAuth().getUser(d.id); } catch(e){if((e as {code?:string}).code==='auth/user-not-found')return null;throw e;}
      if(account.disabled||!account.email)return null;
      if(coachId && !(parent?pendingParentInviteMatches:pendingCoachInviteMatches)((await adminDb.doc((parent?'team_invitations/':'coachInvitations/')+coachId).get()).data(),teamId,scope.season.seasonId,account.email))return null;
      return {parent,coach:!parent&&!!coachId,uid:d.id,name:String(profile.get('fullName')||profile.get('name')||'Athlete'),verified:account.emailVerified,email:account.email};
    };
    if(action==='list'){
      const records=await signups.where('expiresAt','>',new Date()).get();
      const rows=[];
      for(let offset=0;offset<records.size;offset+=20){
        for(const row of await Promise.all(records.docs.slice(offset,offset+20).map(lookup)))if(row)rows.push({...(row.parent?{role:'parent'}:row.coach?{role:'coach'}:{}),uid:row.uid,name:row.name,verified:row.verified});
      }
      return reply({rows});
    }
    if(typeof uid!=='string'||!/^[-\w]{1,128}$/.test(uid))return reply({error:'Invalid athlete.'},400);
    const row=await lookup(await signups.doc(uid).get());
    if(!row||row.verified)return reply({error:'This person no longer needs a verification reminder.'},409);
    const limited=await enforceUserRateLimit(auth.uid,'coach-verification-reminders',20,86400000)||await enforceUserRateLimit(uid,'athlete-verification-reminder',1,86400000);
    if(limited)return limited;
    if(!isApprovedLocalMailSink()){
      const {error}=await getResend().emails.send({from:'The Squad Pro <noreply@thesquad.pro>',to:[row.email],subject:'Reminder to verify your email for The Squad',text:'Your team coach sent a reminder to finish your existing signup. Open The Squad, sign in to your existing account and choose Resend Verification if needed. After verifying, reopen your team invitation and finish joining your team. If you did not request to join, you can ignore this email.'});
      if(error)return reply({error:'The email provider could not accept the reminder.'},502);
    }
    return reply({ok:true});
  }catch(e){return reply({error:'Unable to complete the roster request.'},e instanceof RequestBodyError?e.status:503);}
}
