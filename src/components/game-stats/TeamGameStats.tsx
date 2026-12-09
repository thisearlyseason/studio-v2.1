'use client';
import {
  Activity,
  ArrowRight,
  CalendarDays,
  Download,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import { format } from 'date-fns';
import { useClockFormat } from '@/hooks/use-clock-format';
import { formatActivityTime } from '@/lib/format-activity-time';
import {useTeamDuty} from '@/components/team/team-roles';
import styles from './scorekeeper.module.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTeam } from '@/components/providers/team-provider';
import { useAuth } from '@/firebase';
import { authHeader, getAuthToken } from '@/lib/client-auth';
import { shareNativeFile } from '@/lib/native-documents';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  gameCsv, gameReportCsv, type StatsLayout, statsFilename, opposingTeamName,
  scoringCounter,
  presets,
  sheetRows,
  type Athlete,
  type Counter,
  type Entry,
  type Sheet,
} from '@/lib/team-game-stats';

type Command = Record<string, unknown>;
type GameLink = Pick<
  Sheet,
  'id' | 'date' | 'opponent' | 'finished' | 'startTime' | 'started'
>;
export type ProfileLine = Pick<GameLink, 'id' | 'date' | 'opponent'> & {
  counters: { name: string; value: number }[];
};
const panel = 'space-y-4 rounded-2xl border bg-card p-4';
const select = 'rounded-md border bg-background p-2';
export function useStatsApi(teamId: string) {
  const auth = useAuth();
  return useCallback(
    async (body: Command) => {
      const token = await getAuthToken(auth);
      const res = await fetch('/api/teams/game-stats', {
        method: 'POST',
        headers: { ...authHeader(token), 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, teamId }),
      });
      const result = await res.json();
      if (!res.ok)
        throw new Error(result.error || 'Could not save game stats.');
      return result;
    },
    [auth, teamId],
  );
}
function download(csv: string, file: string) {
  if (shareNativeFile(file, csv)) return;
  const url = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function GameStatSettings({ teamId }: { teamId: string }) {
  const api = useStatsApi(teamId);
  const [list, setList] = useState<Counter[]>([]);
  const [edit, setEdit] = useState('');
  const [name, setName] = useState('');
  const [scope, setScope] = useState('player');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api({ action: 'settings' })
      .then((r) => active && setList(r.counters))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [api]);
  async function save(id: string, retire = false) {
    setBusy(true);
    setError('');
    try {
      const r = await api({ action: 'custom', id, name, scope, retire });
      setList(r.counters);
      setEdit('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={panel}>
      <h2 className="text-xl font-bold">Game stats</h2>
      <p>Choose up to three custom counters for new games.</p>
      {list.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-2">
          <strong>{c.name}</strong> ·{' '}
          {c.scope === 'team' ? 'Team only' : 'Player'}
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setEdit(c.id);
              setName(c.name);
              setScope(c.scope);
            }}
          >
            Rename
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => save(c.id, true)}
          >
            Retire
          </Button>
        </div>
      ))}
      {edit ? (
        <div className="space-y-3">
          <label>
            Counter name
            <Input
              maxLength={32}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <select
            aria-label="Counter type"
            className={select}
            disabled={list.some((c) => c.id === edit)}
            value={scope}
            onChange={(e) => setScope(e.target.value)}
          >
            <option value="player">Player</option>
            <option value="team">Team only</option>
          </select>
          <div>
            Button preview{' '}
            <Button disabled>{name.trim() || 'Counter name'}</Button>
          </div>
          <Button disabled={busy || !name.trim()} onClick={() => save(edit)}>
            Save counter
          </Button>{' '}
          <Button variant="ghost" onClick={() => setEdit('')}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button
          disabled={busy || list.length >= 3}
          onClick={() => {
            setEdit('custom-' + crypto.randomUUID());
            setName('');
            setScope('player');
          }}
        >
          Add custom stat
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
export function PlayerGameStats({
  teamId,
  player,
}: {
  teamId: string;
  player: string;
}) {
  const api = useStatsApi(teamId);
  const [lines, setLines] = useState<ProfileLine[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api({ action: 'profile', player })
      .then((r) => active && setLines(r.lines))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [api, player]);
  return (
    <section className={styles.profileStats} aria-label="Game stats">
      <header className={styles.profileHeading}>
        <Activity aria-hidden="true" size={19} />
        <h3>Game stats</h3>
      </header>
      {error ? <p role="alert">{error}</p> : lines === null ? <p role="status">Loading game stats…</p> :
        !lines.length ? <p>No finished games tracked yet.</p> : lines.map(game => {
          const date = new Date(game.date + 'T12:00:00');
          return <article key={game.id} className={styles.profileGame}>
            <header className={styles.profileMatch}>
              <h4>{game.opponent || 'Game'}</h4>
              <time dateTime={game.date}><CalendarDays size={15} aria-hidden="true" />{Number.isNaN(date.getTime()) ? game.date : format(date, 'MMM d, yyyy')}</time>
            </header>
            <dl className={styles.profileNumbers}>
              {game.counters.map((counter, index) => <div key={counter.name + index}>
                <dt>{counter.name}</dt><dd>{counter.value}</dd>
              </div>)}
            </dl>
          </article>;
        })}
    </section>
  );
}
function ExportLayout({value,onChange}:{value:StatsLayout; onChange:(layout:StatsLayout)=>void}) {
  return <label>CSV layout <select className="rounded-md border bg-background p-2 text-foreground" value={value} onChange={e=>onChange(e.target.value === 'table' ? 'table' : 'report')}>
    <option value="report">Game report</option><option value="table">Data table</option>
  </select></label>;
}
export function GameTracker({
  teamId,
  recorded,
  initialGame,
  onOpenChange,
}: {
  initialGame: string;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  recorded: ReadonlySet<string>;
}) {
  const { activeTeam, activeTeamEvents, isStaff, isSuperAdmin } = useTeam();
  const clockMode = useClockFormat();
  const seasonScore=useTeamDuty(teamId,'scorekeeper');
  const coach = isStaff || isSuperAdmin;
  const api = useStatsApi(teamId);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tracked, setTracked] = useState<GameLink[]>([]);
  const id = initialGame;
  function openGame(gameId: string) {
    if (!gameId) return;
    const url = new URL(window.location.href);
    url.searchParams.set('recordEventId', gameId);
    window.history.pushState({ squadGameList: true }, '', url);
  }
  function closeGame() {
    if (window.history.state?.squadGameList) {
      window.history.back();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete('recordEventId');
    window.history.replaceState(null, '', url);
  }
  const [layout,setLayout] = useState<StatsLayout>('report');
  useEffect(() => onOpenChange(Boolean(id)), [id, onOpenChange]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api({ action: 'list' })
      .then((r) => active && setTracked(r.games))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [api, id]);
  const [day, setDay] = useState('');
  const [exportsOpen, setExportsOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const games = new Map(tracked.map((g) => [g.id, g]));
  if (coach || seasonScore)
    for (const e of activeTeamEvents || []) {
      if (e.eventType !== 'game') continue;
      const current = games.get(e.id);
      games.set(e.id, {
        id: e.id,
        date: String(e.date).slice(0, 10),
        startTime: e.startTime || current?.startTime,
        opponent: e.opponent || e.title || 'Game',
        started: !!current?.started,
        finished: !!current?.finished || recorded.has(e.id),
      });
    }
  const ordered = Array.from(games.values()).sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      formatActivityTime(a.startTime || '', '24').localeCompare(
        formatActivityTime(b.startTime || '', '24'),
      ) ||
      a.id.localeCompare(b.id),
  );
  const today = format(new Date(), 'yyyy-MM-dd');
  const next = ordered.find((g) => !g.finished && g.date >= today);
  async function exportGames(format: 'csv' | 'pdf') {
    setExporting(true);
    setError('');
    try {
      if (format === 'pdf') {
        const selected = ordered.filter(game => game.started && (!day || game.date === day));
        const sheets: Sheet[] = [];
        for (let i = 0; i < selected.length; i += 6) {
          const results = await Promise.all(selected.slice(i, i + 6).map(game => api({ action: 'view', gameId: game.id })));
          sheets.push(...results.map(result => result.sheet));
        }
        const { downloadGamesPdf } = await import('@/lib/team-game-pdf');
        await downloadGamesPdf(sheets, activeTeam?.name || 'Team');
        return;
      }
      download(
        (await api({ action: 'export', date: day, layout })).csv,
        statsFilename(activeTeam?.name || '',day || 'All-Games').replace('.csv','-'+layout+'.csv'),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setExporting(false);
    }
  }
  if (id)
    return (
      <TrackerGame
        key={id}
        teamId={teamId}
        gameId={id}
        layout={layout} setLayout={setLayout}
        close={closeGame}
      />
    );
  return (
    <section id="scorekeeper" className={styles.workspace}>
      <header className={styles.hero}>
        <span className={styles.club}>{activeTeam?.name}</span>
        <h1>Scorekeeper</h1>
        <button type="button" className={styles.exportToggle} aria-expanded={exportsOpen}
          aria-controls="scorekeeper-exports" onClick={() => setExportsOpen(open => !open)}>
          <Download size={16} /> Export stats
          <span aria-hidden="true">{exportsOpen ? '−' : '+'}</span>
        </button>
        <div id="scorekeeper-exports" className={styles.headerActions} data-open={exportsOpen}>
          <ExportLayout value={layout} onChange={setLayout}/>
          <label>
            Export date{' '}
            <input
              aria-label="Export date"
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
          <Button
            variant="outline"
            disabled={
              exporting ||
              !tracked.some((g) => g.started && (!day || g.date === day))
            }
            onClick={() => exportGames('csv')}
          >
            <Download />
            {day ? 'Download day CSV' : 'Download all stats CSV'}
          </Button>
          <Button variant="outline" disabled={exporting || !tracked.some(g => g.started && (!day || g.date === day))} onClick={() => exportGames('pdf')}>
            <Download />{day ? 'Download day PDF' : 'Download all stats PDF'}
          </Button>
          {day && <button onClick={() => setDay('')}>All dates</button>}
        </div>
      </header>
      <div className={styles.body}>
        <div className={styles.match}>
          <div>
            <span className={styles.kicker}>
              <CalendarDays size={16} />
              {next?.started ? 'Game in progress' : 'Next scheduled game'}
            </span>
            <h2>{next?.opponent || 'No upcoming games'}</h2>
            {next && (
              <p>
                {next.date} {next.startTime && ' · ' + formatActivityTime(next.startTime,clockMode)}
              </p>
            )}
          </div>
          {next && (
            <Button className={styles.primary} onClick={() => openGame(next.id)}>
              Score Next Game <ArrowRight />
            </Button>
          )}
        </div>
        <label className={styles.field}>
          Choose a game
          <select value="" onChange={(e) => openGame(e.target.value)}>
            <option value="">Select from the schedule</option>
            {ordered.map((g) => (
              <option key={g.id} value={g.id}>
                {g.date} · {g.opponent}
                {g.finished ? ' · Final' : ''}
              </option>
            ))}
          </select>
        </label>
        {coach && (
          <>
            <Button
              variant="outline"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen(!settingsOpen)}
            >
              <SlidersHorizontal />
              Customize game stats
            </Button>
            {settingsOpen && <GameStatSettings teamId={teamId} />}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </section>
  );
}

function TrackerGame({
  teamId,
  gameId,
  close, layout, setLayout,
}: {
  teamId: string;
  gameId: string;
  close: () => void; layout:StatsLayout; setLayout:(value:StatsLayout)=>void;
}) {
  const { activeTeam, members, isStaff, isSuperAdmin, user } = useTeam();
  const seasonScore=useTeamDuty(teamId,'scorekeeper');
  const coach = isStaff || isSuperAdmin;
  const api = useStatsApi(teamId);
  const [s, setSheet] = useState<Sheet | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{
    ours: string;
    theirs: string;
    revision: number;
    sequence: number;
    started: boolean;
  } | null>(null);
  const [editingFinal, setEditingFinal] = useState(false);
  const [guests, setGuests] = useState<Athlete[]>([]);
  const guestPanel = useRef<HTMLDetailsElement>(null);
  const [guestName, setGuestName] = useState('');
  const [guestNumber, setGuestNumber] = useState('');
  const [chosenSport, setChosenSport] = useState('');
  const [customOpen, setCustomOpen] = useState(false);
  function reviewScore(game: Sheet) {
    setReview({
      ours: String(game.score),
      theirs: String(game.opponentScore),
      revision: game.revision || 0,
      sequence: game.sequence || 0,
      started: game.started,
    });
  }
  const lock = useRef(false);
  const version = useRef(0);
  const retry = useRef<Command | null>(null);
  const [history, setHistory] = useState<Entry[] | null>(null);
  const [jersey, setJersey] = useState('');
  const [pick, setPick] = useState<{
    stat: string;
    value: number;
    target?: string;
    side?: Entry['side'];
    scoring?: boolean;
  } | null>(null);
  useEffect(() => {
    let active = true;
    async function refresh() {
      if (lock.current) return;
      const v = ++version.current;
      try {
        const r = await api({ action: 'view', gameId });
        if (active && v === version.current) { setSheet(r.sheet); setGuests(r.guests || []); }
      } catch (e) {
        if (active && v === version.current) setError((e as Error).message);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [api, gameId]);
  async function act(command: Command) {
    if (lock.current) return;
    lock.current = true;
    version.current++;
    setBusy(true);
    setError('');
    const body = {
      ...command,
      gameId,
      requestId: command.requestId || crypto.randomUUID(),
    };
    try {
      const r = await api(body);
      setSheet(r.sheet);
      setGuests(r.guests || []);
      if ((command.action === 'score' || command.action === 'credit') && guestPanel.current) {
        guestPanel.current.open = false;
      }
      if (command.action === 'newGuest') { setGuestName(''); setGuestNumber(''); }
      if (command.action === 'finish') {
        setReview(null);
        setEditingFinal(false);
      }
      setHistory(null);
      setPick(null);
      retry.current = null;
    } catch (e) {
      setError((e as Error).message);
      retry.current = body;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const score = coach || seasonScore || (!!s && s.scorekeeper === user?.id);
  const stats =
    coach || seasonScore || (!!s && s.statskeeper === user?.id);
  const basketball = /basketball/i.test(s?.sport || '');
  const actions = (s?.counters || []).flatMap((c) =>
    (c.id === 'points' ? [1, 2, 3] : [1]).map((value) => ({ c, value })),
  );
  const ownName = activeTeam?.name || 'Our team';
  const sides: Entry['side'][] =
    s?.isHome === false ? ['opponent', 'team'] : ['team', 'opponent'];
  const teamLabel = (side: Entry['side']) =>
    (side === 'team' ? ownName : opposingTeamName(s?.opponent || 'Opponent')) +
    ' – ' +
    (sides[0] === side ? 'Home' : 'Away');
  const last = s?.recent.find((e) =>
    e.kind === 'score' ? score : stats || (score && e.side === 'opponent'),
  );
  function savePick(player: string) {
    if (!pick) return;
    void act({
      action: pick.target ? 'credit' : pick.scoring ? 'score' : 'stat',
      stat: pick.stat,
      side: pick.side || 'team',
      value: pick.value,
      target: pick.target,
      player,
    });
  }
  const live = !!s?.started && !s.finished && !review;
  const quickPoints = live && basketball && score && s?.counters.some(c => c.id === 'points');
  const assignments = coach && s && (
    <details>
      <summary>Game assignments (optional)</summary>
      <fieldset disabled={busy} className="space-y-2 py-3">
        <label className="block">
          {ownName} plays{' '}
          <select
            value={s.isHome === false ? 'away' : 'home'}
            onChange={(e) =>
              act({
                action: 'venue',
                isHome: e.target.value === 'home',
              })
            }
          >
            <option value="home">Home</option>
            <option value="away">Away</option>
          </select>
        </label>
        {(['scorekeeper', 'statskeeper'] as const).map((key) => (
          <label key={key} className="block">
            {key === 'scorekeeper' ? 'Scorekeeper' : 'Stats keeper'}{' '}
            <select
              className={select}
              value={s[key]}
              onChange={(e) =>
                act({
                  action: 'assign',
                  scorekeeper: s.scorekeeper,
                  statskeeper: s.statskeeper,
                  periods: s.periods,
                  [key]: e.target.value,
                })
              }
            >
              <option value="">Coach handles this</option>
              {members
                .filter((m) => m.status !== 'removed' && !!m.userId && (m.enrollmentRole === 'parent' || /^(parent|guardian|coach|head coach|assistant coach)$/i.test(m.position || '')))
                .map((m) => (
                  <option key={m.id} value={m.userId || m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </label>
        ))}
        {basketball && !s.started && (
          <label>
            Game format{' '}
            <select
              className={select}
              value={s.periods}
              onChange={(e) =>
                act({
                  action: 'assign',
                  scorekeeper: s.scorekeeper,
                  statskeeper: s.statskeeper,
                  periods: Number(e.target.value),
                })
              }
            >
              <option value={4}>Quarters</option>
              <option value={2}>Halves</option>
            </select>
          </label>
        )}
      </fieldset>
    </details>
  );
  return (
    <section className={styles.game}>
      <Button variant="ghost" onClick={close}>
        ← Games
      </Button>
      {error && (
        <p role="alert">
          {error}{' '}
          {retry.current && (
            <Button
              disabled={busy}
              onClick={() => retry.current && act(retry.current)}
            >
              Retry save
            </Button>
          )}
        </p>
      )}
      {!s ? (
        <p>Loading game…</p>
      ) : (
        <>
          {!live && <header className={styles.gameHeader}>
            <span className={styles.club}>
              {s.date} ·{' '}
              {s.finished
                ? 'Final'
                : s.started
                  ? 'Live game'
                  : 'Scheduled game'}
            </span>
            <h1>{s.opponent}</h1>
            {s.location && <p>{s.location}</p>}
          </header>}
          {!live && assignments}
          {review ? (
            <form
              className={styles.review}
              onSubmit={(e) => {
                e.preventDefault();
                void act({
                  action: 'finish',
                  finalScore: Number(review.ours),
                  finalOpponentScore: Number(review.theirs),
                  expectedSequence: review.sequence,
                  expectedRevision: review.revision,
                  expectedStarted: review.started,
                });
              }}
            >
              <h2>Review final score</h2>
              <p>
                {review.started
                  ? 'Submitting publishes this game’s stats to player profiles.'
                  : 'Save the game result without entering player stats.'}
              </p>
              <div className={styles.scoreInputs}>
                {(['ours', 'theirs'] as const).map((key) => (
                  <label key={key}>
                    {key === 'ours' ? 'Our team' : s.opponent}
                    <Input
                      type="number"
                      inputMode="numeric"
                      required
                      min="0"
                      max="999"
                      value={review[key]}
                      onChange={(e) =>
                        setReview({ ...review, [key]: e.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
              <Button disabled={busy} type="submit">
                Submit final score
              </Button>{' '}
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setReview(null);
                  retry.current = null;
                  setError('');
                }}
              >
                Back
              </Button>
            </form>
          ) : !s.started ? (
            <div className={styles.pregame}>
              <label className={styles.field}>
                Sport
                <select
                  value={
                    chosenSport || ((presets(s.sport).length || s.sport === 'Other') ? s.sport : '')
                  }
                  onChange={(e) => setChosenSport(e.target.value)}
                >
                  <option value="">Select sport for live stats</option>
                  {Array.from(
                    new Set([
                      ...(presets(s.sport).length ? [s.sport] : []),
                      'Basketball',
                      'Soccer',
                      'Hockey',
                      'Lacrosse',
                      'Volleyball',
                      'Baseball',
                      'Softball',
                      'Other',
                    ]),
                  ).map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              {presets(chosenSport || s.sport).length > 0 && (
                <p className={styles.presetList}>
                  {presets(chosenSport || s.sport)
                    .map((c) => c.name)
                    .join(' · ')}
                </p>
              )}
              <div className={styles.choices}>
                <button
                  disabled={busy || (!chosenSport && s.sport !== 'Other' && !presets(s.sport).length)}
                  onClick={() =>
                    act({ action: 'start', sport: chosenSport || s.sport })
                  }
                >
                  <Activity />
                  <strong>Track live game</strong>
                  <span>Record scoring and player stats as you go.</span>
                </button>
                {score && (
                  <button onClick={() => reviewScore(s)}>
                    <Trophy />
                    <strong>Submit a score</strong>
                    <span>Enter the final result for this game.</span>
                  </button>
                )}
              </div>
              {coach && (
                <>
                  <Button
                    variant="outline"
                    onClick={() => setCustomOpen(!customOpen)}
                  >
                    <SlidersHorizontal />
                    Customize game stats
                  </Button>
                  {customOpen && <GameStatSettings teamId={teamId} />}
                </>
              )}
            </div>
          ) : (
            <>
              {live && <header className={styles.gameMeta}>
                <div><time dateTime={s.date}>{s.date}</time><span>Live game</span></div>
                {s.location && <p>{s.location}</p>}
              </header>}
              <div className={styles.board}>
                {sides.map((side, i) => (
                  <div key={side} style={{ gridColumn: i === 0 ? 1 : 3 }}>
                    <small>{teamLabel(side)}</small>
                    <strong>
                      {side === 'team' ? s.score : s.opponentScore}
                    </strong>
                    {quickPoints && <div role="group" aria-label={teamLabel(side) + ' points'} className={styles.quickPoints}>
                      {[1, 2, 3].map(value => <Button key={value} disabled={busy} variant="outline"
                        aria-label={`Add ${value} ${value === 1 ? 'point' : 'points'} for ${teamLabel(side)}`}
                        onClick={() => { if (!stats) { void act({action:'score', side, value}); return; } setJersey(''); setPick({stat:'points', value, side, scoring:true}); }}>
                        +{value}
                      </Button>)}
                    </div>}
                  </div>
                ))}
              </div>
              {s.finished && (
                <div className={styles.published}>
                  <strong>Final score submitted</strong>
                  <p>
                    {s.roster.length
                      ? 'Game stats are available on player profiles.'
                      : 'Score-only result.'}
                  </p>
                  <Button className={styles.primary} onClick={async () => {
                    try {
                      const { downloadGamePdf } = await import('@/lib/team-game-pdf');
                      await downloadGamePdf(s, ownName);
                    } catch {
                      setError('Could not download the game PDF. Please try again.');
                    }
                  }}>
                    <Download size={16} /> Download game PDF
                  </Button>
                  {coach && (
                    <Button
                      variant="outline"
                      onClick={() => setEditingFinal(!editingFinal)}
                    >
                      {editingFinal ? 'Close corrections' : 'Correct game'}
                    </Button>
                  )}
                </div>
              )}
              {(!s.finished || editingFinal) && (
                <fieldset
                  className="space-y-4"
                  disabled={busy || (s.finished && !coach)}
                >
                  {basketball && (
                    <div className={styles.periodStrip}>
                      <label>
                        {s.periods === 2 ? 'Half' : 'Quarter'}{' '}
                        <select
                          className={select}
                          disabled={!score}
                          value={s.period}
                          onChange={(e) =>
                            act({
                              action: 'period',
                              period: Number(e.target.value),
                            })
                          }
                        >
                          {Array.from(
                            {
                              length: Math.min(
                                20,
                                Math.max(s.period + 1, s.periods),
                              ),
                            },
                            (_, i) => (
                              <option key={i} value={i + 1}>
                                {i + 1 > s.periods
                                  ? 'OT ' + (i + 1 - s.periods)
                                  : i + 1}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                      <p>
                        Period fouls · Us {s.fouls['team-' + s.period] || 0} ·
                        Opponent {s.fouls['opponent-' + s.period] || 0}
                      </p>
                    </div>
                  )}
                  {pick ? (
                    <div className={styles.picker}>
                      <h3>{teamLabel(pick.side || 'team')}</h3>
                      <p>
                        {pick.scoring || pick.target
                          ? 'Who scored?'
                          : 'Choose player'}{' '}
                        ·{' '}
                        {s.counters.find((c) => c.id === pick.stat)?.name ||
                          'Score'}
                        {pick.scoring ? ' +' + pick.value : ''}
                      </p>
                      {pick.side === 'opponent' ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            savePick(jersey);
                          }}
                        >
                          <label>
                            Opponent jersey number
                            <Input
                              inputMode="numeric"
                              pattern="[0-9]{1,3}"
                              maxLength={3}
                              required
                              value={jersey}
                              onChange={(e) => setJersey(e.target.value)}
                            />
                          </label>
                          <Button type="submit">Record play</Button>
                        </form>
                      ) : (
                        <div className={styles.statGrid}>
                          {s.roster.filter(p => !p.inactive).map((p) => (
                            <Button
                              variant="outline"
                              key={p.id}
                              onClick={() => savePick(p.id)}
                            >
                              {p.jersey && '#' + p.jersey + ' '}
                              {p.name}
                            </Button>
                          ))}
                        </div>
                      )}
                      {!pick.target &&
                        (pick.scoring ||
                          pick.side === 'opponent' ||
                          ['foul', 't-foul', 'turnover'].includes(pick.stat)) && (
                          <Button
                            variant="outline"
                            onClick={() => savePick('')}
                          >
                            Team only
                          </Button>
                        )}
                      <Button variant="ghost" onClick={() => setPick(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    sides.map((side) => {
                      const buttons = actions.filter(
                        ({ c }) => side === 'team' || !c.custom,
                      );
                      if (!buttons.some(({ c }) => scoringCounter(c.id)))
                        buttons.unshift({
                          c: {
                            id: 'score',
                            name: 'Score',
                            scope: 'player',
                            weight: 1,
                          },
                          value: 1,
                        });
                      return (
                        <div
                          key={side}
                          role="group"
                          aria-label={teamLabel(side)}
                          className={styles.teamBox}
                        >
                          <h3>{teamLabel(side)}</h3>
                          <div className={styles.statGrid}>
                            {buttons.map(({ c, value }) => {
                              if (quickPoints && c.id === 'points') return null;
                              const scoring = !c.id || scoringCounter(c.id);
                              const uncredited =
                                !score &&
                                side === 'team' &&
                                scoring &&
                                stats &&
                                s.recent.find(
                                  (e) =>
                                    e.kind === 'score' &&
                                    e.side === 'team' &&
                                    !e.player &&
                                    e.value === value &&
                                    (!e.stat || e.stat === c.id),
                                );
                              if (
                                scoring
                                  ? !score && !uncredited
                                  : !stats
                              )
                                return null;
                              return (
                                <Button
                                  key={c.id + value}
                                  variant="outline"
                                  className={
                                    scoring ? styles.scoring : undefined
                                  }
                                  onClick={() => {
                                    setJersey('');
                                    if (scoring && score && !stats) { void act({action:'score', side, value}); return; }
                                    if (c.scope === 'team')
                                      void act({
                                        action: 'stat',
                                        side,
                                        stat: c.id,
                                        value,
                                      });
                                    else
                                      setPick({
                                        stat: c.id,
                                        value,
                                        side,
                                        scoring,
                                        target: uncredited
                                          ? uncredited.id
                                          : undefined,
                                      });
                                  }}
                                >
                                  {uncredited ? 'Credit ' : ''}
                                  {c.id === 'score' || c.id === 'points'
                                    ? '+' + value
                                    : c.name}
                                </Button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                  {!s.finished && (score || stats) && <details ref={guestPanel} className={panel}>
                    <summary className="cursor-pointer font-semibold">One-time players</summary>
                    <form className="space-y-2" onSubmit={e => {
                      e.preventDefault();
                      void act({ action: 'newGuest', name: guestName.trim(), jersey: guestNumber });
                    }}>
                      <label>Player name<Input required maxLength={80} value={guestName} onChange={e => setGuestName(e.target.value)} /></label>
                      <label>Jersey number<Input required inputMode="numeric" pattern="[0-9]{1,3}" maxLength={3} value={guestNumber} onChange={e => setGuestNumber(e.target.value)} /></label>
                      <Button type="submit">Add to this game</Button>
                    </form>
                    {Array.from(new Map([...guests, ...s.roster.filter(p => p.guest && !p.inactive)].map(p => [p.id,p])).values()).map(p => {
                      const playing = s.roster.some(member => member.id === p.id && !member.inactive);
                      return <div key={p.id} className="flex flex-wrap items-center gap-2">
                        <strong>#{p.jersey} {p.name}</strong>
                        <Button variant="outline" onClick={() => act({action: playing ? 'removeGuest' : 'addGuest', player:p.id})}>{playing ? 'Remove from game' : 'Add to game'}</Button>
                        {guests.some(g => g.id === p.id) && <Button variant="ghost" onClick={() => {
                          if (window.confirm('Permanently delete ' + p.name + ' from saved one-time players? Recorded game stats will be kept.')) void act({action:'deleteGuest',player:p.id});
                        }}>Delete permanently</Button>}
                      </div>;
                    })}
                  </details>}
                  <div className={styles.undoBar}>
                    <Button
                      variant="outline"
                      disabled={!last}
                      onClick={() =>
                        last && act({ action: 'undo', target: last.id })
                      }
                    >
                      ↶ Undo last play
                    </Button>
                    {last && (
                      <span>
                        {teamLabel(last.side)} ·{' '}
                        {s.counters.find((c) => c.id === last.stat)?.name ||
                          'Score'}{' '}
                        +{last.value}
                        {last.player &&
                          ' · ' +
                            (last.side === 'opponent'
                              ? '#' + last.player
                              : s.roster.find((p) => p.id === last.player)
                                  ?.name || '')}
                      </span>
                    )}
                  </div>
                  <details>
                    <summary>Entries and undo</summary>
                    {(s.sequence || 0) > s.recent.length && !history && (
                      <Button
                        variant="outline"
                        onClick={async () => {
                          try {
                            setHistory(
                              (await api({ action: 'history', gameId })).sheet
                                .recent,
                            );
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        Show all entries
                      </Button>
                    )}
                    {(history || s.recent).map((e) => (
                      <div key={e.id} className="flex gap-2 items-center py-1">
                        {e.side === 'opponent' ? 'Opponent' : 'Us'} ·{' '}
                        {e.kind === 'score'
                          ? 'Score +' + e.value
                          : s.counters.find((c) => c.id === e.stat)?.name +
                            ' +' +
                            e.value}{' '}
                        {s.roster.find((p) => p.id === e.player)?.name}
                        {(score || stats) &&
                          e.kind === 'score' &&
                          e.side === 'team' &&
                          !e.player &&
                          s.counters
                            .filter((c) =>
                              [
                                'points',
                                'goal',
                                'run',
                                'kill',
                                'ace',
                                'point-winning block',
                              ].includes(c.id),
                            )
                            .map((c) => (
                              <Button
                                key={c.id}
                                variant="outline"
                                onClick={() =>
                                  setPick({
                                    stat: c.id,
                                    value: e.value,
                                    target: e.id,
                                  })
                                }
                              >
                                Credit {c.name}
                              </Button>
                            ))}
                        {(e.kind === 'score' || e.side === 'opponent'
                          ? score
                          : stats) && (
                          <Button
                            variant="ghost"
                            onClick={() =>
                              act({ action: 'undo', target: e.id })
                            }
                          >
                            Undo
                          </Button>
                        )}
                      </div>
                    ))}
                  </details>
                  {score && (
                    <Button
                      className={styles.primary}
                      onClick={() => reviewScore(s)}
                    >
                      Review & submit score
                    </Button>
                  )}
                </fieldset>
              )}
              {live && assignments}
              <details>
                <summary>Game totals</summary>
                <div className="overflow-x-auto">
                  <table>
                    <thead>
                      <tr>
                        <th>Player</th>
                        {s.counters.map((c) => (
                          <th className="p-2" key={c.id}>
                            {c.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sheetRows(s).map((r, i) => (
                        <tr key={i}>
                          <th>{r.name}</th>
                          {s.counters.map((c) => (
                            <td className="text-center" key={c.id}>
                              {r.team || c.scope === 'player'
                                ? r.values[c.id] || 0
                                : '—'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
              <div className="flex flex-wrap items-center gap-3"><ExportLayout value={layout} onChange={setLayout}/>
              <Button
                variant="outline"
                onClick={() =>
                  download(
                    (layout === 'report' ? gameReportCsv : gameCsv)([s], ownName),
                    statsFilename(ownName,s.date,opposingTeamName(s.opponent)).replace('.csv','-'+layout+'.csv'),
                  )
                }
              >
                Download game CSV
              </Button></div>
              {!s.finished && (
                <p className="text-sm text-muted-foreground">
                  After you submit the final score, reopen this game to download the branded stats PDF.
                </p>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
