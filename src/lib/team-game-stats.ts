export type Counter = {
  id: string;
  name: string;
  scope: 'player' | 'team';
  weight: number;
  custom?: boolean;
};
export type Athlete = { id: string; name: string; jersey: string; guest?: boolean; inactive?: boolean };
export type Entry = {
  id: string;
  kind: 'score' | 'stat';
  side: 'team' | 'opponent';
  value: number;
  stat: string;
  player: string;
  period: number;
  actor: string;
};
export type Sheet = {
  location?: string;
  isHome?: boolean;
  opponentTotals?: Record<string, number>;
  opponentRows?: Record<string, Record<string, number>>;
  startTime?: string;
  revision?: number;
  resultId?: string;
  sequence?: number;
  id: string;
  date: string;
  opponent: string;
  sport: string;
  scorekeeper: string;
  statskeeper: string;
  periods: number;
  period: number;
  started: boolean;
  finished: boolean;
  counters: Counter[];
  roster: Athlete[];
  score: number;
  opponentScore: number;
  totals: Record<string, number>;
  rows: Record<string, Record<string, number>>;
  fouls: Record<string, number>;
  recent: Entry[];
};
export function presets(sport: string): Counter[] {
  const groups: [RegExp, string[]][] = [
    [/basketball/i, ['Points', 'Rebound', 'Assist', 'Foul', 'T-Foul', 'Turnover']],
    [
      /lacrosse/i,
      ['Goal', 'Assist', 'Ground ball', 'Save', 'Turnover', 'Penalty'],
    ],
    [/hockey/i, ['Goal', 'Assist', 'Save', 'Penalty']],
    [/soccer/i, ['Goal', 'Assist', 'Save', 'Foul']],
    [/volleyball/i, ['Kill', 'Ace', 'Point-winning block', 'Dig']],
    [/baseball|softball/i, ['Hit', 'Run', 'RBI', 'Strikeout pitched']],
  ];
  return (groups.find(([pattern]) => pattern.test(sport))?.[1] || []).map(
    (name) => ({
      id: name.toLowerCase().replaceAll(' ', '-'),
      name,
      scope: 'player',
      weight: 1,
    }),
  );
}
export function opposingTeamName(opponent: string) {
  return opponent.match(/(?:\bvs\.?\s+|@\s*)(.+)$/i)?.[1]?.trim() || opponent;
}
export function statsFilename(team: string, period: string, opponent = '') {
  const parts = [team,period,opponent].filter(Boolean).map(part=>part.replace(/[^a-z0-9_-]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,32)).filter(Boolean);
  return ['The-Squad','Game-Stats',...parts].join('-')+'.csv';
}
export function scoringCounter(id: string) {
  return [
    'score',
    'points',
    'goal',
    'run',
    'kill',
    'ace',
    'point-winning block',
  ].includes(id);
}
export function changeEntry(sheet: Sheet, entry: Entry, direction: 1 | -1) {
  const amount = entry.value * direction;
  if (entry.kind === 'score') {
    if (entry.side === 'team') sheet.score += amount;
    else sheet.opponentScore += amount;
  }
  if (!entry.stat) return;
  const totals =
    entry.side === 'team' ? sheet.totals : (sheet.opponentTotals ||= {});
  // Legacy opponent fouls tracked the period count only.
  if (entry.side === 'team' || direction === 1 || totals[entry.stat])
    totals[entry.stat] = (totals[entry.stat] || 0) + amount;
  if (entry.player) {
    const rows =
      entry.side === 'team' ? sheet.rows : (sheet.opponentRows ||= {});
    const row = (rows[entry.player] ||= {});
    row[entry.stat] = (row[entry.stat] || 0) + amount;
    if (entry.side === 'opponent' && Object.values(row).every((n) => n === 0))
      delete rows[entry.player];
  }
  if (entry.stat === 'foul') {
    const key = entry.side + '-' + entry.period;
    sheet.fouls[key] = (sheet.fouls[key] || 0) + amount;
  }
}
export function sheetRows(sheet: Sheet) {
  return [
    ...sheet.roster.map((p) => ({
      opponent: false,
      name: p.name,
      jersey: p.jersey,
      team: false,
      values: sheet.rows[p.id] || {},
    })),
    {
      opponent: false,
      name: 'Team total',
      jersey: '',
      team: true,
      values: sheet.totals,
    },
    ...Object.entries(sheet.opponentRows || {}).map(([jersey, values]) => ({
      opponent: true,
      name: sheet.opponent + ' #' + jersey,
      jersey,
      team: false,
      values,
    })),
    ...(sheet.opponentTotals
      ? [
          {
            opponent: true,
            name: sheet.opponent + ' total',
            jersey: '',
            team: true,
            values: sheet.opponentTotals,
          },
        ]
      : []),
  ];
}
export function gameCsv(games: Sheet[], teamName: string) {
  const headers = new Map<string, string>();
  const ordered = [...games].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
  for (const game of ordered)
    for (const c of game.counters) headers.set(c.id, c.name);
  const lines: (string | number)[][] = [
    [
      'Date',
      'Opponent',
      'Game ID',
      'Player',
      'Jersey',
      'Team score',
      'Opponent score',
      'Report',
      'Team',
      'Venue',
      ...Array.from(headers.values()),
    ],
  ];
  for (const game of ordered)
    for (const row of sheetRows(game)) {
      lines.push([
        game.date,
        game.opponent,
        game.id,
        row.name,
        row.jersey,
        game.score,
        game.opponentScore,
        'The Squad | Game Stats',
        row.opponent ? opposingTeamName(game.opponent) : teamName,
        game.isHome === undefined
          ? ''
          : game.isHome !== row.opponent
            ? 'Home'
            : 'Away',
        ...Array.from(headers.keys(), (id) => {
          const c = game.counters.find((c) => c.id === id);
          return c && (row.team || c.scope === 'player')
            ? row.values[id] || 0
            : '';
        }),
      ]);
    }
  return serializeCsv(lines);
}

function serializeCsv(lines: (string | number)[][]) {
  return lines
    .map((line) =>
      line
        .map((value) => {
          const str = String(value);
          return (
            '"' +
            (/^\s*[=+@-]|^[\t\r]/.test(str) ? "'" : '') +
            str.replaceAll('"', '""') +
            '"'
          );
        })
        .join(','),
    )
    .join('\r\n');
}

export type StatsLayout = 'report' | 'table';

export function gameReportCsv(games: Sheet[], teamName: string) {
  const ordered = [...games].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const lines: (string | number)[][] = [
    ['THE SQUAD', 'GAME STATS REPORT'],
    ['Team', teamName],
  ];
  if (ordered.length) {
    const first = ordered[0].date;
    const last = ordered[ordered.length - 1].date;
    lines.push(['Game dates', first === last ? first : first + ' to ' + last]);
  }
  lines.push(['Games', ordered.length], [], ['SCOREBOARD'],
    ['Date', 'Team', 'Opponent', 'Team score', 'Opponent score', 'Result', 'Status']);
  for (const game of ordered) {
    const result = game.score === game.opponentScore ? 'Tie' : game.score > game.opponentScore ? 'Win' : 'Loss';
    lines.push([game.date, teamName, opposingTeamName(game.opponent), game.score, game.opponentScore,
      game.finished ? result : '', game.finished ? 'Final' : 'In progress']);
  }
  for (const game of ordered) {
    const opponent = opposingTeamName(game.opponent);
    lines.push([], ['GAME DETAIL', game.date, teamName + ' vs ' + opponent], ['Sport', game.sport]);
    if (!game.roster.length && !game.counters.length) {
      lines.push(['Score only']); continue;
    }
    const rows = sheetRows(game);
    for (const opposing of game.isHome === false ? [true,false] : [false,true]) {
      const counters = game.counters.filter(c => !opposing || !c.custom);
      const teamRows = rows.filter(r => r.opponent === opposing);
      lines.push([], [opposing ? opponent : teamName, game.isHome === undefined ? '' : opposing !== game.isHome ? 'Home' : 'Away']);
      if (!teamRows.length) { lines.push(['No player stats recorded']); continue; }
      lines.push(['Player', 'Jersey', ...counters.map(c => c.name)]);
      for (const row of teamRows) {
        lines.push([row.team ? 'TEAM TOTAL' : opposing ? 'Opponent player' : row.name, row.jersey,
          ...counters.map(c => row.team || c.scope === 'player' ? row.values[c.id] || 0 : '')]);
      }
    }
  }
  // Keep the sectioned report rectangular for spreadsheet import.
  const width = lines.reduce((largest,row) => Math.max(largest,row.length),0);
  return serializeCsv(lines.map(row => [...row,...Array(width-row.length).fill('')]));
}
