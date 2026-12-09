// ── Per-team coaching staff pools ──────────────────────────────────────────
export const COACHING_STAFF = [
  { headName: 'Marcus Powell',    headEmail: 'm.powell@thesquad.pro',    headAvatar: 'marcuspowell',    asstName: 'Jennifer Walsh',    asstEmail: 'j.walsh@thesquad.pro',    asstAvatar: 'jenniferwelsh' },
  { headName: 'Derek Santos',     headEmail: 'd.santos@thesquad.pro',    headAvatar: 'dereksantos',     asstName: 'Karen Osei',        asstEmail: 'k.osei@thesquad.pro',     asstAvatar: 'karenosei' },
  { headName: 'Tyler Brooks',     headEmail: 't.brooks@thesquad.pro',    headAvatar: 'tylerbrooks',     asstName: 'Maria Gonzalez',    asstEmail: 'm.gonzalez@thesquad.pro', asstAvatar: 'mariagonzalez' },
  { headName: 'Craig Henderson',  headEmail: 'c.henderson@thesquad.pro', headAvatar: 'craighenderson',  asstName: 'Lisa Park',         asstEmail: 'l.park@thesquad.pro',     asstAvatar: 'lisapark' },
  { headName: 'Brandon Kim',      headEmail: 'b.kim@thesquad.pro',       headAvatar: 'brandonkim',      asstName: 'Samantha Reed',     asstEmail: 's.reed@thesquad.pro',     asstAvatar: 'samanthareed' },
  { headName: 'Jonathan Mercer',  headEmail: 'j.mercer@thesquad.pro',    headAvatar: 'jonathanmercer',  asstName: 'Angela Torres',     asstEmail: 'a.torres@thesquad.pro',   asstAvatar: 'angelatorres' },
];

// ── Per-team player pools (8 players each) ────────────────────────────────
export const PLAYER_POOLS = [
  [ // Pool 0
    { name: 'Alex Rivera',   position: 'Forward',        jersey: '10', gpa: '3.9', gradYear: '2026', school: 'Metro Academy',   avatar: 'alex',    amountOwed: 0,   feesPaid: true },
    { name: 'Taylor Chen',   position: 'Midfield',       jersey: '22', gpa: '3.7', gradYear: '2027', school: 'Heights High',    avatar: 'taylor',  amountOwed: 450, feesPaid: false },
    { name: 'Casey Morgan',  position: 'Defense',        jersey: '44', gpa: '4.0', gradYear: '2025', school: 'Westside Prep',   avatar: 'casey',   amountOwed: 0,   feesPaid: true },
    { name: 'Sam Wilson',    position: 'Goalkeeper',     jersey: '01', gpa: '3.5', gradYear: '2026', school: 'Heights High',    avatar: 'sam',     amountOwed: 100, feesPaid: false },
    { name: 'Riley Jones',   position: 'Forward',        jersey: '15', gpa: '3.8', gradYear: '2027', school: 'Metro Academy',   avatar: 'riley',   amountOwed: 0,   feesPaid: true },
    { name: 'Morgan Lee',    position: 'Defense',        jersey: '12', gpa: '3.9', gradYear: '2026', school: 'Westside Prep',   avatar: 'morgan',  amountOwed: 0,   feesPaid: true },
    { name: 'Quinn Davis',   position: 'Midfield',       jersey: '08', gpa: '4.0', gradYear: '2025', school: 'Metro Academy',   avatar: 'quinn',   amountOwed: 0,   feesPaid: true },
    { name: 'Skyler King',   position: 'Forward',        jersey: '11', gpa: '3.5', gradYear: '2027', school: 'Heights High',    avatar: 'skyler',  amountOwed: 0,   feesPaid: true },
  ],
  [ // Pool 1
    { name: 'Jordan Hayes',  position: 'Point Guard',    jersey: '05', gpa: '3.8', gradYear: '2026', school: 'Riverside High',  avatar: 'jordanhayes', amountOwed: 0,   feesPaid: true },
    { name: 'Devon Clark',   position: 'Shooting Guard', jersey: '03', gpa: '3.6', gradYear: '2027', school: 'Summit Academy',  avatar: 'devonclark',  amountOwed: 200, feesPaid: false },
    { name: 'Reagan Torres', position: 'Power Forward',  jersey: '21', gpa: '3.9', gradYear: '2025', school: 'Eastside Prep',   avatar: 'reagantorres',amountOwed: 0,   feesPaid: true },
    { name: 'Cameron Scott', position: 'Center',         jersey: '33', gpa: '3.4', gradYear: '2026', school: 'Riverside High',  avatar: 'cameronscott',amountOwed: 75,  feesPaid: false },
    { name: 'Peyton Adams',  position: 'Small Forward',  jersey: '14', gpa: '3.7', gradYear: '2027', school: 'Summit Academy',  avatar: 'peytonadams', amountOwed: 0,   feesPaid: true },
    { name: 'Blake Nelson',  position: 'Guard',          jersey: '23', gpa: '4.0', gradYear: '2025', school: 'Eastside Prep',   avatar: 'blakenelson', amountOwed: 0,   feesPaid: true },
    { name: 'Harley Price',  position: 'Forward',        jersey: '18', gpa: '3.5', gradYear: '2026', school: 'Riverside High',  avatar: 'harleyprice', amountOwed: 0,   feesPaid: true },
    { name: 'Sidney Ross',   position: 'Defense',        jersey: '11', gpa: '3.8', gradYear: '2027', school: 'Summit Academy',  avatar: 'sidneyross',  amountOwed: 300, feesPaid: false },
  ],
  [ // Pool 2
    { name: 'Parker Hughes', position: 'Winger',         jersey: '09', gpa: '3.7', gradYear: '2026', school: 'North Prep',      avatar: 'parkerhughes',amountOwed: 0,   feesPaid: true },
    { name: 'Lane Cooper',   position: 'Midfield',       jersey: '17', gpa: '3.5', gradYear: '2027', school: 'Central High',    avatar: 'lanecooper',  amountOwed: 125, feesPaid: false },
    { name: 'Emery Foster',  position: 'Center Back',    jersey: '28', gpa: '3.9', gradYear: '2025', school: 'North Prep',      avatar: 'emeryfoster', amountOwed: 0,   feesPaid: true },
    { name: 'Drew Mason',    position: 'Goalkeeper',     jersey: '30', gpa: '3.6', gradYear: '2026', school: 'Central High',    avatar: 'drewmason',   amountOwed: 0,   feesPaid: true },
    { name: 'Sage Thompson', position: 'Striker',        jersey: '06', gpa: '4.0', gradYear: '2027', school: 'Valley Academy',  avatar: 'sagethompson',amountOwed: 0,   feesPaid: true },
    { name: 'River Collins', position: 'Midfield',       jersey: '04', gpa: '3.8', gradYear: '2025', school: 'Valley Academy',  avatar: 'rivercollins',amountOwed: 50,  feesPaid: false },
    { name: 'Oakley Brooks', position: 'Defense',        jersey: '25', gpa: '3.4', gradYear: '2026', school: 'North Prep',      avatar: 'oakleybrooks',amountOwed: 0,   feesPaid: true },
    { name: 'Quinn Miller',  position: 'Forward',        jersey: '07', gpa: '3.7', gradYear: '2027', school: 'Central High',    avatar: 'quinnmiller', amountOwed: 0,   feesPaid: true },
  ],
  [ // Pool 3
    { name: 'Avery Martinez',position: 'Guard',          jersey: '02', gpa: '3.9', gradYear: '2026', school: 'South Academy',   avatar: 'averymartinez',amountOwed: 0,  feesPaid: true },
    { name: 'Reagan Lewis',  position: 'Forward',        jersey: '13', gpa: '3.6', gradYear: '2027', school: 'Lakewood High',   avatar: 'reaganlewis', amountOwed: 250, feesPaid: false },
    { name: 'Jordan Green',  position: 'Midfielder',     jersey: '20', gpa: '3.8', gradYear: '2025', school: 'South Academy',   avatar: 'jordangreen', amountOwed: 0,   feesPaid: true },
    { name: 'Casey White',   position: 'Defense',        jersey: '31', gpa: '4.0', gradYear: '2026', school: 'Lakewood High',   avatar: 'caseywhite',  amountOwed: 0,   feesPaid: true },
    { name: 'Taylor Hall',   position: 'Striker',        jersey: '26', gpa: '3.5', gradYear: '2027', school: 'West Ridge Prep', avatar: 'taylorhall',  amountOwed: 0,   feesPaid: true },
    { name: 'Morgan Young',  position: 'Guard',          jersey: '10', gpa: '3.7', gradYear: '2025', school: 'West Ridge Prep', avatar: 'morganyoung', amountOwed: 175, feesPaid: false },
    { name: 'Dylan Roberts', position: 'Defense',        jersey: '38', gpa: '3.9', gradYear: '2026', school: 'South Academy',   avatar: 'dylanroberts',amountOwed: 0,   feesPaid: true },
    { name: 'Robin Cruz',    position: 'Winger',         jersey: '09', gpa: '3.6', gradYear: '2027', school: 'Lakewood High',   avatar: 'robincruz',   amountOwed: 0,   feesPaid: true },
  ],
];

export function demoTeamResources(teamId: string, userId: string, teamIndex: number, now: Date, committed = false) {
  if (committed) return { drills: [], practice_templates: [], documents: [], alerts: [], volunteers: [], fundraising: [], equipment: [] };
  const staff = COACHING_STAFF[teamIndex % COACHING_STAFF.length];
  const playerPool = PLAYER_POOLS[teamIndex % PLAYER_POOLS.length];
  const day = (offset: number) => new Date(now.getTime() + offset * 86400000).toISOString();
  const yesterday = day(-1);
  const weekAgo = day(-7);
  const tomorrow = day(1);
  const later = day(2);
  return {
      // Seeded drills use original first-party diagrams; no third-party video.
    drills: [
      {
        id: `d1_${teamId}`, title: 'Defensive Positioning Fundamentals',
        description: 'Practice on-ball and help-side positioning in a two-on-two shell drill. Move as the ball moves, communicate with your partner, and recover to your assignment.',
        videoUrl: '',
        mediaSourceUrl: '',
        coverImageUrl: '/demo-media/defensive-positioning.svg',
        additionalMedia: [
          { url: '/demo-media/defensive-positioning.svg', description: 'The Squad original practice diagram' }
        ],
        estimatedTime: '20 mins', createdAt: now.toISOString(), mandatoryWatch: false, mandatoryWatchThreshold: 75, watchedBy: {}
      },
      {
        id: `d2_${teamId}`, title: 'Agility Ladder & Speed Drills',
        description: 'Ladder drills, cone exercises, and explosive first-step training. Builds the quickness and footwork elite athletes use every game.',
        videoUrl: '',
        mediaSourceUrl: '',
        coverImageUrl: '/demo-media/agility-ladder.svg',
        additionalMedia: [
          { url: '/demo-media/agility-ladder.svg', description: 'The Squad original practice diagram' }
        ],
        estimatedTime: '25 mins', createdAt: now.toISOString(), mandatoryWatch: false, mandatoryWatchThreshold: 75, watchedBy: {}
      },
      {
        id: `d3_${teamId}`, title: 'Team Passing & Movement Patterns',
        description: 'Crisp passing mechanics and off-ball movement. These patterns build chemistry and create open looks through coordinated team motion.',
        videoUrl: '',
        mediaSourceUrl: '',
        coverImageUrl: '/demo-media/passing-movement.svg',
        additionalMedia: [
          { url: '/demo-media/passing-movement.svg', description: 'The Squad original practice diagram' }
        ],
        estimatedTime: '15 mins', createdAt: now.toISOString(), mandatoryWatch: false, mandatoryWatchThreshold: 75, watchedBy: {}
      },
      {
        id: `d4_${teamId}`, title: 'Conditioning & Endurance Circuit',
        description: 'High-intensity conditioning circuit designed to build game-ready stamina. Push through fatigue so you perform in the fourth quarter.',
        videoUrl: '',
        mediaSourceUrl: '',
        coverImageUrl: '/demo-media/conditioning-circuit.svg',
        additionalMedia: [
          { url: '/demo-media/conditioning-circuit.svg', description: 'The Squad original practice diagram' }
        ],
        estimatedTime: '30 mins', createdAt: now.toISOString(), mandatoryWatch: false, mandatoryWatchThreshold: 75, watchedBy: {}
      },
    ],
    practice_templates: [
      { id: `t1_${teamId}`, title: 'Defensive Masterclass', description: 'Elite defensive rotations and communication protocol.', drillIds: [`d1_${teamId}`, `d3_${teamId}`], createdAt: now.toISOString() },
      { id: `t2_${teamId}`, title: 'Athletic Development Block', description: 'Agility, speed, and conditioning circuit for peak physical performance.', drillIds: [`d2_${teamId}`, `d4_${teamId}`], createdAt: now.toISOString() }
    ],
    documents: [
      {
        id: `w1_${teamId}`, teamId, title: 'Annual Liability Waiver', type: 'waiver',
        isActive: true, assignedTo: ['all'], signatureCount: 3, required: true, createdAt: now.toISOString(),
        content: `PARTICIPANT LIABILITY WAIVER & RELEASE OF LIABILITY\n\nI, the undersigned participant (or parent/guardian if participant is a minor), acknowledge that participation in team sports and athletic activities involves inherent risks of physical injury, including but not limited to sprains, fractures, concussions, and other serious injuries.\n\nBy signing this waiver, I voluntarily agree to assume all risks associated with participation in practices, games, tournaments, and team-related activities organized by the team and its affiliated leagues.\n\nI hereby release, waive, discharge, and covenant not to sue the team, its coaches, administrators, officers, volunteers, sponsors, and affiliated organizations from any and all liability, claims, demands, or causes of action arising out of or related to any loss, damage, or injury that may be sustained during participation.\n\nI confirm that the participant is in good physical health and has no medical conditions that would prevent safe participation. I authorize team staff to seek emergency medical treatment on behalf of the participant if I cannot be reached.\n\nThis waiver shall be binding upon my heirs, executors, administrators, and legal representatives. I have read this waiver carefully, understand its terms, and sign it voluntarily.`
      },
      {
        id: `w2_${teamId}`, teamId, title: 'Media Release Form', type: 'waiver',
        isActive: true, assignedTo: ['all'], signatureCount: 2, required: false, createdAt: weekAgo,
        content: `MEDIA & PHOTOGRAPHY RELEASE AUTHORIZATION\n\nI, the undersigned, hereby grant permission to the team, its coaching staff, and authorized representatives to photograph, record video, and capture audio of the participant during team practices, games, tournaments, events, and any other team-related activities.\n\nI authorize the team to use, publish, and distribute any such photographs, video footage, or audio recordings for purposes including but not limited to: team websites and social media accounts, promotional materials, sponsor content, highlight reels, and press coverage.\n\nI understand that I will not receive compensation for this authorization and that the team retains all rights to the media captured. I waive any right to inspect or approve the finished product.\n\nThis release applies to all media formats including digital, print, broadcast, and online platforms. I understand this authorization remains in effect for the duration of the current season and any subsequent seasons unless revoked in writing.\n\nIf the participant is a minor, I confirm that I am the parent or legal guardian and have full authority to grant this release.`
      },
      {
        id: `w3_${teamId}`, teamId, title: 'Medical Clearance 2024', type: 'waiver',
        isActive: true, assignedTo: ['all'], signatureCount: 5, required: true, createdAt: day(-30),
        content: `PRE-SEASON MEDICAL CLEARANCE & HEALTH DISCLOSURE FORM\n\nParticipant Health Declaration\n\nI certify that the participant has undergone a physical examination by a licensed physician within the past 12 months and has been cleared for full athletic participation, including high-intensity training, competitive games, and multi-day tournaments.\n\nMedical History Disclosure: I confirm that the participant has disclosed all relevant medical conditions, including but not limited to: cardiovascular conditions, asthma or respiratory issues, musculoskeletal injuries, neurological conditions, and any prescribed medications that may affect athletic performance or require administration during team activities.\n\nEmergency Medical Information: I authorize the team's certified athletic trainer or coaching staff to administer basic first aid in the event of an injury. In the event of a serious medical emergency, I authorize emergency medical services to be contacted and appropriate treatment to be provided.\n\nAllergies & Medications: Any known allergies and current medications have been documented on the participant's confidential health record on file with the team administrator.\n\nI affirm that all information provided is accurate and complete, and I agree to notify the team immediately of any change in the participant's medical status during the season.`
      }
    ],
    alerts: [
      { id: `a1_${teamId}`, title: 'Venue Change', message: 'Match moved to Court 4 due to maintenance.', audience: 'everyone', createdAt: yesterday, createdBy: userId }
    ],
    volunteers: [
      { id: `vol1_${teamId}`, title: 'Tournament Concessions', description: 'Help run the stand during the multi-day event.', date: tomorrow, location: 'Premier Sports Park', startTime: '09:00', endTime: '15:00', spots: 5, hoursPerSlot: 2, points: 10, isShareable: true, signups: { [`u3_${teamId}`]: { userId: `u3_${teamId}`, userName: playerPool[0].name, status: 'pending', createdAt: yesterday } } },
      { id: `vol2_${teamId}`, title: 'Match Day Photography', description: 'Capture high-quality action shots for the social feed.', date: later, startTime: '18:00', endTime: '20:00', spots: 2, hoursPerSlot: 2, points: 25, signups: {} }
    ],
    fundraising: [
      { 
        id: `fund1_${teamId}`, 
        title: 'Elite Performance Kits', 
        description: 'Raising funds for professional away kits, warm-up gear, and technical equipment for the full squad.', 
        goalAmount: 5000, 
        currentAmount: 3250, 
        raisedAmount: 3250,
        deadline: day(30),
        isShareable: true,
        eTransferDetails: 'Send to team@squad.pro with campaign ID in memo.',
        donations: [
          { id: `don1_${teamId}`, donorName: 'Riverside Athletics Corp', amount: 1500, status: 'verified', method: 'bank_transfer', note: 'Annual club sponsorship commitment.', createdAt: day(-8) },
          { id: `don2_${teamId}`, donorName: 'Smith Family', amount: 500, status: 'verified', method: 'etransfer', note: 'Go team!', createdAt: day(-5) },
          { id: `don3_${teamId}`, donorName: 'Coach Rodriguez', amount: 250, status: 'verified', method: 'cash', note: 'Personal contribution.', createdAt: day(-3) },
          { id: `don4_${teamId}`, donorName: 'Anonymous Supporter', amount: 1000, status: 'verified', method: 'external', note: '', createdAt: day(-1) },
          { id: `don5_${teamId}`, donorName: 'Johnson Family', amount: 150, status: 'pending', method: 'etransfer', note: 'Sent via email transfer.', createdAt: day(-2) },
          { id: `don6_${teamId}`, donorName: 'Metro Sports Foundation', amount: 200, status: 'pending', method: 'external', note: 'Grant application pending review.', createdAt: now.toISOString() },
        ]
      }
    ],
    equipment: [
      { id: `eq1_${teamId}`, name: 'Official Match Balls', category: 'Training Gear', totalQuantity: 30, availableQuantity: 24, status: 'Active', description: 'Institutional grade size 5 match balls. Serialized tracking.', assignments: { [`u3_${teamId}`]: { userId: `u3_${teamId}`, userName: playerPool[0].name, quantity: 6, date: yesterday } } },
      { id: `eq2_${teamId}`, name: 'Varsity Travel Jackets', category: 'Uniforms', totalQuantity: 20, availableQuantity: 20, status: 'Active', description: 'Heavyweight weather-resistant travel kits.', assignments: {} },
      { id: `eq3_${teamId}`, name: 'Field Medical Kit Pro', category: 'Medical', totalQuantity: 2, availableQuantity: 1, status: 'Active', description: 'Fully stocked pitch-side trauma kit.', assignments: { [`u1_${teamId}`]: { userId: `u1_${teamId}`, userName: staff.headName, quantity: 1, date: now.toISOString() } } }
    ],
  };
}
