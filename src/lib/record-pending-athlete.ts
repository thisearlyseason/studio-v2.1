import { adminDb } from '@/lib/firebase-admin';
import { currentSeasonWorkspace } from '@/lib/server-current-season';
import { pendingAthleteCode, pendingCoachInviteMatches, pendingParentInviteMatches } from '@/lib/pending-athlete-signups';

export async function recordPendingAthlete(uid: string, path: string) {
  const coachId = /^\/invitation\/([a-f0-9]{48})$/.exec(path)?.[1];
  if (coachId) {
    const profile=await adminDb.doc('users/'+uid).get();
    const parent=profile.get('role')==='parent';
    if(!parent && profile.get('role')!=='coach')return;
    const invite=(await adminDb.doc((parent?'team_invitations/':'coachInvitations/')+coachId).get()).data();
    if(!invite || typeof invite.teamId!=='string')return;
    const season=await currentSeasonWorkspace(invite.teamId);
    if(!(parent?pendingParentInviteMatches:pendingCoachInviteMatches)(invite,invite.teamId,season.seasonId,String(profile.get('email')||'')))return;
    await adminDb.doc('pendingAthleteRosters/'+invite.teamId+'/seasons/'+season.seasonId+'/signups/'+uid)
      .set({expiresAt:new Date(invite.expiresAt),invitation:path});
    return;
  }
  const hint = pendingAthleteCode(path);
  if (!hint) return;
  const [profile, ...matches] = await Promise.all([adminDb.doc('users/'+uid).get(),
    ...['code','teamCode','inviteCode'].map(k=>adminDb.collection('teams').where(k,'==',hint.code).limit(2).get())] as const);
  if (!['adult_player','youth_player','parent'].includes(profile.get('role'))) return;
  const teams = new Map(matches.flatMap(q=>q.docs.map(d=>[d.id,d] as const)));
  if (teams.size !== 1) return;
  const team = [...teams.values()][0];
  if ((hint.teamId && team.id !== hint.teamId) || team.get('isArchived') || team.get('isActive')===false || team.get('rapidJoinEnabled')===false) return;
  const season = await currentSeasonWorkspace(team.id);
  await adminDb.doc('pendingAthleteRosters/'+team.id+'/seasons/'+season.seasonId+'/signups/'+uid)
    .set({ expiresAt: new Date(Date.now()+30*86400000), invitation:path },{merge:true});
}
