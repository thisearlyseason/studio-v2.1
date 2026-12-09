'use client';
import {useEffect,useState} from 'react';
import {useTeam} from '@/components/providers/team-provider';
import {useAuth} from '@/firebase';
import {getAuthToken,authHeader} from '@/lib/client-auth';
import {seasonRequestHeaders} from '@/lib/client-season-scope';
import {Button} from '@/components/ui/button';
import {useTeamDuty,useTeamRoleApi} from './team-roles';
type Charge={id:string;child:string;amount:number;description:string;status:string};
export function TeamDues({teamId}:{teamId:string}){
 const {isStaff,members}=useTeam(),delegate=useTeamDuty(teamId,'payments'),allowed=isStaff||delegate;
 const call=useTeamRoleApi(teamId),auth=useAuth(),[rows,setRows]=useState<Charge[]>([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0);
 useEffect(()=>{let live=true;if(allowed)call({action:'dues'}).then(x=>{if(live)setRows(x.items)}).catch(e=>{if(live)setStatus(e.message)});return()=>{live=false}},[allowed,call,refresh]);
 if(!allowed)return null;
 async function mutate(fn:()=>Promise<unknown>,message:string){setBusy(true);setStatus('');try{await fn();setRefresh(n=>n+1);setStatus(message)}catch(e){setStatus((e as Error).message)}finally{setBusy(false)}}
 async function pay(method:string,data:Record<string,unknown>){const res=await fetch('/api/family/payments',{method,headers:{...seasonRequestHeaders(),...authHeader(await getAuthToken(auth)),'Content-Type':'application/json'},body:JSON.stringify({...data,teamId})});if(!res.ok)throw Error((await res.json()).error||'Could not update dues.')}
 return <section className="space-y-3 rounded-2xl border p-4"><h2 className="text-xl font-bold">Manage team dues</h2><form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);void mutate(async()=>{await pay('POST',{childId:f.get('child'),description:f.get('description'),amount:Number(f.get('amount')),requestId:crypto.randomUUID(),date:new Date().toISOString().slice(0,10),status:'pending'});form.reset()},'Dues created.')}}><select required aria-label="Athlete" name="child"><option value="">Choose linked athlete</option>{members.filter(m=>m.playerId&&m.parentId&&m.status!=='removed').map(m=><option key={m.id} value={m.playerId}>{m.name}</option>)}</select><input required name="description" aria-label="Description" placeholder="Description" maxLength={160}/><input name="amount" required type="number" aria-label="Amount" placeholder="Amount" min=".01" step=".01"/><Button disabled={busy}>Create dues</Button></form>
 {rows.map(x=><div key={x.id} className="flex flex-wrap items-center gap-2 border-t py-2"><strong>{x.child}</strong> {x.description} · {Number(x.amount).toFixed(2)} · {x.status}{x.status!=='paid'&&<><Button variant="outline" disabled={busy} onClick={()=>void mutate(()=>pay('PATCH',{paymentId:x.id,status:'paid'}),'Offline payment recorded.')}>Record offline payment</Button><Button variant="outline" disabled={busy} onClick={()=>void mutate(()=>call({action:'remind',paymentId:x.id}),'Reminder available in the household’s team alerts.')}>Send reminder</Button></>}</div>)}<p role="status">{status}</p></section>
}
