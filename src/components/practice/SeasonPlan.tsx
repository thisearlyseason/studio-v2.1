import { PracticeGoal } from './PracticeGoal';
import type { GoalLine } from '@/lib/practice-goal';
import { DrillBody } from './DrillBody';
import { ChevronDown } from 'lucide-react';
import { seasonPractice } from '@/lib/season-practice';
import { PracticeMedia, type PracticeReaderDrill } from './PracticeMedia';

type Plan = NonNullable<ReturnType<typeof seasonPractice>>;

export function SeasonPlan({ plan, drillIds, drills, formattedGoal }: { formattedGoal?: GoalLine[]; plan: Plan; drillIds: string[]; drills: PracticeReaderDrill[] }) {
  return <div className="space-y-5">
    <section className="rounded-2xl border bg-white p-5 sm:p-7">
      <h3 className="text-xl font-bold">{plan.theme}</h3>
      <div className="mt-2 max-w-prose whitespace-pre-wrap leading-relaxed">{formattedGoal ? <PracticeGoal lines={formattedGoal}/> : plan.objective}</div>
      <p className="mt-4 border-l-4 border-primary pl-3 text-sm font-semibold"><span className="block text-xs text-muted-foreground">Session cue</span>{plan.cue.charAt(0) + plan.cue.slice(1).toLowerCase()}</p>
    </section>
    <section aria-label="Practice timeline" className="overflow-hidden rounded-2xl border bg-white">
      <h3 className="border-b px-5 py-4 text-lg font-bold">Practice timeline</h3>
      {plan.blocks.map((block, index) => {
        const id = drillIds[index];
        const drill = drills.find(item => item.id === id);
        return <details key={id + index} className="group border-b last:border-b-0">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 hover:bg-muted/40 focus-visible:outline-primary sm:px-6">
            <span className="w-14 shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">{block.start}–{block.end}′</span>
            <span className="grow"><span className="block font-bold">{drill?.title || block.title}</span><span className="text-xs text-muted-foreground">{block.minutes} min{drill?.category && ' · ' + drill.category}</span></span>
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 transition-transform group-open:rotate-180"/>
          </summary>
          <div className="border-t bg-slate-50 p-4 sm:p-6 space-y-5">
            <p className="border-l-4 border-primary pl-3 font-medium">{block.cue}</p>
            <DrillBody drill={drill} />
            {(drill?.videoUrl || drill?.url) && <PracticeMedia url={(drill.videoUrl || drill.url)!} title={block.title} />}
            {(drill?.additionalMedia || drill?.media || []).map((media,i) => <PracticeMedia key={i} url={typeof media === 'string' ? media : media.url} title={typeof media === 'string' ? block.title : media.description || block.title} />)}
          </div>
        </details>;
      })}
    </section>
  </div>;
}
