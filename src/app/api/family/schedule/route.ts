import { NextRequest, NextResponse } from 'next/server';
import { verifyFirebaseToken } from '@/lib/api-auth';
import { adminDb } from '@/lib/firebase-admin';
import { currentSeasonWorkspace } from '@/lib/server-current-season';

const fields = ['title','date','startTime','arrivalMinutes','endTime','endDate','location','description','eventType','type','opponent','isHome','isCompleted','status','sourceGameId','eventId','team1','team2','time','homeScore','awayScore','team1Score','team2Score'];

export async function GET(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  const teamId = req.nextUrl.searchParams.get('teamId') || '';
  const denied = () => NextResponse.json({error: 'Schedule unavailable.'}, {status: 403});
  if (!auth.emailVerified || !/^[\w-]{1,200}$/.test(teamId)) return denied();
  const result = await adminDb.runTransaction(async tx => {
    const children = await tx.get(adminDb.collection('players').where('parentId','==',auth.uid));
    const linked = children.docs.filter(child => !child.get('isDeleted') && child.get('joinedTeamIds')?.includes(teamId));
    if (!linked.length) return null;
    const season = await currentSeasonWorkspace(teamId, tx);
    const members = season.collection('members');
    let authorized = false;
    for (const child of linked) {
      const uid = child.get('userId');
      const matches = await Promise.all([tx.get(members.where('playerId','==',child.id)), ...(uid ? [tx.get(members.where('userId','==',uid))] : [])]);
      authorized = matches.some(rows => rows.docs.some(row => !row.get('isDeleted') && !['removed','inactive'].includes(row.get('status')) &&
        (!row.get('playerId') || row.get('playerId') === child.id) && (!row.get('userId') || row.get('userId') === uid) &&
        (!row.get('parentId') || row.get('parentId') === auth.uid)));
      if (authorized) break;
    }
    if (!authorized) return null;
    const read = async (kind: string) => (await tx.get(season.collection(kind))).docs
      .filter(row => !row.get('isDeleted') && (!row.get('teamId') || row.get('teamId') === teamId))
      .map(row => ({ id: row.id, teamId, ...Object.fromEntries(fields.flatMap(field => {
        const value = row.get(field);
        return ['string','number','boolean'].includes(typeof value) ? [[field, value]] : [];
      })) }));
    const [events, games] = await Promise.all([read('events'), read('games')]);
    return {events, games};
  });
  return result ? NextResponse.json(result, {headers: {'Cache-Control':'private, no-store'}}) : denied();
}
