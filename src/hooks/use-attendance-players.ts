'use client';
import { useEffect, useMemo } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { useTeam, type Member } from '@/components/providers/team-provider';
import { useScopedSnapshotState } from '@/firebase/firestore/use-scoped-snapshot-state';
import { squadScheduleSeason } from '@/lib/client-squad-season';
import { teamSeasonPath } from '@/lib/season-path';

// A team contact grants attendance access only within that roster.
export function useAttendancePlayers(includeOtherTeams = false) {
  const {myChildren, members, activeTeam, firebaseUser,teams} = useTeam();
  const db=useFirestore();
  const teamId=activeTeam?.id;
  const otherIds=JSON.stringify(includeOtherTeams ? teams.filter(t=>t.id!==teamId).map(t=>t.id).sort() : []);
  const {data:other,setData}=useScopedSnapshotState<(Member & {teamId:string})[]>(otherIds);
  useEffect(()=>{
    if (!firebaseUser || !db || otherIds==='[]') return;
    const controller=new AbortController();
    const stops:Array<()=>void>=[];
    const rows=new Map<string,Member[]>();
    for(const id of JSON.parse(otherIds) as string[]) {
      void squadScheduleSeason(id,firebaseUser,controller.signal).then(season=>{
        if (!season || controller.signal.aborted) return;
        const [first,...rest]=teamSeasonPath(id,season,'members');
        const publish=(values:Member[])=>{if(!controller.signal.aborted){rows.set(id,values);setData([...rows.values()].flat());}};
        stops.push(onSnapshot(query(collection(db,first,...rest),where('parentId','==',firebaseUser.uid)),snapshot=>{
          publish(snapshot.docs.map(doc=>({...doc.data(),id:doc.id,teamId:id} as Member)));
        },()=>publish([])));
      }).catch(()=>{});
    }
    return ()=>{controller.abort();stops.forEach(stop=>stop());};
  },[firebaseUser,db,otherIds,setData]);
  return useMemo(()=>{
    const linked=[...members.map(m=>({...m,teamId:teamId || ''})),...(other || [])].filter(row=>firebaseUser && row.teamId && row.parentId===firebaseUser.uid && row.status!=='removed' && !(row as {isDeleted?:boolean}).isDeleted);
    const household=myChildren.flatMap(child=>{
      const matches=linked.filter(row=>row.playerId===child.id || (child.userId && row.userId===child.userId));
      if (!matches.length) return [child];
      const otherTeams=child.joinedTeamIds?.filter(id=>!matches.some(row=>row.teamId===id));
      return otherTeams?.length ? [{...child,joinedTeamIds:otherTeams}] : [];
    });
    return [...household,...linked.map(row=>({
      id:row.id,userId:null,firstName:row.name || 'Player',lastName:'',joinedTeamIds:[row.teamId],
      profileId:row.playerId || row.userId || row.id, athleteUid:row.userId,
    }))];
  },[myChildren,members,teamId,firebaseUser,other]);
}
