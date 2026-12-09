export type GoalRun = { text: string; bold?: boolean; italic?: boolean; underline?: boolean };
export type GoalLine = { bullet: boolean; runs: GoalRun[] };
export const plainGoal = (lines: GoalLine[]) => lines.map(line => line.runs.map(run => run.text).join('')).join('\n');
export const goalLines = (text: string): GoalLine[] => text.split('\n').map(text => ({ bullet: false, runs: [{ text }] }));
