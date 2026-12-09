import type { Resource, ResourceType, Difficulty } from './sports-hub-resources';

type ResourceSeed = { id: string; title: string; description: string; type: ResourceType; sport: string; difficulty: Difficulty; tags: string[]; isVideo?: boolean; videoUrl?: string; videoCredit?: string };

const generalSeeds: ResourceSeed[] = [
  { id: 'expanded-season-kickoff-plan', title: 'Season Kickoff Operations Plan', description: 'A first-week checklist for rosters, staff, facilities, communication, and family orientation.', type: 'season-planner', sport: 'General', difficulty: 'beginner', tags: ['season kickoff', 'operations', 'planning'] },
  { id: 'expanded-weekly-practice-grid', title: 'Weekly Practice Grid Template', description: 'Map objectives, groups, equipment, transitions, and recovery across a complete training week.', type: 'practice-template', sport: 'General', difficulty: 'beginner', tags: ['practice', 'weekly planning', 'template'] },
  { id: 'expanded-game-day-command-sheet', title: 'Game-Day Command Sheet', description: 'Keep contacts, roles, arrival times, equipment, safety notes, and escalation steps together.', type: 'game-day-checklist', sport: 'General', difficulty: 'beginner', tags: ['game day', 'roles', 'checklist'] },
  { id: 'expanded-parent-welcome-pack', title: 'Parent Welcome Pack Outline', description: 'A ready structure for expectations, contacts, fees, travel, safety, and communication preferences.', type: 'parent-communication', sport: 'General', difficulty: 'beginner', tags: ['parents', 'welcome', 'communication'] },
  { id: 'expanded-volunteer-shift-planner', title: 'Volunteer Shift Planner', description: 'Assign bounded volunteer roles with shift windows, backups, handoffs, and contact details.', type: 'volunteer-guide', sport: 'General', difficulty: 'beginner', tags: ['volunteers', 'shifts', 'roles'] },
  { id: 'expanded-emergency-contact-card', title: 'Emergency Contact Card Template', description: 'Organize facility addresses, emergency numbers, first-aid roles, and incident documentation prompts.', type: 'emergency-action-plan', sport: 'General', difficulty: 'intermediate', tags: ['emergency', 'first aid', 'contacts'] },
  { id: 'expanded-team-fundraising-calendar', title: 'Team Fundraising Calendar', description: 'Plan ethical fundraising activities, owners, deadlines, communication, and reconciliation.', type: 'fundraising-ideas', sport: 'General', difficulty: 'intermediate', tags: ['fundraising', 'budget', 'calendar'] },
  { id: 'expanded-equipment-checkout-log', title: 'Equipment Checkout and Return Log', description: 'Track shared gear, condition, assigned athlete or coach, storage location, and return date.', type: 'equipment-list', sport: 'General', difficulty: 'beginner', tags: ['equipment', 'inventory', 'checkout'] },
  { id: 'expanded-away-game-travel-pack', title: 'Away Game Travel Pack', description: 'Prepare transportation, permissions, contacts, documents, medication, and arrival details.', type: 'travel-checklist', sport: 'General', difficulty: 'intermediate', tags: ['travel', 'away game', 'safety'] },
  { id: 'expanded-coach-huddle-agenda', title: 'Coach Huddle Agenda', description: 'A 15-minute agenda for staffing, athlete notes, practice objectives, and safety updates.', type: 'coach-meeting-agenda', sport: 'General', difficulty: 'beginner', tags: ['coaches', 'meeting', 'alignment'] },
  { id: 'expanded-balanced-lineup-sheet', title: 'Balanced Lineup Planning Sheet', description: 'Record rotation principles, position coverage, substitutions, and development goals.', type: 'lineup-template', sport: 'General', difficulty: 'intermediate', tags: ['lineup', 'rotations', 'development'] },
  { id: 'expanded-tournament-host-pack', title: 'Tournament Host Operations Pack', description: 'Coordinate venue, officials, check-in, schedule buffers, results, and participant messaging.', type: 'tournament-checklist', sport: 'General', difficulty: 'advanced', tags: ['tournament', 'host', 'operations'] },
  { id: 'expanded-season-review-workbook', title: 'Season Review Workbook', description: 'Review participation, safety, budget, feedback, and improvements before the next cycle.', type: 'season-planner', sport: 'General', difficulty: 'intermediate', tags: ['season review', 'feedback', 'planning'] },
  { id: 'expanded-practice-transition-map', title: 'Practice Transition Map', description: 'Reduce idle time by documenting equipment moves, group changes, and coach handoffs.', type: 'practice-template', sport: 'General', difficulty: 'intermediate', tags: ['practice', 'transitions', 'pacing'] },
  { id: 'expanded-weather-message-kit', title: 'Weather Update Message Kit', description: 'Clear templates for heat, lightning, air quality, delays, relocation, and cancellation.', type: 'parent-communication', sport: 'General', difficulty: 'beginner', tags: ['weather', 'parents', 'alerts'] },
  { id: 'expanded-accessibility-audit', title: 'Sports Program Accessibility Audit', description: 'Review routes, communication, equipment, scheduling, and accommodation follow-through.', type: 'emergency-action-plan', sport: 'General', difficulty: 'intermediate', tags: ['accessibility', 'inclusion', 'audit'] },
  { id: 'expanded-sponsor-deliverables-sheet', title: 'Sponsor Deliverables Sheet', description: 'Track agreed visibility, deadlines, assets, approvals, and post-event proof.', type: 'fundraising-ideas', sport: 'General', difficulty: 'intermediate', tags: ['sponsors', 'fundraising', 'events'] },
  { id: 'expanded-uniform-measurement-list', title: 'Uniform Measurement and Order List', description: 'Collect sizes, names, quantities, payment status, and exchange notes without duplicate orders.', type: 'equipment-list', sport: 'General', difficulty: 'beginner', tags: ['uniforms', 'orders', 'inventory'] },
  { id: 'expanded-tournament-officials-roster', title: 'Tournament Officials Roster', description: 'Record assignments, availability, rates, contacts, and backup coverage for each game block.', type: 'tournament-checklist', sport: 'General', difficulty: 'intermediate', tags: ['officials', 'tournament', 'schedule'] },
  { id: 'expanded-parent-meeting-agenda', title: 'Parent Meeting Agenda and Notes', description: 'Keep a focused record of expectations, questions, decisions, and follow-up owners.', type: 'parent-communication', sport: 'General', difficulty: 'beginner', tags: ['parents', 'meeting', 'notes'] },
  { id: 'expanded-team-transport-plan', title: 'Team Transportation Plan', description: 'Document approved drivers, permissions, pickup points, emergency contacts, and changes.', type: 'travel-checklist', sport: 'General', difficulty: 'advanced', tags: ['transportation', 'travel', 'safety'] },
];

const drillSeeds: ResourceSeed[] = [
  { id: 'expanded-drill-first-touch-gates', title: 'First-Touch Gates', description: 'A progressive receiving drill that teaches athletes to scan, open their body, and play forward.', type: 'drill', sport: 'Soccer', difficulty: 'beginner', tags: ['first touch', 'soccer', 'scanning'] },
  { id: 'expanded-drill-3v2-transition', title: '3v2 Transition Waves', description: 'Train quick attacking decisions and defensive recovery through continuous small-sided waves.', type: 'drill', sport: 'Soccer', difficulty: 'intermediate', tags: ['transition', 'soccer', 'small-sided'] },
  { id: 'expanded-drill-closeout-corner', title: 'Closeout Corner', description: 'Build controlled closeouts, communication, and help positioning with short competitive reps.', type: 'drill', sport: 'Basketball', difficulty: 'beginner', tags: ['closeout', 'basketball', 'defense'] },
  { id: 'expanded-drill-pivot-pass-relay', title: 'Pivot Pass Relay', description: 'Teach basketball players to establish a target, pivot under pressure, and deliver an accurate pass.', type: 'drill', sport: 'Basketball', difficulty: 'beginner', tags: ['passing', 'basketball', 'pivot'] },
  { id: 'expanded-drill-serve-receive-triangles', title: 'Serve-Receive Triangles', description: 'Improve volleyball platform angles, communication, and movement into the next action.', type: 'drill', sport: 'Volleyball', difficulty: 'intermediate', tags: ['serve receive', 'volleyball', 'communication'] },
  { id: 'expanded-drill-block-footwork-ladder', title: 'Block Footwork Ladder', description: 'Progress lateral movement and timing for volleyball blockers using repeatable footwork patterns.', type: 'drill', sport: 'Volleyball', difficulty: 'advanced', tags: ['blocking', 'volleyball', 'footwork'] },
  { id: 'expanded-drill-hockey-support-lanes', title: 'Support Lane Passing', description: 'Teach hockey players to create width, give a safe outlet, and move after the pass.', type: 'drill', sport: 'Hockey', difficulty: 'beginner', tags: ['passing', 'hockey', 'support'] },
  { id: 'expanded-drill-hockey-corner-cycle', title: 'Corner Cycle Decisions', description: 'Practice puck protection, support angles, and quick decisions around the offensive zone.', type: 'drill', sport: 'Hockey', difficulty: 'advanced', tags: ['hockey', 'cycling', 'decision making'] },
  { id: 'expanded-drill-base-stealing-read', title: 'Base-Stealing Read', description: 'Develop baseball runners’ leads, first movement, and safe decision-making from a live read.', type: 'drill', sport: 'Baseball', difficulty: 'intermediate', tags: ['base running', 'baseball', 'reads'] },
  { id: 'expanded-drill-infield-funnel', title: 'Infield Funnel and Throw', description: 'Rehearse ground-ball approach, footwork, transfer, and accurate throws under time pressure.', type: 'drill', sport: 'Baseball', difficulty: 'beginner', tags: ['infield', 'baseball', 'fielding'] },
  { id: 'expanded-drill-football-box-fit', title: 'Box Fit and Leverage', description: 'Build safe tackling posture, leverage, and gap communication with controlled football repetitions.', type: 'drill', sport: 'Football', difficulty: 'advanced', tags: ['football', 'defense', 'leverage'] },
  { id: 'expanded-drill-football-route-spacing', title: 'Route Spacing Windows', description: 'Help receivers and quarterbacks recognize spacing, timing, and open windows in a compact setup.', type: 'drill', sport: 'Football', difficulty: 'intermediate', tags: ['football', 'routes', 'spacing'] },
  { id: 'expanded-drill-lacrosse-passing-box', title: 'Lacrosse Passing Box', description: 'Develop catch-and-release timing, off-hand confidence, and communication in a moving box.', type: 'drill', sport: 'Lacrosse', difficulty: 'beginner', tags: ['lacrosse', 'passing', 'communication'] },
  { id: 'expanded-drill-lacrosse-slide-recovery', title: 'Slide and Recovery', description: 'Train defenders to communicate the slide, protect the middle, and recover with urgency.', type: 'drill', sport: 'Lacrosse', difficulty: 'advanced', tags: ['lacrosse', 'defense', 'slides'] },
  { id: 'expanded-drill-track-relay-handover', title: 'Relay Handover Rhythm', description: 'Practice acceleration, visual cues, and a clean exchange through progressive relay distances.', type: 'drill', sport: 'Track & Field', difficulty: 'intermediate', tags: ['relay', 'track', 'handover'] },
  { id: 'expanded-drill-track-acceleration-wall', title: 'Acceleration Wall Series', description: 'Teach body angles and force application with short, controlled acceleration efforts.', type: 'drill', sport: 'Track & Field', difficulty: 'beginner', tags: ['acceleration', 'track', 'mechanics'] },
  { id: 'expanded-drill-tennis-recovery-split', title: 'Recovery Split-Step', description: 'Improve tennis players’ readiness, balance, and first movement after every shot.', type: 'drill', sport: 'Tennis', difficulty: 'beginner', tags: ['tennis', 'footwork', 'recovery'] },
  { id: 'expanded-drill-tennis-crosscourt-pattern', title: 'Crosscourt Pattern Builder', description: 'Use cooperative patterns to teach depth, margin, and purposeful court movement.', type: 'drill', sport: 'Tennis', difficulty: 'intermediate', tags: ['tennis', 'patterns', 'consistency'] },
  { id: 'expanded-drill-rugby-support-line', title: 'Support Line Timing', description: 'Build running angles, communication, and support decisions after contact or a break.', type: 'drill', sport: 'Rugby', difficulty: 'intermediate', tags: ['rugby', 'support', 'running lines'] },
  { id: 'expanded-drill-rugby-tackle-technique', title: 'Safe Tackle Technique Progression', description: 'A progressive, coach-supervised sequence for body position, tracking, and safe completion.', type: 'drill', sport: 'Rugby', difficulty: 'advanced', tags: ['rugby', 'tackling', 'safety'] },
  { id: 'expanded-drill-general-reaction-colors', title: 'Reaction Color Calls', description: 'A multi-sport reaction game that develops scanning, movement quality, and fast choices.', type: 'drill', sport: 'General', difficulty: 'beginner', tags: ['reaction', 'movement', 'multi-sport'] },
];

const additionalVideoUrls = [
  'https://www.youtube.com/embed/SM9ECNPk1sA',
  'https://www.youtube.com/embed/HHVF4K2aFTA',
  'https://www.youtube.com/embed/6Px5YfwvpkM',
  'https://www.youtube.com/embed/BodeaYnXKbU',
  'https://www.youtube.com/embed/-nspljeyz68',
  'https://www.youtube.com/embed/HLHhVyiOExA',
  'https://www.youtube.com/embed/U9RS9D69_9M',
  'https://www.youtube.com/embed/3ckHPv9ufn0',
  'https://www.youtube.com/embed/SM9ECNPk1sA?rel=0',
  'https://www.youtube.com/embed/HHVF4K2aFTA?rel=0',
];

function makeAdditionalSeeds(type: ResourceType, prefix: string, sport: string, titles: string[], tags: string[], video = false): ResourceSeed[] {
  return titles.map((title, index) => ({
    id: `${prefix}-${index + 1}`,
    title,
    description: `${title}: a ready-to-use ${type.replaceAll('-', ' ')} for organized, safe, and inclusive sports programs.`,
    type, sport, difficulty: (['beginner', 'intermediate', 'advanced'] as Difficulty[])[index % 3],
    tags: [...tags, type],
    ...(video ? { isVideo: true, videoUrl: additionalVideoUrls[index], videoCredit: 'The Squad Sports Hub' } : {}),
  }));
}

const additionalSeeds: ResourceSeed[] = [
  ...makeAdditionalSeeds('practice-plan', 'expanded-practice-plan', 'General', ['60-Minute Fundamentals Practice Plan', '90-Minute Skills and Scrimmage Plan', 'Rainy-Day Indoor Practice Plan', 'Low-Equipment Practice Plan', 'First Week Team-Building Practice', 'Pre-Game Walkthrough Practice', 'Post-Break Return Practice', 'Small-Group Skills Practice', 'Recovery-Focused Practice Plan', 'End-of-Season Celebration Practice'], ['practice plan', 'coaching', 'session design']),
  ...makeAdditionalSeeds('drill', 'expanded-drill-library', 'General', ['Mirror Movement Reaction Drill', 'Numbers-Up Decision Drill', 'Four-Corner Passing Drill', 'Defensive Recovery Race', 'Scanning Before Receiving Drill', 'Quick Feet Balance Circuit', 'Pressure-and-Release Game', 'Communication Relay Drill', 'Finish Under Fatigue Drill', 'Team Shape Freeze-and-Play Drill'], ['drill', 'skills', 'training']),
  ...makeAdditionalSeeds('video', 'expanded-video-library', 'General', ['Warm-Up Movement Video Guide', 'Youth Defensive Footwork Video', 'Small-Sided Games Coaching Video', 'How to Run a Safe Cooldown', 'Practice Planning Whiteboard Walkthrough', 'Parent Meeting Communication Video', 'Tournament Check-In Demonstration', 'Athlete Goal-Setting Video', 'Equipment Safety Inspection Video', 'Coach Feedback Techniques Video'], ['video', 'coaching', 'education'], true),
  ...makeAdditionalSeeds('season-planner', 'expanded-season-planner', 'General', ['12-Week Season Roadmap', 'Eight-Week Development Cycle', 'Tryout-to-Opening-Day Planner', 'Midseason Reset Planner', 'Holiday Break Training Planner', 'Tournament Season Planner', 'Multi-Team Program Calendar', 'Athlete Development Review Calendar', 'Volunteer Recruitment Season Planner', 'Season Closeout and Handoff Planner'], ['season', 'calendar', 'planning']),
  ...makeAdditionalSeeds('game-day-checklist', 'expanded-game-day-checklist', 'General', ['Home Game Arrival Checklist', 'Away Game Departure Checklist', 'Officials and Scorekeeper Checklist', 'Weather-Ready Game Day Checklist', 'Youth Game Safety Checklist', 'Game-Day Equipment Loadout', 'Roster and Eligibility Check', 'Post-Game Closeout Checklist', 'Doubleheader Game-Day Checklist', 'Game-Day Accessibility Checklist'], ['game day', 'checklist', 'operations']),
  ...makeAdditionalSeeds('tournament-checklist', 'expanded-tournament-checklist', 'General', ['Tournament Registration Checklist', 'Tournament Bracket Publishing Checklist', 'Pool Play Operations Checklist', 'Finals Day Operations Checklist', 'Tournament Volunteer Briefing Checklist', 'Tournament Medical Station Checklist', 'Tournament Communications Checklist', 'Tournament Awards Checklist', 'Tournament Results Audit Checklist', 'Tournament Cleanup and Handoff Checklist'], ['tournament', 'checklist', 'events']),
  ...makeAdditionalSeeds('emergency-action-plan', 'expanded-emergency-plan', 'General', ['Heat and Hydration Response Plan', 'Lightning Delay Response Plan', 'Concussion Response Plan', 'Missing Participant Response Plan', 'Severe Weather Shelter Plan', 'Facility Evacuation Plan', 'Cardiac Emergency Response Plan', 'Allergic Reaction Response Plan', 'Safeguarding Concern Escalation Plan', 'Post-Incident Documentation Plan'], ['emergency', 'safety', 'response']),
  ...makeAdditionalSeeds('parent-communication', 'expanded-parent-communication', 'General', ['Season Welcome Email Pack', 'Practice Change Message Templates', 'Playing-Time Conversation Guide', 'Injury Update Communication Guide', 'Travel Weekend Information Pack', 'Weather Cancellation Message Pack', 'Fee Reminder Message Templates', 'Volunteer Request Message Pack', 'End-of-Season Survey Message', 'Coach Introduction Message Pack'], ['parents', 'communication', 'families']),
];

const worksheetExamples: Record<string, string[]> = {
  "expanded-drill-first-touch-gates": [
    "Where should the first touch take the ball?",
    "Set two receiving gates at different angles. Call the open gate while the pass travels. The receiver checks over a shoulder, takes the first touch toward the gate and passes back from the new angle."
  ],
  "expanded-drill-3v2-transition": [
    "How do three attackers create a spare pass?",
    "Start three attackers against two defenders with a target at either side. When a defender commits to the ball carrier, look for the free teammate. Switch roles before restarting from the other end."
  ],
  "expanded-drill-closeout-corner": [
    "How does a defender finish a closeout?",
    "Start with a pass to the corner. The defender closes the distance, slows before the receiver and stays balanced. Give the receiver a passing option so the defender has a decision to read."
  ],
  "expanded-drill-pivot-pass-relay": [
    "How do players find a target after pivoting?",
    "Set one passer between two possible receivers. Call a target after the catch. Keep the pivot foot established while turning and finish with an accurate pass before rotating roles."
  ],
  "expanded-drill-serve-receive-triangles": [
    "Who calls a serve between two receivers?",
    "Mark a triangle of receivers and send a controlled serve between two players. Ask one player to call early and the others to move into support. Reset and try the same seam again."
  ],
  "expanded-drill-block-footwork-ladder": [
    "How do blockers practise lateral timing?",
    "Mark two positions along the net. Start with footwork only and have a partner indicate the next position. Add a ball cue once players reach the marker balanced and under control."
  ],
  "expanded-drill-hockey-support-lanes": [
    "Where does the passer go after moving the puck?",
    "Mark two support lanes and give the puck carrier a passing option in each. After passing, the player fills the newly open lane. Freeze when two players occupy the same route and ask who can create width."
  ],
  "expanded-drill-hockey-corner-cycle": [
    "When should a corner player release the puck?",
    "Place a supporter along the boards and a second outlet away from pressure. Start with a guided defender. Ask the puck carrier to find the visible outlet and move again after releasing the pass."
  ],
  "expanded-drill-base-stealing-read": [
    "What information starts a base-running decision?",
    "Use a coach as the pitcher and agree on the competition’s lead-off rules first. Mix a delivery with a hold. Reward a correct stay as well as a correct start, then reset without sliding."
  ],
  "expanded-drill-infield-funnel": [
    "How do infielders check the transfer before the throw?",
    "Roll a manageable ground ball and give the fielder a clear target. Watch the approach, fielding position and transfer separately. Record whether the throw reached the target before increasing the pace."
  ],
  "expanded-drill-football-box-fit": [
    "How can defenders practise gap assignments without contact?",
    "Mark the gaps with cones and walk through a run look. Have each defender name the assigned gap and stop at the marker. Check spacing together before changing the offensive alignment."
  ],
  "expanded-drill-football-route-spacing": [
    "How do receivers keep separate passing windows?",
    "Mark two routes with different depths. Walk both routes while the quarterback identifies the open window. Adjust the landmarks if both receivers arrive on the same line at the same moment."
  ],
  "expanded-drill-lacrosse-passing-box": [
    "How does a passing box encourage off-hand catches?",
    "Place a player at each corner and a clear target at shoulder height. Reverse the passing direction after a circuit. Track clean catches on each side before adding movement between corners."
  ],
  "expanded-drill-lacrosse-slide-recovery": [
    "Who covers the space after a defensive slide?",
    "Walk through an attacker beating the first defender. The helper calls the slide and another defender names the opening they cover. Freeze before contact and check that the middle remains covered."
  ],
  "expanded-drill-track-relay-handover": [
    "How do relay partners practise an exchange cue?",
    "Mark the exchange area under your meet’s rules. Rehearse with a walk-through, then build speed as both runners agree on the call. Record where the exchange occurred before adjusting the start marker."
  ],
  "expanded-drill-track-acceleration-wall": [
    "What should the coach observe in a wall drill?",
    "Use a stable wall and clear space. Demonstrate the intended starting posture and alternate controlled steps. Stop the repetition when posture changes and reset before increasing the pace."
  ],
  "expanded-drill-tennis-recovery-split": [
    "When does the receiver begin the split step?",
    "Have a partner feed to either side. The receiver watches the feeder’s contact and prepares to move in either direction. Keep the feed manageable until the first step consistently follows the ball."
  ],
  "expanded-drill-tennis-crosscourt-pattern": [
    "Where should partners aim in a crosscourt rally?",
    "Mark a generous crosscourt target inside the baseline. Count cooperative rallies that land in the target. Widen the target if players regularly end the rally while trying to hit the line."
  ],
  "expanded-drill-rugby-support-line": [
    "How does the support runner stay available?",
    "Mark a channel and walk two attackers forward. The supporter stays behind the ball and adjusts distance as the carrier turns. Pause at the pass and ask whether the receiver can continue forward."
  ],
  "expanded-drill-rugby-tackle-technique": [
    "What should a coach check before adding contact?",
    "Use a qualified rugby coach and the applicable age-grade rules. Start with a non-contact positioning walk-through. Let the coach determine readiness for any approved contact progression and stop when technique breaks down."
  ],
  "expanded-drill-general-reaction-colors": [
    "How do colour calls train a decision?",
    "Place contrasting markers around a clear space. The coach names one marker after the player starts moving. Use both a spoken label and a visible cue when needed. Reset the direction between attempts."
  ],
  "expanded-practice-plan-1": [
    "How can one hour cover a skill and a game?",
    "Use ten minutes to introduce a single skill, two fifteen-minute stations to practise it, and twenty minutes of small-sided play. During the game, count when players choose the skill without a reminder."
  ],
  "expanded-practice-plan-2": [
    "Where should a scrimmage fit in ninety minutes?",
    "Reserve the final thirty minutes for play before filling the rest of the plan. Run one short game first to spot a problem, practise that decision at stations, then replay the situation."
  ],
  "expanded-practice-plan-3": [
    "What changes when practice moves indoors?",
    "Check the room boundaries and floor before setting out equipment. Replace long passes with short target gates. Leave a clear walking route between groups and lower the number of players in each game."
  ],
  "expanded-practice-plan-4": [
    "How can players practise with only two balls?",
    "Set up two passing groups. Give the off-ball players a moving support target or a defender to read. Swap the passer after each sequence so every player gets a turn."
  ],
  "expanded-practice-plan-5": [
    "How do new teammates learn names during practice?",
    "Start with pairs. Each player calls the receiver’s name before passing. Join two pairs for a short keep-away game and ask each group to name one teammate who helped someone get open."
  ],
  "expanded-practice-plan-6": [
    "What belongs in the final walkthrough?",
    "Choose two situations the team expects to face. Walk through the starting positions and first decision at low speed. Ask the substitute entering each role to explain where they go."
  ],
  "expanded-practice-plan-7": [
    "Where should the first session after a break start?",
    "Repeat a familiar activity before introducing new material. Observe timing and communication during short rounds. Use the final round to decide which skill needs more practice at the next session."
  ],
  "expanded-practice-plan-8": [
    "How can four players get useful repetitions?",
    "Assign a passer, a receiver, a defender and an observer. Rotate after three attempts. Give the observer one question to answer, such as whether the receiver moved before the pass."
  ],
  "expanded-practice-plan-9": [
    "How do you organize a lighter practice day?",
    "Choose low-demand technical work with built-in pauses and let players report how they feel. Record participation and any adjustments privately so the next coach can plan the following session."
  ],
  "expanded-practice-plan-10": [
    "How can the final practice recognize every player?",
    "Let each small group choose a familiar activity and explain it to another group. Finish with one specific example of improvement for each athlete, including players who spent less time in games."
  ],
  "expanded-drill-library-1": [
    "What should the mirror player watch?",
    "Face a partner across a line. The leader changes direction within a small square while the partner stays opposite. Swap after a short round and compare which movements helped the partner stay balanced."
  ],
  "expanded-drill-library-2": [
    "How does a spare attacker change the decision?",
    "Start three attackers against two defenders and mark two target gates. Pause when both defenders close the same gate. Ask the ball carrier to identify the open teammate before restarting."
  ],
  "expanded-drill-library-3": [
    "How do four passing corners stay active?",
    "Place a receiver at each corner. Pass to the next corner, then move to support a different receiver. Reverse direction after a full circuit and check whether players look up before receiving."
  ],
  "expanded-drill-library-4": [
    "Where should the recovering defender go first?",
    "Start the defender a step behind the attacker. Mark a gate between the attacker and the target. The defender recovers through the gate and delays the attack without contact."
  ],
  "expanded-drill-library-5": [
    "What should a receiver notice before the ball arrives?",
    "Have a helper show a colour behind the receiver while the pass travels. The receiver names it before playing forward. Slow the pass if players can only guess."
  ],
  "expanded-drill-library-6": [
    "How do you tell speed from control?",
    "Place three floor markers in a short line. After crossing the last marker, ask the player to hold a balanced finish. Count controlled stops before asking for quicker footwork."
  ],
  "expanded-drill-library-7": [
    "When should the ball carrier release the pass?",
    "Create a small keep-away area with one outlet beyond the boundary. Award a point when pressure draws a defender and the ball reaches the free outlet. Rotate the outlet each round."
  ],
  "expanded-drill-library-8": [
    "What message does the next relay runner need?",
    "Choose one call that signals the exchange. The incoming player calls before reaching the marker and the outgoing player acknowledges it. Repeat at walking pace if either player misses the cue."
  ],
  "expanded-drill-library-9": [
    "How do you check finishing technique late in a round?",
    "Give each player a short movement task followed by a shot at a marked target. Record accuracy separately from speed. End the round when technique breaks down and allow recovery."
  ],
  "expanded-drill-library-10": [
    "What should players see when play freezes?",
    "Stop a small game while the ball is in play. Ask the ball carrier to name two passing options. Let one teammate reposition, then restart from the same moment and compare the options."
  ],
  "expanded-video-library-1": [
    "What should a warm-up observer look for?",
    "Watch the first movement and identify the direction, space and starting posture. Before trying the sequence, clear the team’s practice area and demonstrate a slower version players can follow."
  ],
  "expanded-video-library-2": [
    "How do you review defensive footwork?",
    "Pause before a change of direction. Ask which foot bears the defender’s weight and where the attacker could go next. Rehearse the same decision at walking pace with a partner."
  ],
  "expanded-video-library-3": [
    "How can a coach review a small-sided game?",
    "Draw the playing area and count the attackers, defenders and target options. Change one feature for your own group, then observe whether more players take part in each possession."
  ],
  "expanded-video-library-4": [
    "What belongs in a cooldown review?",
    "Notice how the session transitions from play to lower-intensity movement. Give players room to move at their own pace and time to report discomfort privately to the responsible adult."
  ],
  "expanded-video-library-5": [
    "How can you turn a whiteboard idea into a practice station?",
    "Draw the boundary, starting positions and first pass. Hand the diagram to an assistant and ask them to set up the station. Add any missing equipment or direction labels."
  ],
  "expanded-video-library-6": [
    "What can a coach rehearse before a parent meeting?",
    "Write a one-sentence opening, one decision families need to make and the deadline. Read the message aloud to an assistant and ask them to repeat the requested action."
  ],
  "expanded-video-library-7": [
    "How do you rehearse tournament check-in?",
    "Have one volunteer play the arriving coach and another run the desk. Try one complete roster and one missing entry. Record who resolves the exception while the queue keeps moving."
  ],
  "expanded-video-library-8": [
    "How can a player make a goal observable?",
    "Ask the athlete to describe one action they control. Replace a target such as playing better with a cue like checking both shoulders before receiving. Agree when to review progress."
  ],
  "expanded-video-library-9": [
    "What should an equipment inspection demonstrate?",
    "Choose one frequently shared item. Show how to identify it, where to record its condition and who decides whether it returns to use. Separate a damaged item from the ready equipment."
  ],
  "expanded-video-library-10": [
    "How can an assistant practise concise feedback?",
    "Watch one attempt and write down the action you saw. Give one cue the player can try immediately. During the next attempt, check that same action before adding another instruction."
  ],
  "expanded-season-planner-1": [
    "How should twelve weeks be laid out?",
    "Mark competition dates before scheduling training blocks. Group the remaining weeks by purpose and set one checkpoint per block. Move the checkpoint when a venue change removes a practice."
  ],
  "expanded-season-planner-2": [
    "What does an eight-week development cycle measure?",
    "Choose one observable skill and record the starting point in week one. Repeat the same activity midway and in the final week so the coach can compare like with like."
  ],
  "expanded-season-planner-3": [
    "Which dates connect tryouts to opening day?",
    "Record the roster decision, family acceptance deadline, uniform order and first game in order. Assign one owner to each handoff and confirm who contacts families still awaiting a decision."
  ],
  "expanded-season-planner-4": [
    "What should change at midseason?",
    "Compare planned attendance and actual attendance across recent sessions. Pick one adjustment the team can test for two weeks. Set a review date before changing another part of the schedule."
  ],
  "expanded-season-planner-5": [
    "What must families know before a holiday break?",
    "Publish the last team session and first return date together. Mark optional activities clearly. Ask families for availability before booking a session that relies on a minimum group size."
  ],
  "expanded-season-planner-6": [
    "Where should tournament travel appear on the calendar?",
    "Block arrival, team check-in and return travel as well as games. Add a provisional slot for progression rounds so families know which departure time could change."
  ],
  "expanded-season-planner-7": [
    "How do you spot a conflict between squads?",
    "Put the venue, squad and responsible coach beside every booking. Compare overlapping entries for shared staff and equipment as well as field space before sending the calendar to families."
  ],
  "expanded-season-planner-8": [
    "How do you schedule individual progress reviews?",
    "Give each player a review window and name the coach responsible. Record the agreed next step in a restricted player record. The shared calendar only needs the appointment time."
  ],
  "expanded-season-planner-9": [
    "When should volunteer recruitment begin?",
    "Work back from the first uncovered event. Allow time for invitations, required checks and a role briefing. Track confirmed shifts separately from people who have expressed interest."
  ],
  "expanded-season-planner-10": [
    "What should the next organizer inherit?",
    "Set dates for returning gear, settling invoices and handing over access. Record the owner of each open job. Ask the incoming organizer to confirm receipt of the final checklist."
  ],
  "expanded-game-day-checklist-1": [
    "Who opens the home venue?",
    "Name the keyholder, first staff arrival and backup contact. Check access to the field, change area and scorer’s table before players arrive. Record any closed entrance in the family update."
  ],
  "expanded-game-day-checklist-2": [
    "What should happen before an away departure?",
    "Confirm the passenger list privately, check bags against the equipment list and name the adult doing the final count. Give families the meeting point and the actual departure time separately."
  ],
  "expanded-game-day-checklist-3": [
    "How should officials and the scorer start together?",
    "Confirm game identity, team names and scoring format at the table. Agree who communicates corrections. Record the official’s decision before changing a disputed entry on the sheet."
  ],
  "expanded-game-day-checklist-4": [
    "Who makes the weather call?",
    "Confirm the venue’s decision-maker and the next update time. Keep the original game identifier in the message if the venue or time changes. Ask each team lead to acknowledge it."
  ],
  "expanded-game-day-checklist-5": [
    "What does a youth game safety check cover?",
    "Walk the playing boundary and identify the staff member responsible for the venue plan. Confirm how adults report a concern and who supervises players during any delay."
  ],
  "expanded-game-day-checklist-6": [
    "How do you know the loadout reached the field?",
    "Count bags at storage and again at the venue. Assign one person to check identifiers at both ends. Note missing items early enough for the home team to arrange a replacement."
  ],
  "expanded-game-day-checklist-7": [
    "How do you handle an unresolved roster entry?",
    "Mark the player for a private eligibility check and refer the decision to the designated organizer. Keep the original submission and the decision time together for the official record."
  ],
  "expanded-game-day-checklist-8": [
    "Who closes the venue after the game?",
    "Assign the result confirmation, gear return and site lockup separately. Walk the team area with a second adult. Tell the venue lead about damage before handing back the keys."
  ],
  "expanded-game-day-checklist-9": [
    "What changes between two games on the same day?",
    "Keep separate rosters and score sheets for each game. Mark the second warm-up location and the person bringing replacement supplies. Confirm any changed start time with both opponents."
  ],
  "expanded-game-day-checklist-10": [
    "How can a visitor check the accessible route?",
    "Trace the route from drop-off to registration and spectator seating. Identify steps, locked gates and alternative entrances. Give visitors a named contact who can confirm arrangements before arrival."
  ],
  "expanded-tournament-checklist-1": [
    "When is an entry ready for the draw?",
    "Check the team name, division, contact and required registration items. Track incomplete entries separately from accepted teams. Confirm the cutoff before publishing a bracket that assumes every entry is eligible."
  ],
  "expanded-tournament-checklist-2": [
    "What should you verify before publishing a bracket?",
    "Follow one team through each possible result. Check the destination slot, venue and earliest next start. Record the published version so organizers can identify a superseded bracket."
  ],
  "expanded-tournament-checklist-3": [
    "What does the pool table need before teams arrive?",
    "Publish the pool opponents, game identifiers and tie-break order. After each result, have a second person compare the standings with the score sheet before advancing teams."
  ],
  "expanded-tournament-checklist-4": [
    "What must the finals crew receive?",
    "Hand over confirmed finalists, game time, venue and the result sign-off contact. Check that awards and score sheets match the actual division before spectators arrive."
  ],
  "expanded-tournament-checklist-5": [
    "What belongs in a volunteer briefing?",
    "Give every volunteer a meeting point, shift end and contact for exceptions. Rehearse one likely question from a visiting team. Make clear who can change a schedule or approve entry."
  ],
  "expanded-tournament-checklist-6": [
    "Where should the medical station appear on the site plan?",
    "Confirm its location with the event’s qualified lead and mark access from each playing area. Share the contact route with officials and volunteers before opening the venue."
  ],
  "expanded-tournament-checklist-7": [
    "Which message goes out after a fixture changes?",
    "Identify the game, division, old details and replacement details together. Send the same version to team leads, officials and the venue. Record confirmations against the game identifier."
  ],
  "expanded-tournament-checklist-8": [
    "How do you avoid giving an award to the wrong team?",
    "Compare the division label and approved result with the awards list. Assign one person to confirm the recipient and another to stage the award before the presentation."
  ],
  "expanded-tournament-checklist-9": [
    "How can a second organizer audit a result?",
    "Match the game identifier on the signed result to the published fixture. Compare both team totals and the resulting standings. Record who approved any correction and when."
  ],
  "expanded-tournament-checklist-10": [
    "What does the venue handoff include?",
    "Assign cleanup areas by name, collect borrowed keys and count equipment before loading. Ask the venue representative to identify outstanding issues while the event crew is still available."
  ],
  "expanded-emergency-plan-1": [
    "What belongs on the heat decision sheet?",
    "List the organizer’s adopted heat policy, the person monitoring conditions and the next decision time. Record changes to venue, timing or participation and tell families where to find updates."
  ],
  "expanded-emergency-plan-2": [
    "Who communicates a lightning delay?",
    "Identify the authorized venue lead and shelter instructions before the event. During a delay, keep the group accounted for and record the lead’s next update. Follow the venue’s return decision."
  ],
  "expanded-emergency-plan-3": [
    "Who handles a suspected concussion?",
    "Use the organization’s concussion protocol and refer assessment to a qualified clinician. Record who contacted the guardian and who is responsible for follow-up. Keep private health details off the team feed."
  ],
  "expanded-emergency-plan-4": [
    "What information does the missing-participant lead need?",
    "Confirm the last known location and time with the supervising adult. Follow the venue’s missing-participant procedure and keep other participants supervised. Record actions centrally so searches and notifications are coordinated."
  ],
  "expanded-emergency-plan-5": [
    "How should staff brief families on the shelter plan?",
    "Name the shelter, accessible route and regrouping location using the venue’s own labels. Assign a staff member to account for each group and report its status to the event lead."
  ],
  "expanded-emergency-plan-6": [
    "How do you prepare an evacuation roll call?",
    "Give each group a leader, an assembly point and access to an up-to-date attendance list. Practise the route with venue staff. Record missing or separated people through the designated lead."
  ],
  "expanded-emergency-plan-7": [
    "Which details must the cardiac emergency lead confirm?",
    "Have the venue’s qualified lead verify emergency access, the AED location and staff responsibilities against its response plan. Brief staff on contacting emergency services and directing responders to the correct entrance."
  ],
  "expanded-emergency-plan-8": [
    "How do staff find an athlete’s allergy plan?",
    "Confirm privately with the guardian and designated staff how the individual plan is accessed during an event. Brief authorized staff according to that plan and the venue’s emergency procedure."
  ],
  "expanded-emergency-plan-9": [
    "Where should a safeguarding concern be recorded?",
    "Use the organization’s designated reporting route and restrict access to responsible staff. Record observations, timing and the action taken. Follow emergency procedures when someone faces immediate danger."
  ],
  "expanded-emergency-plan-10": [
    "What belongs in a post-incident record?",
    "Separate observations from secondhand reports. Record the timeline, notifications and outstanding actions with owners. Store the record in the approved restricted location and agree who reviews it."
  ],
  "expanded-parent-communication-1": [
    "What belongs in a season welcome email?",
    "Give the first activity, arrival time, jersey details and contact in one message. Put required replies and their deadlines together so a family can act after one read."
  ],
  "expanded-parent-communication-2": [
    "How do you announce a moved practice?",
    "Name the squad and practice date first. Put the new time and venue on one line and mark what changed. Request a fresh RSVP if the coach needs updated numbers."
  ],
  "expanded-parent-communication-3": [
    "How should a playing-time conversation begin?",
    "Arrange a private conversation away from game day. Ask the player or guardian what they observed and explain the team’s approach. Agree on one development step and a follow-up date."
  ],
  "expanded-parent-communication-4": [
    "What can the team share after an injury?",
    "Ask the family what information they authorize. Use a private channel for individual updates and share only the practical schedule or coverage changes the wider team needs."
  ],
  "expanded-parent-communication-5": [
    "What should travel-weekend information include?",
    "Put departure, check-in and pickup details in chronological order. Identify the contact handling changes. Mark any return time that depends on tournament results as provisional."
  ],
  "expanded-parent-communication-6": [
    "How should a cancellation message read?",
    "Name the cancelled game or practice and its original time before giving any replacement details. If rescheduling is undecided, state when families can expect the next update."
  ],
  "expanded-parent-communication-7": [
    "How can a treasurer send a fee reminder privately?",
    "Give the amount, due date and payment route directly to the responsible adult. Include a private contact for questions. Reconcile recent payments before sending reminders."
  ],
  "expanded-parent-communication-8": [
    "How do you ask parents to fill one open shift?",
    "Name the job, location, start and end time. Explain who will brief the volunteer and how to reply. Close the request when someone confirms so families know the shift is filled."
  ],
  "expanded-parent-communication-9": [
    "How do you ask for feedback families can act on?",
    "Ask about one part of the season at a time. Invite one example of what worked and one change families would make. Tell respondents who reads the answers."
  ],
  "expanded-parent-communication-10": [
    "What should an introduction from a new coach say?",
    "Give your role, the group you coach and the next meeting time. Explain how families can reach you for routine questions and which channel handles urgent game-day changes."
  ],
  "expanded-season-kickoff-plan": [
    "What must be settled before the first practice?",
    "Start with the registration cutoff, the first field booking and the date families need the schedule. Work backwards from those three dates. Beside each job, write the person who can confirm it and where that confirmation will be kept.",
    "A field request is still pending until the venue confirms it. Give families a date for the next update before asking them to arrange a ride."
  ],
  "expanded-weekly-practice-grid": [
    "How do you fit three stations into an hour?",
    "Set aside 10 minutes for arrival and warm-up, three 12-minute stations and 14 minutes for transitions, review and departure. Put the coach, equipment and group size beside each station.",
    "Walk the route between stations before practice. If both groups need the same basket of balls at the switch, move the basket or change the order."
  ],
  "expanded-game-day-command-sheet": [
    "What goes on the copy at the scorer’s table?",
    "Put the field name, game time, officials contact and team check-in lead together. Mark who can approve a delayed start and who tells the next two teams.",
    "If a game moves from Field 2 to Field 4, cross out the old field, add the change time and confirm that both coaches received the update."
  ],
  "expanded-parent-welcome-pack": [
    "What should a new family be able to find in a minute?",
    "Put the first practice, arrival time, jersey colour and coach contact on the first page. Put season fees and their due dates together so families can plan ahead.",
    "Read the welcome pack as a parent joining midseason. Include a contact who can explain missed uniform orders, payment questions or an unfamiliar field entrance."
  ],
  "expanded-volunteer-shift-planner": [
    "What does a filled-in shift look like?",
    "Example shift: Saturday check-in, 8:15–9:15, at the north door. The first volunteer collects the roster from the team manager. The next volunteer takes over the table and returns the clipboard at closing.",
    "Leave room for a backup’s name and confirmation time. An empty backup field tells the coordinator where a single absence would leave a job uncovered."
  ],
  "expanded-emergency-contact-card": [
    "Which details belong on the venue copy?",
    "Record the venue address, entrance name, site contact and where the responsible staff member keeps the team contact list. Check the card at the actual entrance before distributing it.",
    "Keep a venue card separate from private family and health information. A copy handed to a visiting coach should contain only what that coach needs at the site."
  ],
  "expanded-team-fundraising-calendar": [
    "When should the treasurer reconcile a fundraiser?",
    "Put the sale date, deposit date and reconciliation deadline on separate calendar entries. Name the person collecting receipts and the person checking the deposit.",
    "For a Saturday sale, the Monday entry can say who compares the cash count against receipts. Record unresolved differences before announcing the total raised."
  ],
  "expanded-equipment-checkout-log": [
    "What does a complete checkout row contain?",
    "For example, record bag B-04, ten orange pinnies, one torn seam, the borrower and the return date. Write down who checked the bag back in.",
    "If nine pinnies come back, leave the row open and record the difference. A count at the bag level alone would hide the missing item."
  ],
  "expanded-away-game-travel-pack": [
    "What if the warm-up entrance differs from the parking entrance?",
    "List the parking address and athlete meeting point separately. Include the time the group leaves the meeting point for warm-up, along with the contact who stays behind for late arrivals.",
    "Check the directions from the visitor parking lot. A map pin in the middle of a sports complex may lead families to the wrong building."
  ],
  "expanded-coach-huddle-agenda": [
    "Which decisions fit into a short coach huddle?",
    "Spend five minutes on attendance and coverage, five on the practice objective and five on changes and owners. Write down which coach greets late arrivals while stations are running.",
    "Move private athlete matters to an appropriate follow-up. The shared agenda needs the action owner and timing, without personal details."
  ],
  "expanded-balanced-lineup-sheet": [
    "How do you record a substitution that happens early?",
    "Keep the planned change and the actual change in separate columns. If a player leaves at minute eight instead of minute twelve, enter eight beside the replacement.",
    "Before the next shift, check who has covered each position. Compare actual playing opportunities after the game while the substitutions are still easy to reconstruct."
  ],
  "expanded-tournament-host-pack": [
    "Who updates teams when one court falls behind?",
    "Name a court lead who reports the delay and a schedule lead who publishes the revised start. Keep the game identifier with the court number when sending the change.",
    "A 20-minute delay on Court 1 may affect a team booked next on Court 3. Check both teams’ next assignments before confirming the update."
  ],
  "expanded-season-review-workbook": [
    "Which decisions should carry into next season?",
    "Pick one issue from the season log and identify what the club can change. For example, repeated late arrivals at an away venue may call for a clearer meeting point.",
    "Give the change an owner, a deadline and a way to check it next season. Keep anonymous family feedback separate from a public summary."
  ],
  "expanded-practice-transition-map": [
    "What slows down the switch between stations?",
    "Sketch the starting corner for each group and the path to its next station. Mark any shared equipment that a coach needs to move.",
    "Time one switch during practice. If two groups cross through the active drill, move the waiting point before trying to speed up the athletes."
  ],
  "expanded-weather-message-kit": [
    "What should families do while a decision is pending?",
    "Identify the affected activity and give the time of the next update. Say whether families should wait at home, remain with their group or follow venue staff instructions.",
    "For a relocation, send the new venue and arrival time in the same message. Confirm the decision with the venue lead before publishing it."
  ],
  "expanded-accessibility-audit": [
    "How do organizers check a visitor’s route?",
    "Start where a visitor arrives, then trace the route to registration, spectator seating and washrooms. Record the exact location of each barrier and who can address it.",
    "Test directions with someone unfamiliar with the venue. Describe the available route plainly, and give families a private contact for accommodation questions."
  ],
  "expanded-sponsor-deliverables-sheet": [
    "How can a team show a sponsor what was delivered?",
    "Give each agreed item its own row. For a banner, record the approved artwork, display location, installation date and person responsible for removal.",
    "When the season closes, attach the agreed proof to that row. Keep a pending artwork approval separate from a completed display."
  ],
  "expanded-uniform-measurement-list": [
    "How do you avoid submitting the same jersey twice?",
    "Use one row per player and item. Record the supplier size, requested number, confirmation date and whether the order has been submitted.",
    "When a family changes a size, update the existing row. If the order already went to the supplier, mark an exchange request and confirm availability."
  ],
  "expanded-tournament-officials-roster": [
    "How do you confirm backup coverage between games?",
    "List the game, site, start time and assigned official together. Add the backup’s availability window and a contact who can approve a reassignment.",
    "Check travel time between sites before confirming consecutive games. Two open time slots can still overlap once the trip is included."
  ],
  "expanded-parent-meeting-agenda": [
    "What should families receive after the meeting?",
    "Send the decisions, deadlines and contact for each open question. Separate the dates everyone needs from the choices that require a reply.",
    "For a jersey order, record who collects sizes, when replies close and how late orders are handled. Keep private questions out of the shared notes."
  ],
  "expanded-team-transport-plan": [
    "How do you record a last-minute driver change?",
    "Update the trip row with the approved driver, meeting point and departure time. Confirm the change through the team’s agreed process with each affected family.",
    "Have the trip lead check acknowledgements before departure. Keep the passenger list in the restricted team copy and share only the relevant pickup details."
  ]
};

const worksheetDescriptions: Record<string,string> = {
  "expanded-season-kickoff-plan": "Plan the first week of the season with a roster deadline, a field confirmation and a date for sending families their first practice details.",
  "expanded-weekly-practice-grid": "Build a weekly practice grid with a coach, group size and equipment list for each station. See how three stations fit into an hour.",
  "expanded-game-day-command-sheet": "Give the scorer’s table one sheet with game times, field assignments and contacts. See who tells both teams when a game moves.",
  "expanded-parent-welcome-pack": "Prepare a welcome pack that tells families when to arrive, which jersey to wear, who to contact and how to handle a late uniform order.",
  "expanded-volunteer-shift-planner": "Plan volunteer shifts with start times, backups and a clear handoff. Use the sample check-in shift to brief the next person at the door.",
  "expanded-emergency-contact-card": "Record the venue address, entrance and staff contacts on one card. See which details belong in the team’s private copy.",
  "expanded-team-fundraising-calendar": "Schedule fundraising deadlines, deposits and receipt checks. Use the worked example to separate money collected from money raised.",
  "expanded-equipment-checkout-log": "Track each equipment bag by identifier, borrower and due date. See how to record damage at checkout and missing items at return.",
  "expanded-away-game-travel-pack": "Give families the parking address, athlete meeting point and warm-up time. Check directions from the visitor lot before the team travels.",
  "expanded-coach-huddle-agenda": "Run a 15-minute coach huddle covering attendance, station assignments and decisions. Leave with a named owner and deadline for each job.",
  "expanded-balanced-lineup-sheet": "Plan positions and substitutions, then record who actually played. Use the early substitution example to check coverage for the next shift.",
  "expanded-tournament-host-pack": "Coordinate tournament venues, officials and team updates. Trace how a delay on one court can affect the next game on another court.",
  "expanded-season-review-workbook": "Review attendance, spending and family feedback at season end. Assign each change an owner and a way to check it next season.",
  "expanded-practice-transition-map": "Map the route between practice stations, including shared equipment. Time one changeover and check where groups cross an active drill.",
  "expanded-weather-message-kit": "Write a weather update with the activity, family instructions and next decision time. Use the same message to confirm a new venue and arrival time.",
  "expanded-accessibility-audit": "Walk the route from visitor parking to registration, seating and washrooms. Record barriers, follow-up owners and a contact for accommodation requests.",
  "expanded-sponsor-deliverables-sheet": "Track each sponsorship promise from artwork approval to installation and removal. Attach proof of delivery to the matching item.",
  "expanded-uniform-measurement-list": "Record jersey numbers, sizes and order confirmations in one list. See how to handle size changes and exchanges after submission.",
  "expanded-tournament-officials-roster": "Assign officials by game, venue and start time. Check backup availability and travel time before confirming consecutive assignments.",
  "expanded-parent-meeting-agenda": "Send families the decisions and deadlines from a parent meeting. Track unanswered questions and keep private matters out of shared notes.",
  "expanded-team-transport-plan": "Plan team pickups with a driver, meeting point and departure time. Record acknowledgements when a trip changes and restrict the passenger list."
};

function makeResource(seed: ResourceSeed, index: number): Resource {
  return { ...seed, description: worksheetDescriptions[seed.id] || seed.description, downloadCount: 0, isFeatured: index === 0, isVideo: seed.isVideo ?? false, createdAt: '2026-08-08', videoUrl: seed.videoUrl, videoCredit: seed.videoCredit, content: { overview: seed.description, body: [
    '## ' + worksheetExamples[seed.id][0], ...worksheetExamples[seed.id].slice(1)
  ].join('\n\n') }, tags: seed.tags };
}

export const EXPANDED_RESOURCES: Resource[] = [...generalSeeds, ...drillSeeds, ...additionalSeeds].map(makeResource);
