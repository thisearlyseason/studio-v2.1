import { generateTournamentSchedule } from '@/lib/scheduler-utils';
import type { ParentDemoFamily } from '@/lib/parent-demo-family';
import { COACHING_STAFF, PLAYER_POOLS, demoTeamResources } from '@/lib/demo-team-resources';
import { sportForDemoVariant } from '@/lib/demo-plan-config';

/**
 * Sanitizes objects for Firestore by removing undefined values recursively.
 */
const clean = (obj: any): any => {
  if (Array.isArray(obj)) return obj.map(v => clean(v));
  if (obj !== null && typeof obj === 'object') {
    const newObj: any = {};
    Object.keys(obj).forEach(key => {
      const val = obj[key];
      if (val !== undefined) {
        newObj[key] = clean(val);
      }
    });
    return newObj;
  }
  return obj ?? null;
};

/**
 * STATIC BLUEPRINTS
 * Using fixed content for stable resets.
 */
const GET_DEMO_DATA = (
  teamId: string,
  userId: string,
  teamSuffix: string = '',
  teamName: string = '',
  teamIndex: number = 0,
  includeCurrentUserInStaffChat = true,
  resourcesCommitted = false,
) => {
  const staff = COACHING_STAFF[teamIndex % COACHING_STAFF.length];
  const playerPool = PLAYER_POOLS[teamIndex % PLAYER_POOLS.length];
  const now = new Date();
  const day = (d: number) => new Date(now.getTime() + d * 86400000).toISOString();
  const localDay = (d: number) => {
    const value = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    return [
      value.getFullYear(),
      String(value.getMonth() + 1).padStart(2, '0'),
      String(value.getDate()).padStart(2, '0'),
    ].join('-');
  };
  
  const yesterday = day(-1);
  const weekAgo = day(-7);
  const tomorrow = day(1);
  const later = day(2);
  const day3 = day(3);
  const day4 = day(4);

  return {
    members: [
      // Head coach (unique per team via staff pool)
      { id: `m1_${teamId}`, userId: `u1_${teamId}`, playerId: `p_u1_${teamId}`, name: staff.headName, role: 'Admin', position: 'Head Coach', jersey: 'HC', medicalClearance: true, amountOwed: 0, feesPaid: true, totalFees: 0, email: staff.headEmail, avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${staff.headAvatar}` },
      // Assistant coach (unique per team via staff pool)
      { id: `m2_${teamId}`, userId: `u2_${teamId}`, playerId: `p_u2_${teamId}`, name: staff.asstName, role: 'Admin', position: 'Assistant Coach', jersey: 'AC', medicalClearance: true, amountOwed: 0, feesPaid: true, totalFees: 0, email: staff.asstEmail, avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${staff.asstAvatar}` },
      // Players from unique pool
      ...playerPool.map((p, idx) => ({
        id: `m${idx + 3}_${teamId}`,
        userId: `u${idx + 3}_${teamId}`,
        playerId: `p_u${idx + 3}_${teamId}`,
        name: p.name,
        role: 'Member',
        position: p.position,
        jersey: p.jersey,
        medicalClearance: true,
        amountOwed: p.amountOwed,
        feesPaid: p.feesPaid,
        totalFees: 1250,
        email: `${p.avatar}@example.com`,
        parentEmail: `parent.${p.avatar}@example.com`,
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${p.avatar}`,
        gradYear: p.gradYear,
        gpa: p.gpa,
        school: p.school,
      })),
    ],
    games: [
      { id: `g1_${teamId}`, opponent: 'City Strikers', date: day(-21), myScore: 8, opponentScore: 4, result: 'Win', location: 'Apex Performance Center – Main Arena', notes: 'Dominant performance. Scored 4 in the first half.' },
      { id: `g2_${teamId}`, opponent: 'North Hawks', date: day(-14), myScore: 11, opponentScore: 11, result: 'Tie', location: 'Memorial Stadium – Field A', notes: 'Strong first half, tied late in closing minutes.' },
      { id: `g3_${teamId}`, opponent: 'Eastside Tigers', date: day(-7), myScore: 14, opponentScore: 6, result: 'Win', location: 'Apex Performance Center – Practice Field B', notes: 'Best performance of the season.' },
      { id: `g4_${teamId}`, opponent: 'Lakewood Ravens', date: day(-4), myScore: 5, opponentScore: 9, result: 'Loss', location: 'West Complex – Court 2', notes: 'Struggled in second half. Conditioning focus needed.' },
      { id: `g5_${teamId}`, opponent: 'Summit Lions', date: day(-2), myScore: 18, opponentScore: 12, result: 'Win', location: 'Apex Performance Center – Main Arena', notes: 'Great team effort all around.' }
    ],
    events: [
      { 
        id: `tourn_${teamId}`, 
        teamId, 
        title: `${teamSuffix || 'Regional'} Championship Tournament`, 
        eventType: 'tournament', 
        isTournament: true, 
        date: tomorrow, 
        endDate: day3, 
        location: 'Premier Sports Park', 
        description: 'Elite multi-day tournament for top-tier squads.', 
        tournamentTeams: [teamName || `Team ${teamSuffix || 'A'}`, 'Thunder', 'Storm', 'Shadows', 'Lions', 'Eagles', 'Tigers', 'Bears'], 
        multiDaySchedule: [
          { day: 1, title: 'Opening Rounds', date: tomorrow },
          { day: 2, title: 'Semi-Finals', date: later },
          { day: 3, title: 'Finals Day', date: day3 }
        ],
        refereePool: [
          { id: `ref_1_${teamId}`, name: 'Marcus Webb', email: 'marcus.webb@officials.org', phone: '555-0141', certLevel: 'National', notes: 'Head referee. Available all 3 days.' },
          { id: `ref_2_${teamId}`, name: 'Dana Holloway', email: 'd.holloway@officials.org', phone: '555-0182', certLevel: 'State', notes: 'Experienced center ref. Available Day 1 & 2 only.' },
          { id: `ref_3_${teamId}`, name: 'Jordan Park', email: 'j.park@officials.org', phone: '555-0233', certLevel: 'Regional', notes: 'Line judge specialist.' },
          { id: `ref_4_${teamId}`, name: 'Sam Torres', email: 's.torres@officials.org', phone: '555-0274', certLevel: 'State', notes: 'Certified in double-elimination formats.' },
          { id: `ref_5_${teamId}`, name: 'Casey Nguyen', email: 'c.nguyen@officials.org', phone: '555-0315', certLevel: 'Regional', notes: 'New to program — covering Day 3 finals.' }
        ],
        tournamentTeamsData: [
          { id: `tt_0`, name: teamName || `Team ${teamSuffix || 'A'}`, coach: `Coach ${teamSuffix || 'A'}`, email: 'coach.a@example.com', source: 'manual', complianceStatus: 'verified' },
          { id: `tt_1`, name: 'Thunder', coach: 'Mike Thunder', email: 'mike@thunder.com', source: 'manual', complianceStatus: 'verified' },
          { id: `tt_2`, name: 'Storm', coach: 'Sarah Storm', email: 'sarah@storm.com', source: 'manual', complianceStatus: 'pending' },
          { id: `tt_3`, name: 'Shadows', coach: 'Dave Shadow', email: 'dave@shadows.com', source: 'manual', complianceStatus: 'verified' },
          { id: `tt_4`, name: 'Lions', coach: 'Tim Lion', email: 'tim@lions.com', source: 'manual', complianceStatus: 'verified' },
          { id: `tt_5`, name: 'Eagles', coach: 'Jane Eagle', email: 'jane@eagles.com', source: 'manual', complianceStatus: 'verified' },
          { id: `tt_6`, name: 'Tigers', coach: 'Leo Tiger', email: 'leo@tigers.com', source: 'manual', complianceStatus: 'verified' },
          { id: `tt_7`, name: 'Bears', coach: 'Bear Brown', email: 'bear@bears.com', source: 'manual', complianceStatus: 'verified' },
        ],
        tournamentGames: generateTournamentSchedule({
          teams: [
            { id: teamId, name: teamName || `Team ${teamSuffix || 'A'}` },
            { id: 'tt_1', name: 'Thunder' },
            { id: 'tt_2', name: 'Storm' },
            { id: 'tt_3', name: 'Shadows' },
            { id: 'tt_4', name: 'Lions' },
            { id: 'tt_5', name: 'Eagles' },
            { id: 'tt_6', name: 'Tigers' },
            { id: 'tt_7', name: 'Bears' }
          ],
          fields: ['Main Arena', 'Championship Field', 'Field 1'],
          startDate: localDay(1),
          endDate: localDay(3),
          startTime: '08:00',
          endTime: '20:00',
          gameLength: 60,
          breakLength: 15,
          tournamentType: 'double_elimination'
        }).map((g, idx) => {
          const completed = idx < 4;

          // Cycle through all 5 pool members deterministically for every game
          const allRefs = [
            { refereeId: `ref_1_${teamId}`, refereeName: 'Marcus Webb' },
            { refereeId: `ref_2_${teamId}`, refereeName: 'Dana Holloway' },
            { refereeId: `ref_3_${teamId}`, refereeName: 'Jordan Park' },
            { refereeId: `ref_4_${teamId}`, refereeName: 'Sam Torres' },
            { refereeId: `ref_5_${teamId}`, refereeName: 'Casey Nguyen' },
          ];
          const refAssignment = allRefs[idx % allRefs.length];

          return {
            ...g,
            ...refAssignment,
            isCompleted: completed,
            score1: completed ? [5, 4, 8, 10][idx] : 0,
            score2: completed ? [2, 6, 1, 9][idx] : 0,
            matchTeamIds: [g.team1Id, g.team2Id].filter(Boolean)
          };
        }),
        teamAgreements: {
          [teamName || `Team ${teamSuffix || 'A'}`]: { signedAt: yesterday, signatureCount: 15, captainName: staff.headName },
          'Thunder': { signedAt: day(-2), signatureCount: 12, captainName: 'Mike Thunder' },
          'Shadows': { signedAt: day(-3), signatureCount: 14, captainName: 'Dave Shadow' },
          'Lions': { signedAt: day(-1), signatureCount: 11, captainName: 'Tim Lion' },
          'Eagles': { signedAt: yesterday, signatureCount: 16, captainName: 'Jane Eagle' }
        }
      },
      { id: `lg1_${teamId}`, teamId, title: `League Match vs City Wildcats`, eventType: 'game', isLeagueGame: true, date: tomorrow, startTime: '06:00 PM', location: 'Memorial Field', description: 'Primary season league match.', matchTeamIds: [teamId, 'wildcats_id'] },
      { id: `lg2_${teamId}`, teamId, title: `League Match vs Metro Stars`, eventType: 'game', isLeagueGame: true, date: later, startTime: '12:00 PM', location: 'City Park', description: 'Second league fixture of the week.', matchTeamIds: [teamId, 'stars_id'] },
      { id: `prac1_${teamId}`, teamId, title: `Team Tactical Session`, eventType: 'practice', date: later, startTime: '03:30 PM', location: 'West Fields', description: 'Drill-focused training session.', drillIds: [`d1_${teamId}`] },
      { id: `prac2_${teamId}`, teamId, title: `Conditioning Lab`, eventType: 'practice', date: tomorrow, startTime: '04:00 PM', location: 'Field 4', description: 'Strength and focus drills.', drillIds: [`d2_${teamId}`] },
      { id: `prac3_${teamId}`, teamId, title: `Morning Skills`, eventType: 'practice', date: day3, startTime: '07:30 AM', location: 'Main Gym', description: 'Voluntary skills session.' },
      { id: `meet_${teamId}`, teamId, title: `Strategy Review`, eventType: 'meeting', date: day(2), startTime: '07:00 PM', location: 'Clubhouse', description: 'Film study and strategy review.' }
    ],
    eventBrackets: [
      {
        eventId: `tourn_${teamId}`,
        brackets: [
          { 
            id: 'b1', 
            title: 'Elite Series Bracket', 
            matchups: {
              "1": { match: 1, round: 'WB Quarterfinals', team1: teamName || 'Squad', team2: 'Thunder', score1: 5, score2: 2, status: 'Completed', winner: teamName || 'Squad' },
              "2": { match: 2, round: 'WB Quarterfinals', team1: 'Storm', team2: 'Shadows', score1: 4, score2: 6, status: 'Completed', winner: 'Shadows' },
              "3": { match: 3, round: 'WB Quarterfinals', team1: 'Lions', team2: 'Eagles', score1: 8, score2: 1, status: 'Completed', winner: 'Lions' },
              "4": { match: 4, round: 'WB Quarterfinals', team1: 'Tigers', team2: 'Bears', score1: 10, score2: 9, status: 'Completed', winner: 'Tigers' },
              "5": { match: 5, round: 'WB Semi-Finals', team1: teamName || 'Squad', team2: 'Shadows', status: 'Scheduled' },
              "6": { match: 6, round: 'WB Semi-Finals', team1: 'Lions', team2: 'Tigers', status: 'Scheduled' }
            }
          }
        ]
      }
    ],
    ...demoTeamResources(teamId, userId, teamIndex, now, resourcesCommitted),
    feed: [
      { id: `p1_${teamId}`, type: 'user', content: `Focus for Saturday, ${teamSuffix || 'the'} squad!`, author: { name: staff.headName }, authorId: `u1_${teamId}`, createdAt: yesterday, likes: [userId] },
      { id: `p2_${teamId}`, type: 'user', content: `Great game last night! Highlights are up.`, author: { name: playerPool[0].name }, authorId: `u3_${teamId}`, createdAt: day(-2), likes: [userId] }
    ],
    incidents: [
      { id: `inc1_${teamId}`, teamId, title: 'Ankle Sprain - Grade 1', date: yesterday, time: '3:45 PM', location: 'Practice Court B', description: 'Player landed awkwardly after a contested jump. Immediate swelling noted.', emergencyServicesCalled: false, severity: 'minor', treatmentProvided: 'RICE protocol initiated. Assisted to clubhouse. Follow-up with physio required.', witnesses: `Coach ${staff.headName}, ${playerPool[1]?.name || 'Team Player'}`, reportedBy: staff.headName, followUpRequired: true, weatherConditions: 'Indoors', equipmentInvolved: 'Ankle Brace (Active)' },
      { id: `inc2_${teamId}`, teamId, title: 'Heat Protocol Precedence', date: weekAgo, time: '11:00 AM', location: 'Field 7', description: 'Extended exposure led to early signs of heat fatigue.', emergencyServicesCalled: false, severity: 'minor', treatmentProvided: 'Mandatory hydration break and shade recovery.', reportedBy: staff.headName, actionsTaken: 'Scheduled breaks increased for remaining session.' }
    ],
    files: [
      { id: `f1_${teamId}`, name: 'Season Strategy Playbook.pdf', type: 'pdf', size: '2.4 MB', sizeBytes: 2516582, url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', category: 'Playbook', description: 'Full season tactical overview and formation guides.', date: now.toISOString() },
      { id: `f2_${teamId}`, name: 'Medical Clearance Forms 2024.pdf', type: 'pdf', size: '841 KB', sizeBytes: 861184, url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', category: 'Medical', description: 'Pre-season physicals and clearance documentation.', date: weekAgo },
      { id: `f3_${teamId}`, name: 'Tournament Bracket Analysis.pdf', type: 'pdf', size: '1.1 MB', sizeBytes: 1153434, url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', category: 'Scouting', description: 'Opponent breakdown and seeding probability charts.', date: day(-3) }
    ],
    signatures: [
      { docId: `w1_${teamId}`, sigs: [
        { id: `sig1_${teamId}`, documentId: `w1_${teamId}`, teamId, userId: `u3_${teamId}`, userName: playerPool[0].name, timestamp: day(-5) },
        { id: `sig2_${teamId}`, documentId: `w1_${teamId}`, teamId, userId: `u4_${teamId}`, userName: playerPool[1]?.name || playerPool[0].name, timestamp: day(-4) },
        { id: `sig3_${teamId}`, documentId: `w1_${teamId}`, teamId, userId: `u5_${teamId}`, userName: playerPool[2]?.name || playerPool[0].name, timestamp: day(-3) }
      ]},
      { docId: `w2_${teamId}`, sigs: [
        { id: `sig4_${teamId}`, documentId: `w2_${teamId}`, teamId, userId: `u6_${teamId}`, userName: playerPool[3]?.name || playerPool[0].name, timestamp: day(-6) },
        { id: `sig5_${teamId}`, documentId: `w2_${teamId}`, teamId, userId: `u7_${teamId}`, userName: playerPool[4]?.name || playerPool[0].name, timestamp: day(-5) }
      ]}
    ],
    chats: [
      {
        id: `chat1_${teamId}`,
        name: 'Squad Main Channel',
        createdBy: userId,
        memberIds: [userId, `u1_${teamId}`, `u2_${teamId}`, `u3_${teamId}`],
        isDeleted: false,
        teamId: teamId,
        createdAt: weekAgo,
        messages: [
          { id: `msg1_${teamId}`, author: staff.headName, authorId: `u1_${teamId}`, content: 'Ready for the tourneys this weekend! Brackets are live.', type: 'text', createdAt: weekAgo },
          { id: `msg2_${teamId}`, author: playerPool[0].name, authorId: `u3_${teamId}`, content: 'Practiced my shot all morning. See you guys there.', type: 'text', createdAt: yesterday },
          { id: `msg3_${teamId}`, author: playerPool[1]?.name || playerPool[0].name, authorId: `u4_${teamId}`, content: 'Can someone share the updated game plan? Coach sent it last night.', type: 'text', createdAt: yesterday },
          { id: `msg4_${teamId}`, author: staff.headName, authorId: `u1_${teamId}`, content: 'Playbook drills are mandatory watch — check the Playbook hub for the new videos!', type: 'text', createdAt: now.toISOString() }
        ]
      },
      {
        id: `chat2_${teamId}`,
        name: 'Coaching Staff',
        createdBy: userId,
        memberIds: [
          ...(includeCurrentUserInStaffChat ? [userId] : []),
          `u1_${teamId}`,
          `u2_${teamId}`,
        ],
        isDeleted: false,
        teamId: teamId,
        createdAt: weekAgo,
        messages: [
          { id: `coachmsg1_${teamId}`, author: staff.headName, authorId: `u1_${teamId}`, content: 'Reviewing film from last game. Defense was excellent.', type: 'text', createdAt: weekAgo },
          { id: `coachmsg2_${teamId}`, author: staff.asstName, authorId: `u2_${teamId}`, content: 'Agreed. Transition attack needs work in training this week.', type: 'text', createdAt: yesterday }
        ]
      }
    ]
  };
};

export function pendingDemoYouthIdentity(pendingInviteEmail?: string) {
  return {
    hasLogin: false,
    ...(pendingInviteEmail ? { pendingInviteEmail } : {}),
  };
}

export interface DemoWorkspaceReceipt {
  primaryTeamId: string;
  family?: ParentDemoFamily;
}

interface DemoBatch<Ref> {
  set(ref: Ref, data: Record<string, unknown>, options?: { merge: boolean }): unknown;
  flush(): Promise<void>;
  flushIndependent(): Promise<void>;
  commit(): Promise<void>;
}

export async function populateDemoWorkspace<Ref>(
  userId: string, planId: string, demoNamespace: string, resourcesCommitted: boolean, direct: boolean,
  reference: (collection: string, ...segments: string[]) => Ref, createBatch: () => DemoBatch<Ref>,
): Promise<DemoWorkspaceReceipt> {
  const activeDemoLeagueId = `demo_league_${demoNamespace}`;
  const nowObj = new Date();
  const now = nowObj.toISOString();
  const day = (d: number) => new Date(nowObj.getTime() + d * 86400000).toISOString();
  const yesterday = day(-1);
  const tomorrow = day(1);
  const later = day(2);
  const day2 = day(2);
  const day3 = day(3);
  const day4 = day(4);
  const weekAgo = day(-7);

  const isParentDemo = planId === 'parent_demo';
  const isPlayerDemo = planId === 'player_demo';
  const isLeagueDemo = planId === 'league_demo';
  const isEliteDemo = ['elite_teams', 'elite_league', 'league', 'elite'].includes(planId);
  const isSchoolDemo = planId === 'school_demo' || planId === 'school';
  // league_demo gets facilities/equipment seeded (like a Pro demo) but NO paid Pro team quota
  const isProTier = planId !== 'starter_squad' && planId !== 'free';
  // Map legacy/demo plan IDs to new schema
  const planTypeMap: Record<string, string> = {
    'starter_squad': 'free',
    'squad_pro': 'team',
    'elite_teams': 'elite',
    'elite_league': 'league',
    'squad_organization': 'school',
    'school_demo': 'school',
    'free': 'free',
    'team': 'team',
    'elite': 'elite',
    'league': 'league',
    'school': 'school',
    'parent_demo': 'team',
    'player_demo': 'team',
    // League demo users start on free — they must pay to add Pro teams
    'league_demo': 'free'
  };

  const plan_type = planTypeMap[planId] || 'free';
  const teamLimitMap: Record<string, number> = {
    'free': 1,
    'team': 1,
    'elite': 8,
    'league': 15,
    'school': 15
  };
  const team_limit = teamLimitMap[plan_type] || 1;

  const userRole = isSchoolDemo ? 'admin' : (isParentDemo ? 'parent' : (isPlayerDemo ? 'adult_player' : (isLeagueDemo ? 'league_creator' : 'coach')));
  const pos = isParentDemo ? 'Parent' : (isPlayerDemo ? 'Player' : (isSchoolDemo ? 'Athletic Director' : (isLeagueDemo ? 'League Creator' : 'Coach')));
  const role = (isParentDemo || isPlayerDemo) ? 'Member' : 'Admin';

  const batch = createBatch();

  // Protected profile, plan, staff, and subscription fields are initialized by
  // /api/demo/seed. The browser never writes account authority for any demo.

  // Facility identities, ownership, and field blueprints are initialized by
  // /api/demo/seed before any browser-side enrichment or cleanup begins.

  // NOTE: Plan definitions are written server-side by a superadmin and must NOT be
  // seeded client-side — the Firestore rules restrict /plans/ writes to superadmins
  // and attempting to write them as a demo guest causes the entire batch to fail.
  // If plans are missing, deploy them via the Firebase console or Admin SDK.
  await batch.flush();

    // --- Specialized Parent/Player Demo Data ---
    if (isParentDemo || isPlayerDemo) {
        const strikerId = `demo_${planId}_${demoNamespace}_strikers`;
        const lakerId = `demo_${planId}_${demoNamespace}_lakers`;
        const tids = [strikerId, lakerId];
        const family: ParentDemoFamily = { uid: userId, teamIds: tids, events: [], games: [] };

        // 2. Create the Teams (Strikers & Lakers)
        const variants = [
            { id: strikerId, name: 'Strikers', logo: 'https://picsum.photos/seed/strikers/200/200' },
            { id: lakerId, name: 'Lakers', logo: 'https://picsum.photos/seed/lakers/200/200' }
        ];

        const seedTeam = async (v: typeof variants[number]) => {
            const batch = createBatch();
            const uniqueCode = (h => Math.abs(h).toString(36).toUpperCase().padStart(8,'0'))(v.id.split('').reduce((h,c)=>(Math.imul(31,h)+c.charCodeAt(0))|0,0));

            // For player demos, teams are OWNED by a fictional coach, not the player.
            // This prevents proQuotaStatus from firing (player owns 0 teams).
            // For parent demos, same principle — parents observe, they don't own.
            const fictionalCoachId = `demo_coach_${demoNamespace}`;
            const teamOwner = (isParentDemo || isPlayerDemo) ? fictionalCoachId : userId;

            batch.set(reference('teams', v.id), clean({
                id: v.id,
                teamName: v.name,
                code: uniqueCode,
                teamCode: uniqueCode,
                inviteCode: uniqueCode,
                ownerUserId: teamOwner, // NOT the player/parent user
                isPro: true,
                planId: 'team',
                sport: 'Basketball',
                isDemo: true,
                demoOwnerUserId: userId,
                type: 'youth',
                leagueId: activeDemoLeagueId,
                createdAt: now,
                heroImageUrl: `https://picsum.photos/seed/${v.id}hero/1200/400`,
                teamLogoUrl: v.logo
            }));

            // --- Role-specific membership & member records ---
            // Parent: viewer/guardian role — redirected to /family hub
            // Player: participant role — stays on main dashboard with read-only ops access
            const membershipRole = isParentDemo ? 'parent' : 'Member';
            const memberPosition = isParentDemo ? 'Guardian' : 'Player';
            const memberName = isParentDemo ? 'Guest Parent' : 'Guest Player';

            // Membership document (users/{uid}/teamMemberships/{teamId})
            // ownerUserId is intentionally the fictional coach — player/parent never owns
            batch.set(reference('users', userId, 'teamMemberships', v.id), clean({
                teamId: v.id,
                name: v.name,
                role: membershipRole,
                isPro: true,
                planId: 'team',
                isDemo: true,
                ownerUserId: teamOwner,
                joinedAt: now
            }));
            // CRITICAL: Flush team doc before subcollection writes so exists(teams/teamId)
            // returns true when Firestore evaluates the member/event write rules.
            await batch.flush();

            // Member record inside the team (teams/{teamId}/members/{uid})
            batch.set(reference('teams', v.id, 'members', userId), clean({
                id: userId, userId, teamId: v.id,
                name: memberName,
                role: membershipRole,
                position: memberPosition,
                joinedAt: now,
                isDemo: true
            }));

            // For player demos: also seed a linked players doc so isPlayer resolves
            // correctly on pages that look up the players collection.
            if (isPlayerDemo && v.id === lakerId) {
                const playerDob = new Date(nowObj.getFullYear() - 19, 3, 10).toISOString().split('T')[0];
                batch.set(reference('players', userId), clean({
                    id: userId,
                    firstName: 'Guest',
                    lastName: 'Player',
                    isMinor: false,
                    parentId: null,
                    userId: userId,
                    dateOfBirth: playerDob,
                    hasLogin: true,
                    createdAt: now,
                    joinedTeamIds: tids,
                    primaryTeamId: v.id,
                    updatedByTeamId: v.id,
                    ageGroup: 'Adult',
                    avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=guestplayer`,
                    sports: ['Basketball'],
                    primaryPosition: 'Player',
                    isDemo: true,
                    demoOwnerUserId: userId,
                }), { merge: true });
            }

            // Pull rich sub-resources from the static blueprint (NO EVENTS — handled by staggered parent block below)
            const data = GET_DEMO_DATA(v.id, userId, v.name, v.name, variants.indexOf(v), false, resourcesCommitted);
            data.members.forEach(m => {
              batch.set(reference('teams', v.id, 'members', m.id), clean({ ...m, teamId: v.id, joinedAt: now, isDemo: true }));
            });
            await batch.flush();
            data.volunteers.forEach(vol => batch.set(reference('teams', v.id, 'volunteers', vol.id), clean(vol)));
            data.fundraising.forEach(fund => {
              const { donations: _d, ...fundDoc } = fund;
              batch.set(reference('teams', v.id, 'fundraising', fund.id), clean(fundDoc));
            });
            if (direct) await batch.flushIndependent();
            // Seed donation sub-docs for Audit Hub
            for (const fund of data.fundraising) {
              for (const don of (fund.donations || [])) {
                batch.set(reference('teams', v.id, 'fundraising', fund.id, 'donations', don.id), clean(don));
              }
            }
            data.equipment.forEach(eq => batch.set(reference('teams', v.id, 'equipment', eq.id), clean(eq)));
            data.games.forEach(g => {
                const matchTeamIds = [v.id, 'mock_opp'].filter(Boolean);
                const game = clean({ ...g, teamId: v.id, matchTeamIds, createdAt: now });
                batch.set(reference('teams', v.id, 'games', g.id), game);
                family.games.push(game);
            });
            data.drills.forEach(d => batch.set(reference('teams', v.id, 'drills', d.id), clean(d)));
            data.practice_templates.forEach(pt => batch.set(reference('teams', v.id, 'practice_templates', pt.id), clean(pt)));
            data.documents.forEach(d => batch.set(reference('teams', v.id, 'documents', d.id), clean({ ...d, ownerUserId: userId, teamId: v.id })));
            data.alerts.forEach(a => batch.set(reference('teams', v.id, 'alerts', a.id), clean(a)));
            if (direct) await batch.flushIndependent();
            else await batch.flush();
        };
        if (direct) {
          // Each squad has distinct document paths. Finish both before writing
          // household records or allowing the outer seeder to retry.
          const outcomes = await Promise.allSettled(variants.map(seedTeam));
          for (const outcome of outcomes) if (outcome.status === 'rejected') throw outcome.reason;
        } else {
          for (const variant of variants) await seedTeam(variant);
        }

        // 3. Children Profiles
        const juniorId = `c1_${userId}`;
        const juniorDob = new Date(nowObj.getFullYear() - 9, 5, 15).toISOString().split('T')[0]; // 9 years old
        batch.set(reference('players', juniorId), clean({
            id: juniorId, firstName: 'Junior', lastName: 'Guest', isMinor: true, parentId: userId,
            dateOfBirth: juniorDob, isDemo: true,
            demoOwnerUserId: userId,
            ...pendingDemoYouthIdentity(), createdAt: now, joinedTeamIds: [strikerId], ageGroup: 'U10', avatar: 'https://api.dicebear.com/7.x/pixel-art/svg?seed=junior',
            sports: ['Basketball'], primaryPosition: 'Point Guard', primaryTeamId: strikerId, updatedByTeamId: strikerId
        }));

        const alexId = `c2_${userId}`;
        const alexDob = new Date(nowObj.getFullYear() - 16, 2, 20).toISOString().split('T')[0]; // 16 years old
        const alexEmail = `alex.guest_${demoNamespace}@thesquad.pro`;
        batch.set(reference('players', alexId), clean({
            id: alexId, firstName: 'Alex', lastName: 'Guest', isMinor: true, parentId: userId,
            dateOfBirth: alexDob, isDemo: true,
            demoOwnerUserId: userId,
            ...pendingDemoYouthIdentity(alexEmail), createdAt: now, joinedTeamIds: [lakerId], ageGroup: 'U17', avatar: 'https://api.dicebear.com/7.x/pixel-art/svg?seed=alex',
            sports: ['Basketball', 'Soccer', 'Cross Country'], primaryPosition: 'Striker', primaryTeamId: lakerId, updatedByTeamId: lakerId
        }));

        // Link kids to teams as members
        // Junior -> Strikers
        batch.set(reference('teams', strikerId, 'members', juniorId), clean({
            id: juniorId, teamId: strikerId, name: 'Junior Guest', role: 'Member', position: 'Player', joinedAt: now, isDemo: true, parentId: userId
        }));

        // Alex -> Lakers
        batch.set(reference('teams', lakerId, 'members', alexId), clean({
            id: alexId, teamId: lakerId, name: 'Alex Guest', role: 'Member', position: 'Player', joinedAt: now, isDemo: true, parentId: userId, email: alexEmail
        }));

        // Seed household payment records
        const paymentRecords = [
          { id: `pay1_${userId}`, childId: juniorId, childName: 'Junior Guest', teamId: strikerId, teamName: 'Strikers', description: 'Season Registration Fee', amount: 350.00, status: 'paid', date: day(-45), dueDate: day(-60), invoiceNumber: `INV-${demoNamespace}-001`, category: 'Registration' },
          { id: `pay2_${userId}`, childId: juniorId, childName: 'Junior Guest', teamId: strikerId, teamName: 'Strikers', description: 'Team Equipment Package', amount: 125.00, status: 'paid', date: day(-30), dueDate: day(-35), invoiceNumber: `INV-${demoNamespace}-002`, category: 'Equipment' },
          { id: `pay3_${userId}`, childId: juniorId, childName: 'Junior Guest', teamId: strikerId, teamName: 'Strikers', description: 'Spring Tournament Entry', amount: 80.00, status: 'paid', date: day(-15), dueDate: day(-20), invoiceNumber: `INV-${demoNamespace}-003`, category: 'Tournament Entry' },
          { id: `pay4_${userId}`, childId: alexId, childName: 'Alex Guest', teamId: lakerId, teamName: 'Lakers', description: 'Season Registration Fee', amount: 400.00, status: 'paid', date: day(-40), dueDate: day(-55), invoiceNumber: `INV-${demoNamespace}-004`, category: 'Registration' },
          { id: `pay5_${userId}`, childId: alexId, childName: 'Alex Guest', teamId: lakerId, teamName: 'Lakers', description: 'Monthly Team Dues — April', amount: 85.00, status: 'paid', date: day(-28), dueDate: day(-28), invoiceNumber: `INV-${demoNamespace}-005`, category: 'Dues' },
          { id: `pay6_${userId}`, childId: alexId, childName: 'Alex Guest', teamId: lakerId, teamName: 'Lakers', description: 'Monthly Team Dues — May', amount: 85.00, status: 'pending', date: day(-7), dueDate: day(7), invoiceNumber: `INV-${demoNamespace}-006`, category: 'Dues' },
          { id: `pay7_${userId}`, childId: juniorId, childName: 'Junior Guest', teamId: strikerId, teamName: 'Strikers', description: 'Elite Performance Camp', amount: 220.00, status: 'overdue', date: day(-20), dueDate: day(-5), invoiceNumber: `INV-${demoNamespace}-007`, category: 'Tournament Entry' },
          { id: `pay8_${userId}`, childId: alexId, childName: 'Alex Guest', teamId: lakerId, teamName: 'Lakers', description: 'Pre-Season Medical Screening', amount: 60.00, status: 'pending', date: day(-3), dueDate: day(14), invoiceNumber: `INV-${demoNamespace}-008`, category: 'Medical' },
        ];
        paymentRecords.forEach(p => batch.set(reference('users', userId, 'payments', p.id), clean({ ...p, isDemo: true })));
        await batch.flush();

        for (const tid of tids) {
            const isJunior = tid === strikerId;
            
            // Stagger league timelines between the two children.
            const lgOffset = isJunior ? 7 : 1;     // Junior starts League Day 7, Alex starts League Day 1
            const pracOffset = isJunior ? 4 : 4;   // Practices start day 4

            // Sync the league games into team events for immediate visibility
            // IDs are scoped to tid to prevent Strikers/Lakers overwriting each other
            const leagueGames = [
              { id: `lg_${tid}_1`, teamId: tid, title: `Conference Match vs Riverside High`, eventType: 'game', isLeagueGame: true, date: new Date(nowObj.getTime() + (lgOffset) * 86400000).toISOString(), startTime: '10:00 AM', location: 'City Arena', description: 'National broadcast game.', matchTeamIds: [tid, 'rival_riverside'] },
              { id: `lg_${tid}_2`, teamId: tid, title: `Division Rival Match vs Lincoln Prep`, eventType: 'game', isLeagueGame: true, date: new Date(nowObj.getTime() + (lgOffset + 2) * 86400000).toISOString(), startTime: isJunior ? '12:00 PM' : '02:00 PM', location: isJunior ? 'Field 7' : 'Field 2', description: 'Critical seeding match.', matchTeamIds: [tid, 'rival_lincoln'] },
              { id: `lg_${tid}_3`, teamId: tid, title: `Regional Qualifier`, eventType: 'game', isLeagueGame: true, date: new Date(nowObj.getTime() + (lgOffset + 4) * 86400000).toISOString(), startTime: '03:30 PM', location: 'State Complex', description: 'Qualifier for states.', matchTeamIds: [tid] },
              { id: `lg_${tid}_4`, teamId: tid, title: `Pre-Season Scrimmage`, eventType: 'game', isLeagueGame: true, date: yesterday, startTime: '04:00 PM', location: 'Home Stadium', description: 'Early season tune-up.', matchTeamIds: [tid] },
              { id: `lg_${tid}_5`, teamId: tid, title: `Mid-Season Invitational`, eventType: 'game', isLeagueGame: true, date: new Date(nowObj.getTime() + (lgOffset + 8) * 86400000).toISOString(), startTime: '11:00 AM', location: 'Summit Center', description: 'League-wide showcase event.', matchTeamIds: [tid] }
            ];
            leagueGames.forEach(lg => {
              batch.set(reference('teams', tid, 'events', lg.id), clean(lg));
            });

            // Regular practices
            const practices = [
              { id: `prac1_${tid}`, teamId: tid, title: 'Tactical Drill Session', eventType: 'practice', date: new Date(nowObj.getTime() + (pracOffset) * 86400000).toISOString(), startTime: '04:00 PM', location: 'Practice Court A', drillIds: [`d1_${tid}`] },
              { id: `prac2_${tid}`, teamId: tid, title: 'Strength & Conditioning', eventType: 'practice', date: new Date(nowObj.getTime() + (pracOffset + 2) * 86400000).toISOString(), startTime: '06:00 PM', location: 'Gymnasium', drillIds: [`d2_${tid}`] },
              { id: `prac3_${tid}`, teamId: tid, title: 'Morning Performance Lab', eventType: 'practice', date: new Date(nowObj.getTime() + (pracOffset + 3) * 86400000).toISOString(), startTime: '06:30 AM', location: 'West Field', drillIds: [`d1_${tid}`] },
              { id: `prac4_${tid}`, teamId: tid, title: 'Institutional Strategy Review', eventType: 'practice', date: new Date(nowObj.getTime() + (pracOffset + 4) * 86400000).toISOString(), startTime: '07:00 PM', location: 'Clubhouse', drillIds: [`d2_${tid}`] }
            ];
            practices.forEach(p => batch.set(reference('teams', tid, 'events', p.id), clean(p)));
            family.events.push(...leagueGames.map(clean), ...practices.map(clean));
            if (!direct) await batch.flush();
        }
        
        if (direct) await batch.flushIndependent();
        else await batch.commit();
        return { primaryTeamId: strikerId, family: isParentDemo ? family : undefined };
    }

    // School/League creator demo: 4 real squads (school/elite) get full data; the institution is separate.
    // For league_creator, they have no teams.
    const teamVariants = isLeagueDemo ? [] : (isEliteDemo ? ['Premier Division', 'Championship Division', 'Development Division'] : (isSchoolDemo ? ['Jr Soccer Club', 'Sr Soccer Club', 'Badminton Club', 'Jr Volleyball Club', 'Sr Volleyball Club'] : ['']));

    // ── School Institution (lightweight record — no events, no roster) ────────
    if (isSchoolDemo) {
      const instId = `demo_${planId}_${demoNamespace}_institution`;
      const instCode = (h => Math.abs(h).toString(36).toUpperCase().padStart(8,'0'))(instId.split('').reduce((h,c)=>(Math.imul(31,h)+c.charCodeAt(0))|0,0));
      batch.set(reference('teams', instId), clean({
        id: instId,
        name: 'Springfield High School',
        teamName: 'Springfield High School',
        code: instCode, teamCode: instCode, inviteCode: instCode,
        ownerUserId: userId, demoOwnerUserId: userId, isPro: true, planId: plan_type,
        sport: 'Basketball', isDemo: true,
        type: 'school',         // AD / institution level — NOT a playable squad
        schoolId: instId,       // self-reference so squads can link back
        isInstitution: true,    // explicit flag for UI guards
        createdAt: now,
        heroImageUrl: `https://picsum.photos/seed/${instId}hero/1200/400`,
        teamLogoUrl: `https://picsum.photos/seed/${instId}logo/200/200`
      }));
      batch.set(reference('users', userId, 'teamMemberships', instId), clean({
        teamId: instId, name: 'Springfield High School', role, isPro: true,
        planId: plan_type, isDemo: true, joinedAt: now, ownerUserId: userId,
        type: 'school', schoolId: instId, isInstitution: true
      }));
      batch.set(reference('teams', instId, 'members', userId), clean({
        id: userId, userId, teamId: instId,
        name: 'Guest Admin', role, position: 'Athletic Director', jersey: 'AD',
        joinedAt: now, isDemo: true,
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=guest`,
        ownerUserId: userId, email: `admin@thesquad.pro`
      }));
      await batch.flush();
    }

    const seedSquad = async (variant: string, i: number) => {
        const batch = createBatch();
        const variantSlug = (variant || 'main').toLowerCase().replace(/\s+/g, '');
        const teamId = `demo_${planId}_${demoNamespace}_${variantSlug}`;
        const name = isSchoolDemo ? `Springfield ${variant}` : (variant ? `Elite Squad - ${variant}` : (isProTier ? 'Apex Demo Squad' : 'Grassroots Demo'));
        // All school variants are squads — the institution is a separate record created above
        const teamType = isSchoolDemo ? 'school_squad' : 'youth';
        const schoolId = isSchoolDemo ? `demo_${planId}_${demoNamespace}_institution` : undefined;
        const squadSport = isSchoolDemo ? sportForDemoVariant(variant) : 'Multi-Sport';


        const uniqueCode = (h => Math.abs(h).toString(36).toUpperCase().padStart(8,'0'))(teamId.split('').reduce((h,c)=>(Math.imul(31,h)+c.charCodeAt(0))|0,0));
        batch.set(reference('teams', teamId), clean({ 
            id: teamId,
            name,       // canonical field used by Team type
            teamName: name, // legacy alias kept for compatibility
            code: uniqueCode, teamCode: uniqueCode, inviteCode: uniqueCode,
            ownerUserId: userId, demoOwnerUserId: userId, isPro: isProTier || isSchoolDemo, planId: plan_type, sport: squadSport,
            isDemo: true, type: teamType, schoolId, leagueId: !isParentDemo ? activeDemoLeagueId : undefined,
            createdAt: now, heroImageUrl: `https://picsum.photos/seed/${teamId}hero/1200/400`,
            teamLogoUrl: `https://picsum.photos/seed/${teamId}logo/200/200`
        }));

        batch.set(reference('users', userId, 'teamMemberships', teamId), clean({
            teamId, name, role, isPro: isProTier || isSchoolDemo, planId: plan_type, isDemo: true, joinedAt: now, ownerUserId: userId, type: teamType, schoolId
        }));
        // CRITICAL: Flush team doc to Firestore BEFORE writing subcollections.
        // Firestore rules evaluate exists(teams/teamId) at commit time — if the team doc
        // is in the same batch as subcollection writes, the exists() check returns false
        // and the write is denied even though isTeamOwner has the demo_* regex bypass.
        // Committing the team first guarantees the document is live before subcollections.
        await batch.flush();

        batch.set(reference('teams', teamId, 'members', userId), clean({
            id: userId, userId, teamId, playerId: `p_${userId}_${teamId}`, 
            name: isSchoolDemo ? 'Guest Admin' : `Guest ${pos}`, role, position: pos, jersey: 'H',
            joinedAt: now, isDemo: true, avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=guest`,
            ownerUserId: userId, email: `${userRole}@thesquad.pro`
        }));

        if (direct && resourcesCommitted) await batch.flush();
        const data = GET_DEMO_DATA(teamId, userId, variant, name, i, true, resourcesCommitted);
        
        const showcasePlayerVideos: Array<{
          playerId: string;
          videoId: string;
          profile: Record<string, unknown>;
          metrics: Record<string, unknown>;
          data: Record<string, unknown>;
        }> = [];

        // Seed Roster Members & Player Profiles
        data.members.forEach(m => {
            batch.set(reference('teams', teamId, 'members', m.id), clean({
                ...m,
                teamId,
                joinedAt: now,
                isDemo: true,
                recruitingProfileEnabled: m.name === 'Alex Rivera',
            }));
            
            // For youth teams, seed the actual Player Profile for "verified" feeling
            if (teamType === 'youth' || teamType === 'school_squad') {
                batch.set(reference('players', m.playerId), clean({
                    id: m.playerId,
                    firstName: m.name.split(' ')[0],
                    lastName: m.name.split(' ')[1] || 'Guest',
                    isMinor: true,
                    isDemo: true,
                    demoOwnerUserId: userId,
                    dateOfBirth: new Date(nowObj.getFullYear() - 15, 0, 1).toISOString().split('T')[0],
                    hasLogin: false,
                    createdAt: now,
                    joinedTeamIds: [teamId],
                    primaryTeamId: teamId,
                    updatedByTeamId: teamId,
                    avatar: m.avatar,
                    school: (m as any).school,
                    gradYear: (m as any).gradYear,
                    gpa: (m as any).gpa,
                    primaryPosition: m.position,
                    sports: [squadSport],
                    // Keep recruiting private by default. Alex is the single
                    // deterministic public demo used to exercise the scout portal.
                    recruitingProfileEnabled: m.name === 'Alex Rivera'
                }));

                // Add recruiting content to one of the main players to showcase recruiting portal
                if (m.name === 'Alex Rivera') {
                    showcasePlayerVideos.push({
                      playerId: m.playerId,
                      videoId: `vid_${m.id}`,
                      profile: {
                        status: 'active',
                        fullName: m.name,
                        typeOfSport: squadSport,
                        primaryPosition: m.position,
                        graduationYear: (m as any).gradYear,
                        academicGPA: (m as any).gpa,
                        school: (m as any).school,
                        teamName: name,
                        photoURL: m.avatar,
                        height: '5 ft 11 in',
                        weight: 170,
                        bio: 'Driven student-athlete and team leader pursuing the next competitive opportunity.',
                        isDemo: true,
                        updatedAt: now,
                        updatedByTeamId: teamId,
                      },
                      metrics: {
                        height: '5 ft 11 in',
                        weight: 170,
                        academicGPA: (m as any).gpa,
                        isDemo: true,
                        updatedAt: now,
                        updatedByTeamId: teamId,
                      },
                      data: {
                        id: `vid_${m.id}`,
                        title: 'Championship Winning Goal',
                        url: 'https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
                        thumbnail: 'https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=800&q=80',
                        type: 'Highlight',
                        createdAt: yesterday,
                        isPublic: true,
                        isDemo: true,
                        updatedByTeamId: teamId,
                      },
                    });
                }
            }
        });

        // Player subcollections are authorized from the committed parent player doc.
        if (direct && resourcesCommitted) await batch.flushIndependent();
        else await batch.flush();
        showcasePlayerVideos.forEach(video => {
          batch.set(reference('players', video.playerId, 'recruitingProfile', 'profile'), clean(video.profile));
          batch.set(reference('players', video.playerId, 'recruitingProfile', 'metrics'), clean(video.metrics));
          batch.set(reference('players', video.playerId, 'videos', video.videoId), video.data);
        });

        // Tournament lifecycle state is server-owned. /api/demo/seed creates
        // the protected demo tournament; the browser enriches ordinary events only.
        data.events
          .filter(e => e.isTournament !== true && e.eventType !== 'tournament')
          .forEach(e => batch.set(reference('teams', teamId, 'events', e.id), clean({ ...e, teamId, isDemo: true })));
        data.drills.forEach(d => batch.set(reference('teams', teamId, 'drills', d.id), clean({ ...d, isDemo: true })));
        data.practice_templates.forEach(pt => batch.set(reference('teams', teamId, 'practice_templates', pt.id), clean({ ...pt, isDemo: true })));
        data.documents.forEach(d => batch.set(reference('teams', teamId, 'documents', d.id), clean({ ...d, ownerUserId: userId, isDemo: true })));
        data.alerts.forEach(a => batch.set(reference('teams', teamId, 'alerts', a.id), clean({ ...a, isDemo: true })));
        data.volunteers.forEach(v => batch.set(reference('teams', teamId, 'volunteers', v.id), clean({ ...v, isDemo: true })));
        data.fundraising.forEach(fund => {
          const { donations: _d, ...fundDoc } = fund;
          batch.set(reference('teams', teamId, 'fundraising', fund.id), clean({ ...fundDoc, isDemo: true }));
        });
        if (direct) await batch.flushIndependent();
        // Seed donation sub-docs for Audit Hub
        for (const fund of data.fundraising) {
          for (const don of (fund.donations || [])) {
            batch.set(reference('teams', teamId, 'fundraising', fund.id, 'donations', don.id), clean({ ...don, isDemo: true }));
          }
        }

        data.equipment.forEach(eq => batch.set(reference('teams', teamId, 'equipment', eq.id), clean({ ...eq, isDemo: true })));
        // Seed game results for Scorekeeping page
        data.games.forEach(g => {
            const matchTeamIds = [teamId, 'mock_opp'].filter(Boolean);
            batch.set(reference('teams', teamId, 'games', g.id), clean({ ...g, teamId, matchTeamIds, createdAt: now, isDemo: true }));
        });
        await batch.commit();
    };

    // Squads use disjoint document IDs. Preserve write ordering within each
    // squad and wait for in-flight work before retrying a failed wave.
    const concurrency = direct ? 3 : 1;
    for (let offset = 0; offset < teamVariants.length; offset += concurrency) {
      const wave = teamVariants.slice(offset, offset + concurrency);
      const results = await Promise.allSettled(wave.map((variant, i) => seedSquad(variant, offset + i)));
      for (const result of results) if (result.status === 'rejected') throw result.reason;
    }

    if (isLeagueDemo) return { primaryTeamId: '' };
    const primaryVariant = teamVariants[0] || 'main';
    const primarySlug = (primaryVariant || 'main').toLowerCase().replace(/\s+/g, '');
    return { primaryTeamId: `demo_${planId}_${demoNamespace}_${primarySlug}` };
}
