import { PracticeGoal } from './PracticeGoal';
import { formattedDrillSections } from '@/lib/drill-format';
import { coachingNotes, drillSections } from '@/lib/season-practice';
import { PracticeMedia, type PracticeReaderDrill } from './PracticeMedia';

export function DrillBody({ drill }: { drill?: PracticeReaderDrill }) {
  const parts = drillSections(drill?.description || '');
  const rich = formattedDrillSections(drill?.formattedInstructions);
  const note = drill && coachingNotes[drill.id.replace(/^bn-drill-/, '')];
  return <>{parts ? <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
              <div className="space-y-4">
                {drill?.coverImageUrl && <PracticeMedia image url={drill.coverImageUrl} title={(drill.title || 'Drill') + ' court diagram'} />}
                <div><h4 className="font-bold">Equipment</h4>{rich ? <PracticeGoal lines={rich.equipment}/> : <p>{parts.equipment}</p>}</div>
                <div><h4 className="font-bold">Set up</h4>{rich ? <PracticeGoal lines={rich.setup}/> : <p>{parts.setup}</p>}</div>
              </div>
              <div className="space-y-4 leading-relaxed">
                <h4 className="font-bold">Run the drill</h4>
                {rich ? <PracticeGoal lines={rich.steps}/> : <ol className="list-decimal space-y-2 pl-6 marker:font-bold">{parts.steps.map((step,i) => <li key={i}>{step}</li>)}</ol>}
                <h4 className="font-bold">What to watch</h4>
                {rich ? <PracticeGoal lines={rich.points}/> : <ul className="list-disc space-y-1 pl-6">{parts.points.map((point,i) => <li key={i}>{point}</li>)}</ul>}
                {note && <div className="rounded-xl bg-white p-4"><h4 className="font-bold">Coach the next rep</h4><p>{note}</p></div>}
                <div><h4 className="font-bold">Progression</h4>{rich ? <PracticeGoal lines={rich.progression}/> : <p>{parts.progression}</p>}</div>
              </div>
            </div> : drill?.formattedInstructions?.length ? <div className="space-y-4">{drill.coverImageUrl && <PracticeMedia image url={drill.coverImageUrl} title={(drill.title || 'Drill') + ' court diagram'}/>}<PracticeGoal lines={drill.formattedInstructions}/></div> : <p className="whitespace-pre-wrap">{drill?.description || 'Drill instructions are unavailable.'}</p>}</>;
}
