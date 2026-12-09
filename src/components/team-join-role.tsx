export type TeamJoinChoice = '' | 'parent' | 'player' | 'child';

export function TeamJoinRole({ value, onChange, allowChild, allowParent }: {
  value: TeamJoinChoice;
  onChange: (value: TeamJoinChoice) => void;
  allowChild: boolean;
  allowParent: boolean;
}) {
  return (
    <label className="grid gap-2 text-sm font-semibold">
      How are you joining this team?
      <select className="rounded-md border p-2" value={value} onChange={event => onChange(event.target.value as TeamJoinChoice)}>
        <option value="">Choose a role</option>
        {allowParent && <option value="parent">Parent or guardian (my own account)</option>}
        <option value="player">Player (myself)</option>
        {allowChild && <option value="child">Player (enroll my child)</option>}
      </select>
    </label>
  );
}
