'use client';
import {useCallback,useEffect,useState} from 'react';
import {useAuth} from '@/firebase';
import {authHeader,getAuthToken} from '@/lib/client-auth';
import {seasonRequestHeaders} from '@/lib/client-season-scope';
import {pendingAthleteLabel} from '@/lib/pending-athlete-signups';
import {Clock3, Mail, LockKeyhole, Check} from 'lucide-react';
import {Button} from '@/components/ui/button';
type Row={role?:"coach"|"parent";uid:string;name:string;verified:boolean};
export function PendingAthleteRoster({teamId,search}:{teamId:string;search:string}){
  const auth=useAuth();
  const [rows,setRows]=useState<Row[]>([]),[message,setMessage]=useState(''),[sent,setSent]=useState<string[]>([]),[busy,setBusy]=useState(''),[reload,setReload]=useState(0);
  const request=useCallback(async(action:string,uid?:string,signal?:AbortSignal)=>{
    const res=await fetch('/api/teams/pending-athletes',{method:'POST',signal,cache:'no-store',headers:{'Content-Type':'application/json',...seasonRequestHeaders(),...authHeader(await getAuthToken(auth))},body:JSON.stringify({teamId,action,uid})});
    const body=await res.json();
    if(!res.ok)throw Error(res.status===429?'Reminder limit reached. Try again tomorrow.':body.error||'Could not load pending signups.');
    return body;
  },[auth,teamId]);
  useEffect(()=>{const ac=new AbortController();request('list',undefined,ac.signal).then(b=>{if(!ac.signal.aborted){setRows(b.rows);setMessage('')}}).catch(e=>{if(!ac.signal.aborted)setMessage(e.message)});return ()=>ac.abort()},[request,reload]);
  const visible=rows.filter(r=>r.name.toLowerCase().includes(search.trim().toLowerCase()));
  if(!visible.length&&!message)return null;
  return <section aria-label="Pending team signups" className="overflow-hidden rounded-3xl border bg-card text-card-foreground shadow-sm">
    <header className="flex items-center gap-3 border-b bg-muted/30 px-4 py-4 sm:px-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"><Clock3 size={20} aria-hidden="true"/></span>
      <div className="min-w-0"><span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground"><LockKeyhole size={11} aria-hidden="true"/> Staff only</span>
      <h2 className="text-lg font-black tracking-tight">Pending team signups</h2></div>
      <span aria-label={visible.length+' visible signups'} className="ml-auto rounded-full bg-primary/10 px-3 py-1 text-sm font-bold text-primary">{visible.length}</span>
    </header>
    <p className="px-4 pt-3 text-sm text-muted-foreground sm:px-5">These accounts are waiting to finish joining. They don’t have team access yet.</p>
    <ul className="divide-y px-4 sm:px-5">{visible.map(r=><li key={r.uid} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-4">
      <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-muted text-sm font-black" aria-hidden="true">{r.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase()}</div>
      <div className="min-w-0 flex-1"><strong className="block break-words">{r.name}</strong><span className="text-xs font-semibold text-muted-foreground">{r.role==='coach'?'Coach':r.role==='parent'?'Parent':'Athlete'}</span></div>
      <span className="rounded-full border bg-muted/50 px-2.5 py-1 text-xs font-semibold">{pendingAthleteLabel(r.verified)}</span>
      {!r.verified&&<div className="w-full sm:w-auto"><Button variant="outline" aria-label={'Send verification reminder to '+r.name} className="min-h-11 w-full gap-2 rounded-full border-primary/25 text-primary hover:bg-primary/5 sm:w-auto" disabled={!!busy||sent.includes(r.uid)} onClick={async()=>{setBusy(r.uid);try{await request('remind',r.uid);setSent(s=>[...s,r.uid]);setMessage('Reminder accepted for delivery.')}catch(e){setMessage(e instanceof Error?e.message:'Could not send reminder.')}finally{setBusy('')}}}>{sent.includes(r.uid)?<Check size={16}/>:<Mail size={16}/>} {sent.includes(r.uid)?'Reminder sent':busy===r.uid?'Sending…':'Send reminder'}</Button></div>}
    </li>)}</ul>
    {message&&<p role="status" className="border-t px-4 py-3 text-sm">{message} <button className="font-bold text-primary underline" onClick={()=>setReload(x=>x+1)}>Refresh</button></p>}</section>;
}
