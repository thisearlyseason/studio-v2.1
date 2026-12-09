import { RESOURCES, type Resource, type ResourceType } from './sports-hub-resources';

export const WORKBOOKS = {
  'practice-plan': ['Practice plans for coaches and team managers', 'Choose a session for the time, space and equipment you have. Each plan explains where to start, what to observe and when to change the activity.'],
  drill: ['Drills for passing, movement and team decisions', 'Choose a drill by sport or skill. Each entry explains the starting positions, the decision athletes practise and what the coach should watch.'],
  video: ['How to use coaching videos at practice', 'Use these viewing questions to turn a coaching demonstration into a practice task, from reviewing footwork to rehearsing a parent meeting.'],
  'season-planner': ['Season planning from tryouts to handoff', 'Plan the dates that affect families, coaches and venues. Use the examples to resolve conflicts and give each decision an owner.'],
  'game-day-checklist': ['Game-day checklists for team managers', 'Follow a game from opening the venue to returning the keys. Find the right checklist for away travel, accessibility, doubleheaders and scorekeepers.'],
  'tournament-checklist': ['Tournament operations from entries to results', 'Work through registration, brackets, court delays and result checks. Each example identifies the handoff that keeps the next game moving.'],
  'emergency-action-plan': ['Venue emergency planning for sports organizers', 'Prepare contacts, access routes and staff assignments before an event. Use these planning prompts with your venue plan and qualified safety lead.'],
  'parent-communication': ['Messages sports families can act on', 'Prepare messages for a new season, a cancelled practice, travel changes, fees and volunteer shifts. See what families need in each update.'],
  'team-operations': ['Team operations worksheets for club volunteers', 'Plan volunteer shifts, equipment loans, fundraising, coach meetings and team travel. Use the worksheets to record who owns each job and when it changes hands.'],
  'score-sheet': ['How to keep score: examples and printable records', 'Choose your sport for a worked scoring entry, local rule checks and the matching printable score sheet. Use the reference beside each sport when a ruling is unclear.'],
} as const;

export type WorkbookTopic = keyof typeof WORKBOOKS;
const TOPIC_FOR_TYPE: Record<ResourceType, WorkbookTopic> = {
  'score-sheet':'score-sheet', 'practice-plan':'practice-plan', 'practice-template':'practice-plan',
  drill:'drill', video:'video', 'season-planner':'season-planner', 'lineup-template':'game-day-checklist',
  'game-day-checklist':'game-day-checklist', 'tournament-checklist':'tournament-checklist',
  'emergency-action-plan':'emergency-action-plan', 'parent-communication':'parent-communication',
  'volunteer-guide':'team-operations', 'coach-meeting-agenda':'team-operations',
  'fundraising-ideas':'team-operations', 'equipment-list':'team-operations', 'travel-checklist':'team-operations',
};
export function workbookTopic(resource: Resource): WorkbookTopic {
  return TOPIC_FOR_TYPE[resource.type];
}
export function workbookEntries(topic: WorkbookTopic) {
  return RESOURCES.filter(resource => workbookTopic(resource) === topic);
}
