import type { Resource, ResourceType } from './sports-hub-resources';
import { ARTICLE_PRIMARY_SOURCES as sources } from './sports-hub-article-sources';

type Entry = { definition: string; question: string; answer: string };
const entries = {
  'volunteer-guide': ['A volunteer shift planner is a list of jobs, shift times and the people covering them.', 'Who covers check-in if a volunteer is late?', 'Write down both the first contact and the backup. For a 9 a.m. opening, ask the outgoing volunteer to stay until the backup arrives. Mark the handoff time beside the shift so nobody assumes the table is covered.'],
  'season-planner': ['A season planner is a shared calendar of deadlines, decisions and the people responsible for them.', 'What belongs beside each deadline?', 'Give each deadline one owner and a date for checking progress. If uniforms need four weeks to arrive, work back from opening day to the order date, then leave time for families to confirm sizes.'],
  'practice-template': ['A practice grid is a timetable showing what each group does and which coach runs each station.', 'How do two groups share one station?', 'Give each group a start time and name the coach who calls the switch. If two groups both need the only goal, move one group to passing practice while the other finishes.'],
  'practice-plan': ['A practice plan is a session outline that links a skill to an activity and a way to check progress.', 'What should a coach record after practice?', 'Record one observable result. For example, count how often a receiver looks up before the pass in the first round and the last. Use the comparison to choose the next session’s starting point.'],
  'drill': ['A coaching drill is a repeatable activity that gives athletes several chances to practise the same decision.', 'When should the coach change the drill?', 'Watch a few repetitions before changing the setup. If players wait longer than they play, split the line or add a second starting point. Change one constraint at a time so the coach can tell what helped.'],
  'game-day-checklist': ['A game-day checklist is a record of the jobs that have to be covered before play begins.', 'Who checks the field before teams warm up?', 'Write one name beside the field check and a time beside that name. If the playing area is unavailable, the field contact confirms the change and the team manager sends families the new meeting point.'],
  'parent-communication': ['A parent communication plan is a written agreement about where families receive updates and who answers questions.', 'What does a family need to do after reading the message?', 'End with one clear request. For a moved practice, give the new field, arrival time and jersey colour together. Ask families to confirm attendance by a stated time so the coach can plan groups.'],
  'emergency-action-plan': ['An emergency action plan is a venue-specific record of roles, contact numbers and access routes.', 'Could a visiting coach identify the right entrance?', 'Write the street address and the entrance name exactly as they appear at the venue. Ask a second staff member to follow the directions. Keep personal contact details in the team’s restricted copy.'],
  'equipment-list': ['An equipment log is a record of who has each item, its condition and when it is due back.', 'How do you track two bags that look alike?', 'Give each bag a different identifier. Record the identifier, borrower and return date on the same line. At return, compare the contents with the checkout entry before marking the bag available.'],
  'fundraising-ideas': ['A fundraising worksheet is a record of campaign costs, expected income and who reconciles receipts.', 'How much money did the fundraiser actually raise?', 'Subtract direct costs from the amount collected. For example, collecting $300 and spending $85 on supplies leaves $215 for the team. Mark promised donations separately until payment arrives.'],
  'lineup-template': ['A lineup sheet is a plan for positions, substitutions and playing opportunities.', 'What changes when a player is absent?', 'Mark the absence before assigning positions. Check which role is now uncovered and who was due for a break. Keep the planned lineup beside the actual substitutions so the next coach can see who played.'],
  'travel-checklist': ['A team travel checklist is a record of meeting points, transport arrangements and arrival contacts.', 'Who needs the update when a pickup point changes?', 'Send the revised address and pickup time to the driver, the athlete’s guardian and the trip lead. Record each acknowledgement beside the trip entry. An unanswered message still needs a follow-up.'],
  'coach-meeting-agenda': ['A coach meeting agenda is a short list of decisions to make before the next team activity.', 'How do you close a 15-minute coach meeting?', 'Reserve the last two minutes for decisions. Read each action back with its owner and deadline. If nobody can take a job, mark it open and tell the head coach before the next practice.'],
  'tournament-checklist': ['A tournament checklist is a shared record of game assignments, venue checks and handoffs between crews.', 'What happens if two games need the same official?', 'Compare the end of the first assignment with the start of the second, including travel between fields. Give the uncovered game a named backup and confirm the change with both field leads.'],
  'video': ['A coaching video guide is a viewing aid for practising a skill with a team.', 'What should players look for on a second viewing?', 'Choose one cue from the demonstration. Pause just before the decision and ask players what they can see. Replay the sequence, then try the same decision in a short practice round.'],
} satisfies Partial<Record<ResourceType, [string,string,string]>>;

const sourcesByType = {
  'practice-plan':['coachSeason','ltad'], 'practice-template':['coachLearning','pca'], drill:['coachLearning','pca'],
  'game-day-checklist':['pca','access'], 'tournament-checklist':['access','volunteer'], 'emergency-action-plan':['lightning','headsUp'],
  'parent-communication':['pca','maapp'], 'coach-meeting-agenda':['coachLearning','pca'], 'equipment-list':['helmet','mrsa'],
  'fundraising-ideas':['volunteer','irs'], 'travel-checklist':['maapp','access'], 'volunteer-guide':['volunteer','maapp'], 'season-planner':['coachSeason','ltad'],
} satisfies Partial<Record<ResourceType,(keyof typeof sources)[]>>;

export function resourceSources(type:ResourceType) {
  return type in sourcesByType ? sourcesByType[type as keyof typeof sourcesByType].map(id=>sources[id]) : [];
}
export function resourceGuidance(type:ResourceType): Entry | undefined {
  if (!(type in entries)) return;
  const [definition,question,answer]=entries[type as keyof typeof entries];
  return {definition,question,answer};
}
// Cycle through each topic so the last resource gets incoming links as well as the first.
export function relatedResources(resource:Resource, catalog:Resource[]) {
  const cluster=catalog.filter(r=>r.type===resource.type);
  const index=cluster.findIndex(r=>r.id===resource.id);
  const nearby=[...cluster.slice(index+1),...cluster.slice(0,index)];
  const others=catalog.filter(r=>r.type!==resource.type && (r.tags.some(tag=>resource.tags.includes(tag)) || (resource.sport!=='General' && r.sport===resource.sport)));
  return [...nearby,...others].slice(0,5);
}
