'use client';
import { useState } from 'react';
import { useTeam } from '@/components/providers/team-provider';
import { seasonRequestHeaders } from '@/lib/client-season-scope';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Player = {id:string; parentId?:string; parentEmail?:string; parentContactName?:string};
export function RosterParentEditor({teamId, player}:{teamId:string; player:Player}) {
  const {firebaseUser,members} = useTeam();
  const [selectedParent,setSelectedParent] = useState('');
  const parents = new Map<string,{name:string; email:string}>();
  for (const row of members) {
    if (row.status === 'removed' || (row as {isDeleted?:boolean}).isDeleted) continue;
    const contact = row as typeof row & {parentContactName?:string;parentContactEmail?:string};
    if (row.userId && (row.enrollmentRole === 'parent' || ['parent','guardian'].includes(String(row.position).toLowerCase()))) {
      parents.set(row.userId,{name:contact.parentContactName || row.name,email:contact.parentContactEmail || row.email || ''});
    } else if (row.parentId && !parents.has(row.parentId)) {
      parents.set(row.parentId,{name:contact.parentContactName || 'Guardian of '+row.name,email:row.parentEmail || ''});
    }
  }
  const options = [...parents].sort((a,b)=>a[1].name.localeCompare(b[1].name));
  const byEmail = options.length === 0 || selectedParent === 'email:';
  const directoryContact = parents.get(selectedParent);
  const [mode,setMode] = useState<'link'|'edit'|'remove'|null>(null);
  const [account,setAccount] = useState('');
  const [email,setEmail] = useState('');
  const [name,setName] = useState('');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  function open(action: typeof mode) {
    setMode(action); setAccount(''); setSelectedParent(''); setEmail(action === 'edit' ? player.parentEmail || '' : '');
    setName(action === 'edit' ? player.parentContactName || '' : ''); setNotice('');
  }
  async function save() {
    if (!firebaseUser || busy) return;
    setBusy(true);
    try {
      const response = await fetch('/api/teams/members/parent',{method:'POST',headers:{...seasonRequestHeaders(),'Content-Type':'application/json',Authorization:'Bearer '+await firebaseUser.getIdToken()},body:JSON.stringify({teamId,memberId:player.id,expectedParentId:player.parentId || '',action:mode,accountEmail:account,directoryParentId:mode==='link' && !byEmail ? selectedParent : undefined,contactEmail:mode==='link' ? directoryContact?.email : email,contactName:mode==='link'?directoryContact?.name:name})});
      if (!response.ok) throw new Error((await response.json()).error);
      setNotice(mode === 'remove' ? 'Parent removed from this player’s team contact.' : 'Team parent contact saved.');
      setMode(null);
    } catch(e) {setNotice(e instanceof Error ? e.message : 'Please try again.');}
    finally {setBusy(false);}
  }
  return <section className="w-full space-y-3 rounded-xl bg-white p-4 text-left text-slate-900">
    <h3 className="font-bold">Parent or guardian</h3>
    <p className="break-words text-sm">{[player.parentContactName,player.parentEmail].filter(Boolean).join(' · ') || (player.parentId ? 'Registered parent linked' : 'No parent contact added')}</p>
    {mode ? <form className="space-y-3" onSubmit={e=>{e.preventDefault();void save();}}>
      {mode === 'link' && options.length > 0 && <label className="block text-sm font-medium">Parent on this team
        <select required className="mt-1 block min-h-11 w-full rounded-lg border bg-background px-3" value={selectedParent} onChange={e=>setSelectedParent(e.target.value)}>
          <option value="">Choose a parent</option>{options.map(([id,contact])=><option key={id} value={id}>{contact.name}{contact.email?' · '+contact.email:''}</option>)}<option value="email:">Use another parent’s sign-in email</option>
        </select>
      </label>}
      {mode === 'link' && byEmail && <label className="block text-sm">Parent’s Squad sign-in email<Input type="email" required value={account} onChange={e=>setAccount(e.target.value)} /></label>}
      {mode === 'edit' && <><label className="block text-sm">Team contact name<Input maxLength={100} value={name} onChange={e=>setName(e.target.value)} /></label><label className="block text-sm">Team contact email<Input type="email" value={email} onChange={e=>setEmail(e.target.value)} /></label></>}
      {mode === 'remove' && <p className="text-sm">Remove this parent link and contact details for this player on this team?</p>}
      <div className="flex flex-wrap gap-2"><Button disabled={busy} type="submit">{mode === 'remove' ? 'Confirm removal' : 'Save'}</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>open(null)}>Cancel</Button></div>
    </form> : <div className="flex flex-wrap gap-2"><Button onClick={()=>open('link')}>{player.parentId ? 'Change linked parent' : 'Link registered parent'}</Button><Button variant="outline" onClick={()=>open('edit')}>Edit contact</Button>{(player.parentId || player.parentEmail || player.parentContactName) && <Button variant="outline" onClick={()=>open('remove')}>Remove</Button>}</div>}
    {notice && <p role="status" className="text-sm">{notice}</p>}
  </section>;
}
