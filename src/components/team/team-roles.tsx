'use client';
import {useEffect,useState,useCallback} from 'react';
import {useAuth} from '@/firebase';
import {getAuthToken,authHeader} from '@/lib/client-auth';
import {seasonRequestHeaders} from '@/lib/client-season-scope';
import {teamRoles,type TeamRole} from '@/lib/team-roles';
import {Button} from '@/components/ui/button';
import {Dialog,DialogContent,DialogTitle,DialogTrigger,DialogDescription} from '@/components/ui/dialog';
type Row={id:string;name:string;roles:Partial<Record<TeamRole,boolean>>;promoted:boolean;games:{id:string;name:string}[]};
export function useTeamRoleApi(teamId:string|undefined){
 const auth=useAuth();return useCallback(async(body:Record<string,unknown>)=>{const r=await fetch('/api/teams/team-roles',{method:'POST',cache:'no-store',headers:{...seasonRequestHeaders(),...authHeader(await getAuthToken(auth)),'Content-Type':'application/json'},body:JSON.stringify({...body,teamId})});const j=await r.json();if(!r.ok)throw Error(j.error||'Team roles unavailable.');return j},[auth,teamId]);
}
export function useTeamDuty(teamId:string|undefined,role:TeamRole){
 const call=useTeamRoleApi(teamId),[allowed,setAllowed]=useState('');useEffect(()=>{let live=true;const refresh=()=>{if(teamId)call({action:'mine'}).then(x=>{if(live)setAllowed(x.roles?.[role]?teamId:'')}).catch(()=>{if(live)setAllowed('')})};refresh();window.addEventListener('focus',refresh);return()=>{live=false;window.removeEventListener('focus',refresh)}},[teamId,role,call]);return !!teamId&&allowed===teamId;
}
export function TeamRoles({teamId}:{teamId:string}){
 const call=useTeamRoleApi(teamId),[open,setOpen]=useState(false),[rows,setRows]=useState<Row[]>([]),[owner,setOwner]=useState(false),[filter,setFilter]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const refresh=useCallback(async()=>{const r=await call({action:'list'});setRows(r.rows);setOwner(r.owner)},[call]);
 useEffect(()=>{if(open)void refresh().catch(e=>setError(e.message))},[open,refresh]);
 async function change(row:Row,role:TeamRole|'coach',enabled:boolean){if(role==='coach'&&!confirm(enabled?'Give '+row.name+' full coaching access to this team for this season? Their family links stay in place.':'Return '+row.name+' to parent access?'))return;setBusy(true);setError('');try{await call({action:role==='coach'?'coach':'grant',memberId:row.id,role,enabled});await refresh()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button size="sm" variant="outline">Team roles</Button></DialogTrigger><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogTitle>Team roles</DialogTitle><DialogDescription>Manage responsibilities for this season. A parent can hold more than one role.</DialogDescription><select aria-label="Filter by role" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All roles</option>{Object.entries(teamRoles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>{error&&<p role="alert">{error}</p>}{rows.filter(r=>!filter||r.roles[filter as TeamRole]).map(r=><section key={r.id} className="space-y-2 rounded-xl border p-3"><strong>{r.name}</strong>{!r.promoted&&Object.entries(teamRoles).map(([key,label])=><label key={key} className="flex min-h-10 items-center justify-between">{label}<input type="checkbox" disabled={busy} checked={!!r.roles[key as TeamRole]} onChange={e=>void change(r,key as TeamRole,e.target.checked)}/></label>)}{r.games.map(g=><a key={g.id} className="block underline" href={'/games?recordEventId='+encodeURIComponent(g.id)}>Manage game assignment · {g.name}</a>)}{owner&&<Button variant="outline" disabled={busy} onClick={()=>void change(r,'coach',!r.promoted)}>{r.promoted?'Return to parent':'Make coach'}</Button>}</section>)}</DialogContent></Dialog>;
}
export function TeamAreaSummary({teamId,area}:{teamId:string;area:'equipment'|'fundraising'|'scores'}){
 const call=useTeamRoleApi(teamId),[items,setItems]=useState<{id:string;name:string;detail:string;stats?:{name:string;total:number}[]}[]>([]),[err,setErr]=useState('');
 useEffect(()=>{let live=true;setItems([]);setErr('');call({action:'summary',area}).then(r=>{if(live)setItems(r.items)}).catch(e=>{if(live)setErr(e.message)});return()=>{live=false}},[call,area]);
 return <section className="rounded-2xl border p-4"><h2 className="text-lg font-bold">{{equipment:'Equipment availability',fundraising:'Fundraising progress',scores:'Published game stats'}[area]}</h2>{err?<p role="alert">{err}</p>:items.length?items.map(i=><div key={i.id} className="border-t py-2"><strong>{i.name}</strong> · {i.detail}{i.stats&&<p>{i.stats.map(x=>x.name+' '+x.total).join(' · ')}</p>}</div>):<p>No updates yet.</p>}</section>
}
