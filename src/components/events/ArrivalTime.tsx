'use client';
import {Clock} from 'lucide-react';
import {useClockFormat} from '@/hooks/use-clock-format';
import {arrivalOptions,arrivalTime} from '@/lib/arrival-time';
import {formatActivityTime} from '@/lib/format-activity-time';
export function ArrivalLabel({event}:{event:{startTime?:unknown;arrivalMinutes?:unknown}}){
  const time=arrivalTime(event,useClockFormat());
  return time?<span className="block text-xs font-semibold">Arrive by {time}</span>:null;
}
export function ArrivalField({minutes,onChange,startTime,kind}:{minutes:number;onChange:(v:number)=>void;startTime:string;kind:string}){
  const mode=useClockFormat(),arrival=arrivalTime({startTime,arrivalMinutes:minutes},mode);
  return <div className="space-y-2 rounded-2xl border border-foreground/10 bg-background p-3 sm:p-4">
    <div className="flex items-center justify-between gap-2"><label htmlFor="activity-arrival" className="flex items-center gap-2 text-sm font-black"><Clock aria-hidden="true" size={16} className="text-primary"/>Arrive by</label><span className="text-xs text-muted-foreground">Optional</span></div>
    <select id="activity-arrival" aria-describedby="arrival-preview" value={minutes} onChange={e=>onChange(Number(e.target.value))} className="h-11 w-full rounded-xl border bg-background px-3 text-sm font-semibold focus-visible:outline-primary">
      <option value={0}>No arrival time</option>{arrivalOptions.map(v=><option key={v} value={v}>{v} minutes before start</option>)}
    </select>
    <div id="arrival-preview" aria-live="polite" className="border-l-4 border-primary pl-3 text-sm">{arrival?<><strong>Arrive {arrival}</strong><span className="block text-muted-foreground">{kind==='game'?'Game':'Practice'} starts {formatActivityTime(startTime,mode)}</span></>:<span className="text-muted-foreground">{minutes?'Set a start time to preview arrival.':'Set a time for players to be ready before the start.'}</span>}</div>
  </div>;
}
