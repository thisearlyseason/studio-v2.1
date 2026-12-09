'use client';
import {useEffect,useState} from 'react';
import {useAuth} from '@/firebase';
import {authHeader,getAuthToken} from '@/lib/client-auth';
import type {TeamEvent} from '@/components/providers/team-provider';
import {dutyClock,dutyKey,gameStillOpen,type DutyChoice} from '@/lib/game-duties';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {formatActivityTime} from '@/lib/format-activity-time';
import {useClockFormat} from '@/hooks/use-clock-format';
import {toast} from '@/hooks/use-toast';

export type EditDuty={eventId:string;id:string;title:string;prior:string|null};
function PersonPicker({value,onChange,choices,allowDefault=false,allowGuest=false}:{value:string;onChange:(v:string)=>void;choices:DutyChoice[];allowDefault?:boolean;allowGuest?:boolean}){
  const [search,setSearch]=useState('');
  const member=value==='member' || value.startsWith('member:');
  const filtered=choices.filter(c=>c.label.toLowerCase().includes(search.trim().toLowerCase()));
  return <div className="space-y-2">
    <select aria-label="Assignment type" className="h-11 w-full rounded-xl border bg-background px-3" value={member?'member':value} onChange={e=>{setSearch('');onChange(e.target.value);}}>
      <option value="" disabled={!allowDefault}>{allowDefault?'Use default assignment':'Choose a replacement'}</option>
      <option value="open">Open for signup</option><option value="member">Team member</option>{allowGuest && <option value="guest">One-time volunteer</option>}
    </select>
    {member && <><Input type="search" aria-label="Search team members" placeholder="Search by name or role" value={search} onChange={e=>setSearch(e.target.value)} />
      <select className="h-11 w-full rounded-xl border bg-background px-3" aria-label="Choose team member" value={value.startsWith('member:')?value:''} onChange={e=>onChange(e.target.value)}>
        <option value="" disabled>{filtered.length?'Choose team member':'No matches'}</option>
        {choices.filter(c=>filtered.includes(c) || value==='member:'+c.id).map(c=><option key={c.id} value={'member:'+c.id}>{c.label}</option>)}
      </select></>}
  </div>;
}
export function GameDuties({teamId,events,edit,onClose}:{teamId:string;events:TeamEvent[];edit?:EditDuty;onClose:()=>void}){
  const auth=useAuth();
  const clockFormat=useClockFormat();
  const [expanded,setExpanded]=useState<string|null>(edit?.eventId || null);
  const dateLabel=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
  const [choices,setChoices]=useState<DutyChoice[]>([]);
  const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [title,setTitle]=useState(edit?.title || ''),[defaultPerson,setDefault]=useState('open');
  const [per,setPer]=useState<Record<string,string>>({}),[names,setNames]=useState<Record<string,string>>({}),[omit,setOmit]=useState<Record<string,boolean>>({});
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const {day,time}=dutyClock(zone);
  const [confirmed,setConfirmed]=useState<Record<string,boolean>>({});
  const unknown=edit?[]:events.filter(e=>e.isHome==null && gameStillOpen({...e,isHome:true},day,time));
  const games=events.filter(e=>(!edit || edit.eventId===e.id) && gameStillOpen(e.isHome==null && confirmed[e.id]?{...e,isHome:true}:e,day,time)).sort((a,b)=>(a.date+a.startTime).localeCompare(b.date+b.startTime));
  const exists=(e:TeamEvent)=>!edit && !!e.assignments?.some(a=>dutyKey(a.title || a.role || '')===dutyKey(title));
  const selected=games.filter(e=>!omit[e.id] && !exists(e));
  async function request(body:Record<string,unknown>){
    const token=await getAuthToken(auth);
    if(!token) throw Error('Sign in again to manage duties.');
    const r=await fetch('/api/teams/game-duties',{method:'POST',headers:{'Content-Type':'application/json',...authHeader(token)},body:JSON.stringify({...body,teamId})});
    const data=await r.json();
    if(!r.ok) throw Error(data.error || 'Could not save game duties.');
    return data;
  }
  useEffect(()=>{let active=true;request({action:'choices'}).then(r=>{if(active){setChoices(r.choices);setReady(true);}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[teamId,auth]); // eslint-disable-line react-hooks/exhaustive-deps
  const person=(id:string)=>per[id] || defaultPerson;
  async function save(){
    setBusy(true);setError('');
    try{
      const r=await request({action:edit?'edit':'add',title,zone,dutyId:edit?.id,prior:edit?.prior,games:selected.map(e=>({id:e.id,person:person(e.id),name:names[e.id],confirmHome:e.isHome==null && confirmed[e.id]}))});
      toast({title:edit?'Game duty updated':`Duty added to ${r.changed} game${r.changed===1?'':'s'}`,description:r.skipped?'Existing duties were kept.':undefined});onClose();
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  const labelFor=(id:string)=>person(id)==='guest'?names[id]?.trim() || 'Enter volunteer name':person(id)==='open'?'Open for signup':choices.find(c=>'member:'+c.id===person(id))?.name || 'Choose team member';
  return <Dialog open onOpenChange={v=>{if(!v&&!busy)onClose();}}><DialogContent className="h-dvh max-h-dvh sm:h-[min(85dvh,48rem)] sm:max-w-xl">
    <DialogHeader className="shrink-0 border-b px-5 py-4 pr-16 text-left sm:px-7 sm:pr-16">
      <DialogTitle className="text-xl font-black tracking-tight">{edit?'Change volunteer':'Schedule game duties'}</DialogTitle>
      <DialogDescription>{edit?'Update the volunteer for this game only.':'Add a duty to upcoming home games. Existing signups are kept.'}</DialogDescription>
    </DialogHeader>
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7" data-duty-scroll>
      <label className="block space-y-1 text-sm font-semibold"><span>Duty name</span><Input value={title} disabled={!!edit || busy} maxLength={100} placeholder="e.g. Scorekeeper" onChange={e=>setTitle(e.target.value)} /></label>
      {!edit && <div className="space-y-1"><p className="text-sm font-semibold">Default assignment</p><PersonPicker choices={choices} value={defaultPerson} onChange={setDefault}/></div>}
      {unknown.length>0 && <details><summary className="cursor-pointer text-sm font-semibold">Confirm home games ({unknown.length})</summary><p className="text-sm">Saving a duty also marks each checked game as home.</p>{unknown.map(e=><label key={e.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={!!confirmed[e.id]} onChange={v=>setConfirmed({...confirmed,[e.id]:v.target.checked})}/>{dateLabel(e.date)} · {e.title}</label>)}</details>}
      <section><h3 className="mb-2 text-sm font-bold"> {edit?'Game':'Upcoming home games'}</h3>{games.length===0 && <p>No upcoming games marked as home in this season.</p>}
        {games.map(e=>{
          const kept=exists(e), omitted=omit[e.id], show=expanded===e.id && !kept && !omitted;
          const current=e.assignments?.find(a=>a.id===edit?.id);
          return <div key={e.id} className="border-t py-2">
            <div className="flex items-center gap-2">
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
                {!edit && <input type="checkbox" aria-label={'Include '+e.title+' on '+e.date} checked={!omitted&&!kept} disabled={kept} onChange={v=>setOmit({...omit,[e.id]:!v.target.checked})}/>}
                <span className="min-w-0"><strong className="block text-sm">{dateLabel(e.date)} · {formatActivityTime(e.startTime,clockFormat)}</strong><span className="block break-words text-sm">{e.title}{e.location && ' · '+e.location}</span>
                <span className="block text-xs text-muted-foreground">{kept?'Already scheduled · existing signup kept':omitted?'Excluded':edit && !per[e.id]?'Currently assigned to '+(current?.assigneeName || current?.assignedToName || 'no one'):labelFor(e.id)}</span></span>
              </label>
              {!edit && !kept && !omitted && <Button variant="ghost" className="min-h-11 shrink-0" aria-expanded={show} aria-label={(show?'Close assignment for ':'Change assignment for ')+e.title+' on '+e.date} onClick={()=>setExpanded(show?null:e.id)}>{show?'Close':'Change'}</Button>}
            </div>
            {show && <div className="mt-2 space-y-2 rounded-xl bg-muted/40 p-3"><PersonPicker choices={choices} value={per[e.id] || ''} allowDefault={!edit} allowGuest onChange={v=>setPer({...per,[e.id]:v})}/>
              {person(e.id)==='guest' && <Input aria-label="One-time volunteer name" placeholder="Volunteer’s name" maxLength={100} value={names[e.id] || ''} onChange={v=>setNames({...names,[e.id]:v.target.value})}/>}</div>}
          </div>;
        })}
      </section>
    </div>
    <footer className="shrink-0 border-t bg-background px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-7">
      {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
      <Button className="h-11 w-full rounded-xl font-bold" disabled={!ready || busy || !title.trim() || !selected.length || selected.length>400 || (!!edit && !per[edit.eventId]) || selected.some(e=>person(e.id)==='member' || (person(e.id)==='guest' && !names[e.id]?.trim()))} onClick={save}>{busy?'Saving…':edit?'Save for this game':`Add duty to ${selected.length} game${selected.length===1?'':'s'}`}</Button>
    </footer>
  </DialogContent></Dialog>;
}
