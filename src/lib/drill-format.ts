import { plainGoal, type GoalLine } from './practice-goal';

// Match the same section markers as the imported drill cards, retaining inline styles.
export function formattedDrillSections(lines?: GoalLine[]) {
  if (!lines?.length) return;
  const fields = { equipment: [] as GoalLine[], setup: [] as GoalLine[], steps: [] as GoalLine[], points: [] as GoalLine[], progression: [] as GoalLine[] };
  const markers: Record<string, keyof typeof fields> = {
    'equipment:': 'equipment', 'setup:': 'setup', instructions: 'steps',
    'coaching points': 'points', 'progression:': 'progression',
  };
  let field: keyof typeof fields = 'equipment';
  for (const line of lines) {
    const value = plainGoal([line]);
    const marker = /^(EQUIPMENT:|Setup:|Instructions$|Coaching points$|Progression:)\s*/i.exec(value);
    if (marker) {
      field = markers[marker[1].toLowerCase()];
    }
    let skip = marker?.[0].length || 0;
    if (marker && skip === value.length) continue;
    const runs = line.runs.flatMap(run => {
      const text = run.text.slice(skip);
      skip = Math.max(0, skip - run.text.length);
      return text ? [{...run,text}] : [];
    });
    fields[field].push({...line,runs});
  }
  return fields;
}
