import { NextRequest, NextResponse } from 'next/server';
import { verifyFirebaseToken } from '@/lib/api-auth';
import { adminDb, getAdminAuth } from '@/lib/firebase-admin';
import { isActiveTeamMembership } from '@/lib/team-membership-security';
import { checkSeasonWrite, getSeasonAuthority, seasonGameTrackingRef, SeasonClosed } from '@/lib/server-season-access';
import { eligibleAdult } from '@/lib/team-roles';
import { delegatedRole } from '@/lib/server-team-roles';
import { hasStaffRole } from '@/lib/staff-position';
import { readJsonBodyWithLimit, RequestBodyError } from '@/lib/bounded-json';
import {
  changeEntry,
  gameCsv, gameReportCsv,
  scoringCounter,
  presets,
  type Athlete,
  type Sheet,
  type Entry,
  type Counter,
} from '@/lib/team-game-stats';

const validId = (id: unknown): id is string =>
  typeof id === 'string' &&
  /^[\w-]{1,160}$/.test(id) &&
  !['__proto__', 'constructor', 'prototype'].includes(id);
class Invalid extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
function check(test: unknown, message: string, status = 400): asserts test {
  if (!test) throw new Invalid(message, status);
}

export async function POST(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const b = await readJsonBodyWithLimit<Record<string, unknown>>(req, 4096);
    check(validId(b.teamId), 'Select a team.');
    const write = !['profile','list','export','settings','view','history'].includes(String(b.action));
    const access = await getSeasonAuthority(b.teamId, auth.uid, auth.role, req.headers, write, auth);
    check(
      access && (access.isStaff || access.member),
      'Team access required.',
      403,
    );
    const root = seasonGameTrackingRef(b.teamId, access.seasonId);
    const games = root.collection('sheets');
    const coach = access.isStaff;
    const sport = String(access.teamData.sport || '');
    const assigned = (s: Sheet) =>
      s.scorekeeper === auth.uid || s.statskeeper === auth.uid;
    const identity = (d: FirebaseFirestore.DocumentSnapshot) =>
      d.get('userId') || d.id;
    if (b.action === 'profile') {
      check(validId(b.player), 'Choose a player.');
      const subject = await access.collection('members').doc(b.player).get();
      check(
        subject.exists &&
          (coach ||
            identity(subject) === auth.uid ||
            subject.get('parentId') === auth.uid),
        'Profile access required.',
        403,
      );
      const docs = await games.where('finished', '==', true).get();
      return NextResponse.json({
        lines: docs.docs
          .map((d) => d.data() as Sheet)
          .filter((s) => s.roster.some((p) => !p.guest && p.id === subject.id))
          .map((s) => ({
            date: s.date,
            opponent: s.opponent,
            id: s.id,
            counters: s.counters
              .filter((c) => c.scope === 'player')
              .map((c) => ({
                name: c.name,
                value: s.rows[subject.id]?.[c.id] || 0,
              })),
          }))
          .sort((a, b) => b.date.localeCompare(a.date)),
      });
    }
    if (b.action === 'list' || b.action === 'export') {
      const lists = coach || await delegatedRole(access,auth.uid,'scorekeeper')
        ? [await games.get()]
        : await Promise.all(
            ['scorekeeper', 'statskeeper'].map((key) =>
              games.where(key, '==', auth.uid).get(),
            ),
          );
      const sheets = [
        ...new Map(
          lists.flatMap((list) =>
            list.docs.map((doc) => [doc.id, doc.data() as Sheet] as const),
          ),
        ).values(),
      ];
      if (b.action === 'export')
        return NextResponse.json({
          csv: (b.layout === 'report' ? gameReportCsv : gameCsv)(
            sheets.filter(
              (s) =>
                s.started &&
                (!b.gameId || b.gameId === s.id) &&
                (!b.date || b.date === s.date),
            ),
            String(access.teamData.name || 'Our team'),
          ),
        });
      return NextResponse.json({
        games: sheets.map(
          ({ id, date, opponent, finished, started, startTime }) => ({
            id,
            date,
            opponent,
            finished,
            started,
            startTime: startTime || '',
          }),
        ),
      });
    }
    if (b.action === 'settings' || b.action === 'custom') {
      check(coach, 'Coach access required.', 403);
      const counters = await adminDb.runTransaction(async (tx) => {
        if (write) await checkSeasonWrite(tx, access);
        const snap = await tx.get(root);
        let list: Counter[] = snap.data()?.custom || [];
        if (b.action === 'settings') return list;
        check(validId(b.id), 'Choose a counter.');
        const existing = list.find((c) => c.id === b.id);
        if (b.retire) list = list.filter((c) => c.id !== b.id);
        else {
          check(
            typeof b.name === 'string' &&
              b.name.trim().length &&
              b.name.trim().length <= 32,
            'Use a name of 1–32 characters.',
          );
          const name = b.name.trim();
          check(
            ![...presets(sport), ...list].some(
              (c) =>
                c.id !== b.id && c.name.toLowerCase() === name.toLowerCase(),
            ),
            'Choose a distinct name.',
          );
          check(
            existing || list.length < 3,
            'Retire a counter before adding another.',
          );
          check(
            b.id.startsWith('custom-') &&
              (b.scope === 'team' || b.scope === 'player'),
            'Choose a counter type.',
          );
          list = [
            ...list.filter((c) => c !== existing),
            {
              id: b.id,
              name,
              scope: existing?.scope || b.scope,
              weight: 1,
              custom: true,
            },
          ];
        }
        tx.set(root, { custom: list }, { merge: true });
        return list;
      });
      return NextResponse.json({ counters });
    }
    check(validId(b.gameId), 'Select a scheduled game.');
    const ref = games.doc(b.gameId);
    let guests: Athlete[] = [];
    const sheet = await adminDb.runTransaction(async (tx) => {
      if (write) await checkSeasonWrite(tx, access);
      const [snap, event] = await Promise.all([
        tx.get(ref),
        tx.get(access.collection('events').doc(ref.id)),
      ]);
      check(
        snap.exists || event.get('eventType') === 'game',
        'Scheduled game unavailable.',
        404,
      );
      const s: Sheet = snap.exists
        ? (snap.data() as Sheet)
        : {
            id: ref.id,
            date: String(event.get('date') || '').slice(0, 10),
            opponent: String(
              event.get('opponent') || event.get('title') || 'Opponent',
            ),
            startTime: String(event.get('startTime') || ''),
            sport: String(event.get('sport') || sport),
            scorekeeper: '',
            statskeeper: '',
            periods: 4,
            period: 1,
            started: false,
            finished: false,
            counters: [],
            roster: [],
            score: 0,
            opponentScore: 0,
            totals: {},
            rows: {},
            fouls: {},
            recent: [],
          };
      if (event.exists) {
        const location = event.get('location');
        s.location = typeof location === 'string' ? location.trim() : '';
      }
      s.isHome ??=
        typeof event.get('isHome') === 'boolean'
          ? event.get('isHome')
          : !String(event.get('title') || '').includes('@');
      const seasonScore = !coach && await delegatedRole(access,auth.uid,'scorekeeper',tx);
      check(coach || seasonScore || assigned(s), 'Game assignment required.', 403);
      // Add the new standard counter to live basketball sheets while preserving final box scores.
      if (s.started && !s.finished && /basketball/i.test(s.sport) && !s.counters.some(c => c.id === 't-foul' || c.name.toLowerCase() === 't-foul')) {
        const technical = presets(s.sport).find(c => c.id === 't-foul');
        if (technical) s.counters.splice(s.counters.findIndex(c => c.id === 'foul') + 1, 0, technical);
      }
      let settings: FirebaseFirestore.DocumentData | undefined;
      let defaultSport = '';
      if (!s.started && (b.action === 'view' || b.action === 'start')) {
        settings = (await tx.get(root)).data() || {};
        defaultSport = settings.defaultSport || '';
        if (!defaultSport) {
          // Older sheets have no saved preference. Recover the first live sheet,
          // excluding score-only submissions and sheets created for assignments.
          const prior = await tx.get(games.where('started','==',true));
          const first = prior.docs.filter(d => {
            const g = d.data() as Sheet;
            return (!g.finished || g.roster.length || g.counters.length) &&
              (g.sport === 'Other' || presets(g.sport).length > 0);
          }).sort((a,b) => (a.createTime?.toMillis() || 0) - (b.createTime?.toMillis() || 0))[0];
          defaultSport = first?.get('sport') || '';
        }
        s.sport = defaultSport || s.sport;
      }
      const guestSettings = settings || (await tx.get(root)).data();
      guests = guestSettings?.guests || [];
      if (b.action === 'view') {
        if (!s.started) {
          const previous = await tx.get(
            access.collection('games').where('eventId', '==', ref.id).limit(1),
          );
          if (!previous.empty) {
            s.score = Number(previous.docs[0].get('myScore')) || 0;
            s.opponentScore =
              Number(previous.docs[0].get('opponentScore')) || 0;
          }
        }
        return s;
      }
      if (b.action === 'history') {
        const entries = await tx.get(
          ref.collection('entries').orderBy('sequence', 'desc'),
        );
        return {
          ...s,
          recent: entries.docs
            .filter((d) => !d.get('undone'))
            .map((d) => d.data() as Entry),
        };
      }
      check(validId(b.requestId), 'Request ID required.');
      const receipt = ref.collection('requests').doc(b.requestId);
      if ((await tx.get(receipt)).exists) return s;
      const score = coach || seasonScore || s.scorekeeper === auth.uid;
      const stats =
        coach ||
        seasonScore || s.statskeeper === auth.uid;
      const actor = auth.uid;
      check(!s.finished || coach, 'Only a coach can change a finished game.',403);
      if (b.action === 'venue') {
        check(
          (score || coach) && typeof b.isHome === 'boolean',
          'Scorekeeper required.',
          403,
        );
        s.isHome = b.isHome;
      } else if (b.action === 'assign') {
        check(coach, 'Coach access required.', 403);
        const members = (await tx.get(access.collection('members'))).docs.filter(
          (d) => isActiveTeamMembership(d.data()) && !!d.get('userId') && (hasStaffRole(d.data()) || d.get('enrollmentRole')==='parent' || /^(parent|guardian)$/i.test(String(d.get('position')||''))) && d.get('isMinor')!==true,
        );
        for (const key of ['scorekeeper', 'statskeeper'] as const) {
          check(
            typeof b[key] === 'string' &&
              (!b[key] || members.some((d) => identity(d) === b[key])),
            'Select an active member.',
          );
          if (b[key]) {
            const candidate=await getAdminAuth().getUser(String(b[key]));
            const profile=await tx.get(adminDb.collection('users').doc(String(b[key])));
            check(candidate.emailVerified && !candidate.disabled && eligibleAdult(profile.data(),members.find(d=>identity(d)===b[key])!.data()), 'Choose a verified adult team member.');
          }
          s[key] = String(b[key]);
        }
        if (!s.started) s.periods = b.periods === 2 ? 2 : 4;
      } else {
        const wasStarted = s.started;
        if (!s.started) {
          if (b.sport !== undefined) {
            check(
              typeof b.sport === 'string' &&
                (presets(b.sport).length > 0 || b.sport === 'Other'),
              'Choose a supported sport.',
            );
            s.sport = b.sport;
          }
          s.counters = [
            ...presets(s.sport),
            ...((settings || (await tx.get(root)).data())?.custom || []),
          ];
          const members = (await tx.get(access.collection('members'))).docs;
          s.roster = members
            .filter(
              (d) =>
                isActiveTeamMembership(d.data()) &&
                !hasStaffRole(d.data()) &&
                !/parent|guardian/i.test(
                  [d.get('enrollmentRole'), d.get('position')].join(' '),
                ),
            )
            .map((d) => ({
              id: d.id,
              name: String(d.get('name') || 'Player'),
              jersey: String(d.get('jersey') || ''),
            }));
          const previous = await tx.get(
            access.collection('games').where('eventId', '==', ref.id).limit(1),
          );
          if (!previous.empty) {
            const old = previous.docs[0];
            s.resultId = old.id;
            s.score = Number(old.get('myScore')) || 0;
            s.opponentScore = Number(old.get('opponentScore')) || 0;
          }
          s.started = true;
        }
        check(
          !s.finished || coach,
          'A coach can correct a finished game.',
          403,
        );
        if (['newGuest','addGuest','removeGuest','deleteGuest'].includes(String(b.action))) {
          check((score || stats) && wasStarted && !s.finished, 'A live game is required.');
          let guest = guests.find(p => p.id === b.player);
          if (b.action === 'newGuest') {
            check(typeof b.name === 'string' && b.name.trim() && b.name.length <= 80 &&
              typeof b.jersey === 'string' && /^[0-9]{1,3}$/.test(b.jersey), 'Enter a name and jersey number.');
            guest = { id: 'guest-' + crypto.randomUUID(), name: b.name.trim(), jersey: b.jersey, guest: true };
            guests = [...guests, guest];
            tx.set(root, { guests }, { merge: true });
          }
          if (b.action === 'removeGuest' || b.action === 'deleteGuest') {
            const participant = s.roster.find(p => p.guest && p.id === b.player);
            if (participant) participant.inactive = true;
            if (b.action === 'deleteGuest') {
              guests = guests.filter(p => p.id !== b.player);
              tx.set(root, { guests }, { merge: true });
            }
          } else {
            check(guest, 'This one-time player is no longer available.');
            const participant = s.roster.find(p => p.id === guest.id);
            if (participant) participant.inactive = false;
            else s.roster.push({...guest});
          }
        } else if (b.action === 'finish') {
          check(score, 'Scorekeeper required.', 403);
          if (
            b.finalScore !== undefined ||
            b.finalOpponentScore !== undefined
          ) {
            check(
              [b.finalScore, b.finalOpponentScore].every(
                (v) =>
                  typeof v === 'number' &&
                  Number.isInteger(v) &&
                  v >= 0 &&
                  v <= 999,
              ),
              'Enter both scores from 0 to 999.',
            );
            check(
              b.expectedSequence === (s.sequence || 0) &&
                b.expectedStarted === wasStarted &&
                (b.expectedRevision === undefined ||
                  b.expectedRevision === (s.revision || 0)) &&
                (!s.finished || coach),
              'The game changed. Review the current score before submitting.',
              409,
            );
            s.score = Number(b.finalScore);
            s.opponentScore = Number(b.finalOpponentScore);
            if (!wasStarted) {
              s.roster = [];
              s.counters = [];
            }
          }
          s.finished = true;
        } else if (b.action === 'period') {
          check(
            score &&
              Number.isInteger(b.period) &&
              Number(b.period) >= 1 &&
              Number(b.period) <= 20,
            'Choose a valid period.',
          );
          s.period = Number(b.period);
        } else if (b.action === 'undo' || b.action === 'credit') {
          check(validId(b.target), 'Select an entry.');
          const oldRef = ref.collection('entries').doc(b.target);
          const oldDoc = await tx.get(oldRef);
          const old = oldDoc.data() as Entry & { undone?: boolean };
          check(old && !old.undone, 'Entry already removed.', 409);
          check(
            old.kind === 'score'
              ? score || (b.action === 'credit' && stats)
              : stats || (score && old.side === 'opponent'),
            'Assignment required.',
            403,
          );
          if (b.action === 'undo' && old.kind === 'score')
            check(
              (old.side === 'team' ? s.score : s.opponentScore) >= old.value,
              'Correct the final score to change this entry.',
              409,
            );
          changeEntry(s, old, -1);
          if (b.action === 'undo') {
            tx.update(oldRef, { undone: true });
            s.recent = s.recent.filter((e) => e.id !== old.id);
          } else {
            check(
              stats &&
                old.kind === 'score' &&
                old.side === 'team' &&
                !old.player &&
                (!old.stat || old.stat === b.stat),
              'Credit already assigned or unavailable.',
              409,
            );
            const counter = s.counters.find(
              (c) => c.id === b.stat && !c.custom && scoringCounter(c.id),
            );
            check(
              counter && s.roster.some((p) => !p.inactive && p.id === b.player),
              'Choose a scorer.',
            );
            old.stat = counter.id;
            old.player = String(b.player);
            changeEntry(s, old, 1);
            tx.update(oldRef, { stat: old.stat, player: old.player });
            s.recent = s.recent.map((e) => (e.id === old.id ? old : e));
          }
        } else if (b.action === 'score' || b.action === 'stat') {
          check(b.action === 'stat' ? stats : score && (stats || (!b.player && !b.stat)), 'Assignment required.', 403);
          const side = b.side === 'opponent' ? 'opponent' : 'team';
          const entry: Entry = {
            id: b.requestId,
            kind: b.action,
            side,
            value: Number(b.value),
            stat: '',
            player: '',
            period: s.period,
            actor,
          };
          const basketball = /basketball/i.test(s.sport);
          if (
            b.action === 'score' &&
            b.stat === 'score' &&
            !s.counters.some((c) => scoringCounter(c.id))
          ) {
            s.counters.push({
              id: 'score',
              name: 'Score',
              scope: 'player',
              weight: 1,
            });
          }
          const c = s.counters.find((c) => c.id === b.stat);
          if (b.action === 'score') {
            check(
              score && (basketball ? [1, 2, 3] : [1]).includes(entry.value),
              'Invalid scoring action.',
            );
            if (b.stat)
              check(
                c && !c.custom && scoringCounter(c.id),
                'Choose a scoring stat.',
              );
          } else {
            check(
              c &&
                (stats ||
                  (score &&
                    side === 'opponent' &&
                    basketball &&
                    ['foul', 't-foul'].includes(c.id))) &&
                (side === 'team' || !c.custom),
              'Invalid stat action.',
            );
            check(
              (c.id === 'points' ? [1, 2, 3] : [1]).includes(entry.value),
              'Invalid count.',
            );
          }
          if (c) entry.stat = c.id;
          if (b.player) {
            check(
              c?.scope === 'player' &&
                typeof b.player === 'string' &&
                (side === 'team'
                  ? s.roster.some((p) => !p.inactive && p.id === b.player)
                  : /^[0-9]{1,3}$/.test(b.player)),
              'Choose a valid player or jersey.',
            );
            entry.player = b.player;
          } else if (
            b.action === 'stat' &&
            side === 'team' &&
            c?.scope === 'player'
          ) {
            check(['foul', 't-foul', 'turnover'].includes(c.id), 'Choose a player.');
          }
          changeEntry(s, entry, 1);
          s.sequence = (s.sequence || 0) + 1;
          tx.create(ref.collection('entries').doc(entry.id), {
            ...entry,
            sequence: s.sequence,
          });
          s.recent = [entry, ...s.recent].slice(0, 40);
        } else check(b.action === 'start', 'Unknown action.');
      }
      if (s.finished && !['assign', 'venue'].includes(String(b.action))) {
        const resultId = s.resultId || 'tracked_' + ref.id;
        tx.set(
          access.collection('games').doc(resultId),
          {
            id: resultId,
            teamId: b.teamId,
            eventId: s.id,
            opponent: s.opponent,
            date: s.date,
            myScore: s.score,
            opponentScore: s.opponentScore,
            result:
              s.score === s.opponentScore
                ? 'Tie'
                : s.score > s.opponentScore
                  ? 'Win'
                  : 'Loss',
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        );
      }
      s.revision = (s.revision || 0) + 1;
      if (b.action === 'start' && settings && !settings.defaultSport && (s.sport === 'Other' || presets(s.sport).length)) {
        tx.set(root,{defaultSport: defaultSport || s.sport},{merge:true});
      }
      tx.set(ref, s);
      tx.create(receipt, { actor });
      return s;
    });
    return NextResponse.json({ sheet, guests });
  } catch (err) {
    if (err instanceof SeasonClosed) return NextResponse.json({error:err.message},{status:409});
    if (err instanceof Invalid || err instanceof RequestBodyError)
      return NextResponse.json({ error: err.message }, { status: err.status });
    console.error('Game tracking failed', err);
    return NextResponse.json(
      { error: 'Could not load or save game stats.' },
      { status: 500 },
    );
  }
}
