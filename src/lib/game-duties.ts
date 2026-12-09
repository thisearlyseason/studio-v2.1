type Row = Record<string, any>;
export type DutyChoice = {id:string; name:string; label:string};
export type DutyOwner = {id:string | null; name:string | null};
export const dutyKey = (title: string) => title.trim().replace(/\s+/g,' ').toLowerCase();
export function gameStillOpen(e:Row, day:string, time:string) {
  return String(e.eventType || '').toLowerCase() === 'game' && e.isHome === true && !e.isCompleted && !e.isArchived && !e.isCanceled && !e.isCancelled &&
    !['cancelled','canceled','completed','final'].includes(String(e.status || '').toLowerCase()) &&
    (e.date > day || (e.date === day && (!/^\d{1,2}:\d\d$/.test(e.startTime) || e.startTime.padStart(5,'0') >= time)));
}
export function dutyClock(zone:string, now=new Date()) {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const get=(k:string)=>parts.find(p=>p.type===k)?.value;
  return {day:`${get('year')}-${get('month')}-${get('day')}`,time:`${get('hour')}:${get('minute')}`};
}
export function rosterChoices(rows:Row[], ownerId?:string):DutyChoice[] {
  const options=new Map<string,DutyChoice>();
  for(const r of rows.filter(r=>r.status!=='removed' && !r.isDeleted)) {
    const id=r.userId || r.playerId || r.id;
    const name=r.name || r.displayName || 'Team member';
    options.set(id,{id,name,label:name+' · '+(r.position || r.enrollmentRole || r.role || 'Player')});
  }
  for(const r of rows.filter(r=>r.status!=='removed' && !r.isDeleted)) {
    for(const id of [r.parentId,...(Array.isArray(r.guardianIds)?r.guardianIds:[])]) if(typeof id==='string' && id && !options.has(id)) {
      const name='Guardian of '+(r.name || 'player');
      options.set(id,{id,name,label:name});
    }
  }
  if(ownerId && !options.has(ownerId)) options.set(ownerId,{id:ownerId,name:'Team owner',label:'Team owner'});
  return [...options.values()].sort((a,b)=>a.label.localeCompare(b.label));
}
export function applyDuty(tasks:Row[], title:string, owner:DutyOwner, newId:string, edit?:{id:string; prior:string|null}) {
  if(edit) {
    const row=tasks.find(t=>t.id===edit.id);
    if(!row || (row.assigneeId || row.assignedToId || null)!==edit.prior || row.kind==='equipment' || row.status==='completed') throw Error('This duty changed. Refresh and try again.');
    return tasks.map(t=>t!==row?t:{...t,assigneeId:owner.id,assigneeName:owner.name,assignedToId:owner.id,assignedToName:owner.name,status:owner.id?'claimed':'open'});
  }
  if(tasks.some(t=>dutyKey(String(t.title || t.role || ''))===dutyKey(title))) return tasks;
  return [...tasks,{id:newId,title,assigneeId:owner.id,assigneeName:owner.name,status:owner.id?'claimed':'open'}];
}
