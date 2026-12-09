export const formats = {
  single: 'Single elimination',
  double: 'Double elimination',
  robin: 'Round robin',
} as const;
export type Format = keyof typeof formats;
type Slot = string | null;
export type Game = { number: number; sides: [string, string] };
export type Round = { title: string; games: Game[] };

// Calculate one round at a time. Even a large league can preview its schedule
// without allocating every pairing in the tournament.
export function robinRound(names: string[], round: number): Round {
  const size = names.length + names.length % 2;
  const moving = size - 1;
  const at = (slot: number) => slot === 0 ? 0 : 1 + (slot - 1 - round + moving) % moving;
  const games: Game[] = [];
  for (let i = 0; i < size / 2; i++) {
    const a = at(i), b = at(size - 1 - i);
    if (a >= names.length || b >= names.length) continue;
    games.push({ number: round * Math.floor(names.length / 2) + games.length + 1, sides: [names[a], names[b]] });
  }
  return { title: 'Round ' + (round + 1), games };
}

export function eliminationRounds(names: string[], double: boolean): Round[] {
  const rounds: Round[] = [];
  let number = 0;
  function pair(a: Slot, b: Slot, games: Game[]) {
    if (!a || !b) return { win: a || b, loss: null };
    games.push({ number: ++number, sides: [a, b] });
    return { win: 'Winner of G' + number, loss: 'Loser of G' + number };
  }
  let seeds = [1, 2];
  while (seeds.length < names.length) {
    const sum = seeds.length * 2 + 1;
    seeds = seeds.flatMap(seed => [seed, sum - seed]);
  }
  let layer: Slot[] = seeds.map(seed => names[seed - 1] ?? null);
  const drops: Slot[][] = [];
  while (layer.length > 1) {
    const games: Game[] = [], wins: Slot[] = [], losses: Slot[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const result = pair(layer[i], layer[i + 1], games);
      wins.push(result.win);
      losses.push(result.loss);
    }
    const title = double ? 'Winners · Round ' + (drops.length + 1) : layer.length === 2 ? 'Final' : 'Round ' + (drops.length + 1);
    rounds.push({ title, games });
    layer = wins;
    drops.push(losses);
  }
  if (!double) return rounds;
  let remaining = drops[0], lowerRound = 0;
  function lower(games: Game[]) {
    if (games.length) rounds.push({ title: 'Losers · Round ' + ++lowerRound, games });
  }
  for (const incoming of drops.slice(1)) {
    let games: Game[] = [];
    const reduced: Slot[] = [];
    for (let i = 0; i < remaining.length; i += 2)
      reduced.push(pair(remaining[i], remaining[i + 1], games).win);
    lower(games);
    games = [];
    remaining = reduced.map((slot, i) => pair(slot, incoming[incoming.length - 1 - i], games).win);
    lower(games);
  }
  const final: Game[] = [], reset: Game[] = [];
  const first = pair(layer[0], remaining[0], final);
  pair(first.win, first.loss, reset);
  rounds.push({ title: 'Grand final', games: final }, { title: 'Reset final · only if the losers bracket champion wins the grand final', games: reset });
  return rounds;
}
