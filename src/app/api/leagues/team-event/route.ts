import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { adminDb } from '@/lib/firebase-admin';
import { verifyFirebaseToken } from '@/lib/api-auth';
import { resolveCompetitionAuthority } from '@/lib/server-competition-authority';
import { readJsonBodyWithLimit, RequestBodyError } from '@/lib/server-request-guards';
import { teamSeasonPath } from '@/lib/season-path';
import { matchLeagueNames } from '@/lib/league-team-name';

const identifier = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,200}$/.test(value);
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const digest = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 32);

export async function POST(request: NextRequest) {
  const auth = await verifyFirebaseToken(request);
  if (auth instanceof Response) return auth;
  try {
    const body = await readJsonBodyWithLimit<Record<string, unknown>>(request, 8192);
    const { teamId, leagueId, eventId, seasonId = 'original' } = body;
    if (!identifier(teamId)) return fail('Choose a team.');
    const authority = { actorUid: auth.uid, actorRole: auth.role, teamId };
    if (body.action === 'list') {
      await resolveCompetitionAuthority(authority);
      const snapshot = await adminDb.collection('leagues').where('tenantId', '==', teamId).get();
      return NextResponse.json({ leagues: snapshot.docs.filter(d => !d.get('isArchived'))
        .map(d => ({ id: d.id, name: [d.get('name') || 'League', d.get('divisionTitle')].filter(Boolean).join(' · ') })).sort((a,b) => a.name.localeCompare(b.name)) });
    }
    if (body.action !== 'add' || !identifier(leagueId) || !identifier(eventId) || !identifier(seasonId)) return fail('Choose a league and a scheduled activity.');
    return await adminDb.runTransaction(async transaction => {
      await resolveCompetitionAuthority({ ...authority, leagueId, transaction });
      const leagueRef = adminDb.collection('leagues').doc(leagueId);
      const teamRef = adminDb.collection('teams').doc(teamId);
      const eventRef = adminDb.doc(teamSeasonPath(teamId, seasonId, 'events', eventId).join('/'));
      const [leagueDoc, teamDoc, source] = await transaction.getAll(leagueRef, teamRef, eventRef);
      const league = leagueDoc.data()!;
      const event = source.data();
      if (league.isArchived) return fail('This league is archived.', 409);
      if (!event || event.isArchived || !['practice','game'].includes(event.eventType)) return fail('Select a scheduled game or practice.', 404);
      if (event.leagueId) return event.leagueId === leagueId ? NextResponse.json({ name: league.name }) : fail('This activity already belongs to another league.', 409);
      const teams = { ...league.teams };
      const activityId = digest(eventRef.path);
      const sides = [{ side: 'team', name: String(teamDoc.get('teamName') || teamDoc.get('name') || '').trim(), id: teamId }];
      const opponent = String(event.opponent || body.opponent || '').trim();
      if (event.eventType === 'game' && !opponent) return fail('Enter the opposing team’s name.');
      if (opponent) sides.push({ side: 'opponent', name: opponent, id: 'manual_' + digest(leagueId + ':' + activityId) });
      const decisions = (body.choices || {}) as Record<string,string>;
      const participants: { id: string; name: string }[] = [];
      for (const side of sides) {
        if (!side.name || side.name.length > 160) return fail('Use a team name between 1 and 160 characters.');
        const available = Object.entries(teams).filter(([id]) => !participants.some(p => p.id === id))
          .map(([id, value]) => ({ id, name: String((value as {teamName?: string}).teamName || '') }));
        const { exact, matches } = matchLeagueNames(side.name, available);
        let id = side.id;
        if (!(side.side === 'team' && teams[id])) {
          if (exact.length === 1) id = exact[0].id;
          else if (matches.length) {
            const choice = decisions[side.side];
            if (choice !== 'new' && !matches.some(m => m.id === choice)) {
              return NextResponse.json({ review: { side: side.side, name: side.name, matches: matches.map(({id,name})=>({id,name})) } });
            }
            if (choice !== 'new') id = choice;
          }
        }
        if (!teams[id]) teams[id] = { teamName: side.name, status: 'assigned', manual: side.side === 'opponent', wins: 0, losses: 0, ties: 0, points: 0 };
        participants.push({ id, name: teams[id].teamName });
      }
      const activity = { eventId, seasonId, teamId, title: event.title || '', type: event.eventType, date: event.date || '', time: event.startTime || '', location: event.location || '', participants, isHome: event.isHome !== false };
      transaction.update(leagueRef, { teams, memberTeamIds: Array.from(new Set([...(league.memberTeamIds || []), teamId])),
        ['linkedActivities.' + activityId]: activity, lifecycleVersion: (league.lifecycleVersion || 0) + 1 });
      transaction.update(eventRef, { leagueId, leagueName: league.name, isLeagueGame: event.eventType === 'game', leagueParticipantIds: participants.map(p => p.id), ...(opponent ? { opponent: participants[1].name } : {}) });
      return NextResponse.json({ name: league.name });
    });
  } catch (err) {
    if (err instanceof RequestBodyError) return fail(err.message, err.status);
    if (err instanceof Error && err.message.startsWith('Forbidden competition')) return fail('Only staff of the team that runs this league can add an activity.', 403);
    console.error('[league team event]', err);
    return fail('The activity could not be linked. Please try again.', 500);
  }
}
