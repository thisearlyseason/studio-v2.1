function normalize(name: string) {
  return name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

// Count edits, including a transposed pair of adjacent letters.
function distance(a: string, b: string) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  let older = previous;
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + Number(a[i-1] !== b[j-1]));
      if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) row[j] = Math.min(row[j], older[j-2] + 1);
    }
    older = previous;
    previous = row;
  }
  return previous[b.length];
}

export function matchLeagueNames(name: string, teams: { id: string; name: string }[]) {
  const key = normalize(name);
  const matches = teams.map(team => ({ ...team, edits: distance(key, normalize(team.name)) }))
    .filter(team => team.edits <= Math.min(3, Math.max(1, Math.floor(key.length / 4))))
    .sort((a, b) => a.edits - b.edits || a.name.localeCompare(b.name));
  return { exact: matches.filter(team => team.edits === 0), matches };
}
