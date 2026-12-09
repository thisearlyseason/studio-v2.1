'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

import { parentMeeting } from '@/lib/parent-meeting';

const previousMeeting: Record<string,string> = {
    'Meeting details': 'Date and time: \nLocation: \nCoach contact: ',
    'Welcome and season goals · 5 min': 'Introduce the staff. Share two things players will work toward this season and how families can encourage them.',
    'Schedule and communication · 5 min': 'Practice days and locations: \nWhere to check game times: \nHow to report an absence: ',
    'Team expectations · 10 min': 'Explain attendance, playing roles and how players can ask for feedback. Agree on how families should raise individual concerns privately.',
    'Game days and volunteers · 5 min': 'Arrival time: \nUniform and equipment: \nTravel arrangements: \nVolunteer roles and contact: ',
    'Questions and next steps · 5 min': 'Invite general questions. Record each follow-up with a person responsible and a due date. Share the agreed next steps with families.',
  };

const templates = {
  'Parent meeting': parentMeeting,
  'Game-day checklist': {
    'Game details': 'Opponent: \nDate and tip-off: \nVenue: \nArrival time: ',
    'Before leaving': 'Confirm roster and transport. Pack uniforms, balls, first-aid kit and water. Assign someone to check each item.',
    'At the gym': 'Locate the change room and scorer’s table. Confirm bench assignments. Set a warm-up start time.',
    'After the game': 'Count equipment, confirm rides and record one team strength and one practice priority.',
  },
  'Weekly coaching plan': {
    'Week of': 'Dates: \nGames and gym availability: ',
    'Weekly priority': 'What should players do better by the weekend? What will you look for during play?',
    'Practice outline': 'Session one — introduce the skill: \nSession two — add a defender: \nSession three — apply it in a game: ',
    'Staff and equipment': 'Who leads each group? Which baskets, balls or cones are needed?',
    'End-of-week review': 'What improved? Who needs more repetitions? What will carry into next week?',
  },
};
type Tool = keyof typeof templates;

function PlanningSheet({ tool, storageKey, team }: { tool: Tool; storageKey: string; team: string }) {
  const [fields, setFields] = useState<Record<string,string>>({...templates[tool]});
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('');
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
      const next: Record<string,string> = Object.fromEntries(Object.entries(templates[tool]).map(([k,v]) => {
        const value = saved?.[k];
        const useDefault = typeof value !== 'string' || (tool === 'Parent meeting' && value === previousMeeting[k]);
        return [k, useDefault ? v : value];
      }));
      if (tool === 'Parent meeting') {
        for (const [key,value] of Object.entries(saved || {})) {
          if (!(key in next) && typeof value === 'string' && value !== previousMeeting[key]) next[key] = value;
        }
      }
      setFields(next);
    } catch { setStatus('Your saved copy could not be loaded.'); }
    setReady(true);
  }, [tool, storageKey]);
  function change(label: string, value: string) {
    const next = {...fields, [label]: value};
    setFields(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); setStatus('Saved on this device.'); }
    catch { setStatus('Device storage is unavailable. Print a copy to keep your edits.'); }
  }
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl font-bold">{tool}</h3><Button disabled={!ready} onClick={() => window.print()}>Print {tool.toLowerCase()}</Button></div>
    {tool === 'Parent meeting' && <details className="rounded-xl border p-4"><summary className="cursor-pointer font-semibold">Parent meeting tips</summary><ul className="mt-3 list-disc space-y-2 pl-5"><li>Before families arrive, fill in Meeting details, open the next event on your phone, and ask one staff member to help families with sign-in.</li><li>Start a 30-minute timer. Keep the partner exercises and schedule walkthrough in the agenda so families can try each task.</li><li>Give a concrete example of how a player can ask for feedback after practice.</li><li>Discuss individual playing time privately. Offer a specific time to follow up.</li><li>Finish by reading back decisions, names and deadlines.</li></ul></details>}
    {Object.entries(fields).map(([k,v]) => <label key={k} className="block space-y-2"><span className="font-semibold">{k}</span><Textarea disabled={!ready} value={v} onChange={e=>change(k,e.target.value)} className={tool === 'Parent meeting' ? 'min-h-32 max-h-[65vh] [field-sizing:content] resize-y leading-relaxed' : 'min-h-24 resize-y'}/></label>)}
    <p role="status" className="text-sm text-muted-foreground">{status || 'Edits save on this device.'}</p>
    {ready && createPortal(<article id="coach-planning-print"><header><strong>{team}</strong><h1>{tool}</h1></header>{Object.entries(fields).map(([k,v])=><section key={k}><h2>{k}</h2><p>{v}</p></section>)}</article>,document.body)}
    <style>{`
      #coach-planning-print { display:none }
      @media print {
        body:has(#coach-planning-print) > :not(#coach-planning-print) { display:none !important }
        #coach-planning-print { display:block; color:#122640; background:white; font:11pt/1.45 Arial,sans-serif }
        #coach-planning-print header { border-bottom:3px solid #b42339; padding-bottom:8pt }
        #coach-planning-print h1 { font-size:23pt } #coach-planning-print h2 { font-size:14pt; margin:12pt 0 3pt; break-after:avoid }
        #coach-planning-print section { break-inside:avoid }
        #coach-planning-print p { white-space:pre-wrap; overflow-wrap:anywhere; margin:0 }
      }`}</style>
  </div>;
}
export function CoachPlanning({ team, teamId, userId }: {team:string;teamId:string;userId:string}) {
  const [tool,setTool] = useState<Tool>('Parent meeting');
  const key = JSON.stringify(['coach-planning',teamId,userId,tool]);
  return <section className="mx-auto max-w-4xl space-y-6 rounded-2xl border bg-white p-5 sm:p-8"><h2 className="text-2xl font-bold">Planning</h2><label className="block space-y-2"><span className="block font-semibold">Planning tool</span><select className="w-full rounded-lg border p-3" value={tool} onChange={e=>setTool(e.target.value as Tool)}>{Object.keys(templates).map(name=><option key={name}>{name}</option>)}</select></label><PlanningSheet key={key} storageKey={key} team={team} tool={tool}/></section>;
}
