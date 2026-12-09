'use client';
import {useState} from 'react';
import {useTeam, type Member} from '@/components/providers/team-provider';
import {seasonRequestHeaders} from '@/lib/client-season-scope';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {RosterParentEditor} from './roster-parent-editor';

type Contact = Member & {parentContactName?:string; parentContactEmail?:string};
export function DirectoryParentManager({teamId,parentId,parentRow,players,linkedIds}:{teamId:string;parentId?:string;parentRow?:Contact;players:Member[];linkedIds:string[]}) {
  const {firebaseUser}=useTeam();
  const [selected,setSelected]=useState(linkedIds.length === 1 ? linkedIds[0] : '');
  const [name,setName]=useState(parentRow?.parentContactName ?? parentRow?.name ?? '');
  const [email,setEmail]=useState(parentRow?.parentContactEmail ?? parentRow?.email ?? '');
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState('');
  const player=players.find(m=>m.id===selected);
  async function submit(action:'editParentContact'|'link') {
    if (!firebaseUser || busy) return;
    setBusy(true);setFeedback('');
    try {
      const res=await fetch('/api/teams/members/parent',{method:'POST',headers:{...seasonRequestHeaders(),Authorization:'Bearer '+await firebaseUser.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({teamId,action,memberId:action==='link'?player?.id:parentRow?.id,expectedParentId:action==='link'?player?.parentId || '':parentRow?.parentId || '',directoryParentId:parentId,contactName:name,contactEmail:email})});
      if (!res.ok) throw new Error((await res.json()).error);
      setFeedback(action==='link' ? 'Player linked to this parent.' : 'Team contact updated.');
    } catch(e){setFeedback(e instanceof Error?e.message:'Please try again.');} finally {setBusy(false);}
  }
  return <div className="w-full space-y-4 rounded-xl border bg-muted/20 p-4">
    {parentRow && <form className="space-y-2" onSubmit={e=>{e.preventDefault();void submit('editParentContact');}}>
      <label className="block text-sm font-medium">Team contact name<Input value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
      <label className="block text-sm font-medium">Team contact email<Input type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <Button disabled={busy} variant="outline">Save contact</Button>
    </form>}
    <label className="block text-sm font-medium">Player<select className="mt-1 block min-h-11 w-full rounded-lg border bg-background px-2" value={selected} onChange={e=>{setSelected(e.target.value);setFeedback('');}}>
      <option value="">Choose a player</option>{players.map(m=><option key={m.id} value={m.id}>{m.name}{linkedIds.includes(m.id)?' (linked)':''}</option>)}
    </select></label>
    {player && (linkedIds.includes(player.id) && (!parentId || player.parentId===parentId)
      ? <RosterParentEditor key={player.id} teamId={teamId} player={player}/>
      : parentId ? <Button disabled={busy} onClick={()=>void submit('link')}>{player.parentId?'Replace linked parent':'Link player to this parent'}</Button>
      : <RosterParentEditor key={player.id} teamId={teamId} player={player}/>)}
    {feedback && <p role="status" className="text-sm">{feedback}</p>}
  </div>;
}
