import {adminDb} from '@/lib/firebase-admin';
import {parentRow,type TeamRole} from '@/lib/team-roles';
import type {getSeasonAuthority} from '@/lib/server-season-access';
type Scope=NonNullable<Awaited<ReturnType<typeof getSeasonAuthority>>>;
export const grantsFor=(teamId:string,seasonId:string)=>adminDb.collection('teamRoleAssignments').doc(teamId).collection('seasons').doc(seasonId).collection('grants');
export async function delegatedRole(s:Scope,uid:string,role:TeamRole,tx?:FirebaseFirestore.Transaction) {
  if(s.status!=='current'||!s.member||!parentRow(s.member.data))return false;
  const ref=grantsFor(s.stableTeamRef.id,s.seasonId).doc(uid);
  const grant=tx?await tx.get(ref):await ref.get();
  if(grant.get('memberId')!==s.member.ref.id || grant.get('roles')?.[role]!==true)return false;
  const m=tx?await tx.get(s.member.ref):await s.member.ref.get();
  return parentRow(m.data()) && m.get('userId')===uid;
}
