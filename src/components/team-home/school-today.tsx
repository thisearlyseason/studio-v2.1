'use client';
import { useClockFormat } from '@/hooks/use-clock-format';
import { formatActivityTime } from '@/lib/format-activity-time';
import { useEffect, useState } from 'react';
import { collection, onSnapshot, query } from '@/firebase/season-firestore';
import { format } from 'date-fns';
import { useFirestore } from '@/firebase';
import { dateWindow } from '@/hooks/use-schedule-window';
import { activityOrder, venueConflict } from '@/lib/activity-priorities';
import { eventDate } from '@/lib/team-home-events';

type Activity = {id:string;teamId:string;title?:string;location?:string;date?:unknown;startTime?:string;time?:string;sourceGameId?:string};
export function SchoolToday({teams}:{teams:{id:string;name?:string}[]}) {
  const clockMode = useClockFormat();
  const db = useFirestore();
  const [day,setDay] = useState(()=>format(new Date(),'yyyy-MM-dd'));
  const [sources,setSources] = useState<Record<string,Activity[]|null>>({});
  useEffect(()=>{const timer=setInterval(()=>setDay(format(new Date(),'yyyy-MM-dd')),60000);return ()=>clearInterval(timer);},[]);
  useEffect(()=>{
    setSources({});
    if (!db) return;
    let active=true;
    const stops=teams.flatMap(team=>['events','games'].map(kind=>{
      const key=team.id+'/'+kind;
      function receive(rows:Activity[]|null){if(active)setSources(prev=>({...prev,[key]:rows}));}
      return onSnapshot(query(collection(db,'teams',team.id,kind),dateWindow('date',day,day)),snapshot=>{
        receive(snapshot.docs.flatMap(doc=>{
          const data=doc.data(), date=eventDate(data.date);
          if (!date || format(date,'yyyy-MM-dd')!==day || data.isArchived || data.isCancelled || /cancel/i.test(data.status || '')) return [];
          return [{...data,id:doc.id,teamId:team.id,title:data.title || [data.team1,data.team2].filter(Boolean).join(' vs ') || 'Game'}];
        }));
      },()=>receive(null));
    }));
    return ()=>{active=false;stops.forEach(stop=>stop());};
  },[db,teams,day]);
  const rows=teams.flatMap(t=>{
    const events=sources[t.id+'/events'] || [];
    return [...events,...(sources[t.id+'/games'] || []).filter(g=>!events.some(e=>e.id===g.id || e.sourceGameId===g.id))];
  }).sort((a,b)=>activityOrder(a)-activityOrder(b));
  const waiting=Object.keys(sources).length<teams.length*2;
  return <section className="rounded-2xl border bg-card p-5 space-y-2"><h2 className="text-xl font-bold">Today across squads</h2>{waiting && <p>Loading schedules…</p>}{Object.values(sources).includes(null) && <p>Some schedules are unavailable.</p>}{!waiting && !rows.length && <p>No activities in the available schedules today.</p>}
    {rows.map(e=><div key={e.teamId+'/'+e.id} className="border-t pt-2"><strong>{formatActivityTime(e.startTime || e.time, clockMode)} · {e.title}</strong><p>{teams.find(t=>t.id===e.teamId)?.name} · {e.location || 'Venue needed'}{rows.some(other=>venueConflict(e,other)) && ' · Venue conflict'}</p></div>)}</section>;
}
