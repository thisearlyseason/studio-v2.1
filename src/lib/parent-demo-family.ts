import type { TeamEvent } from '@/components/providers/team-provider';

export interface ParentDemoFamily {
  uid: string;
  teamIds: string[];
  games: TeamEvent[];
  events: TeamEvent[];
}

// One document lifetime, one freshly committed demo, one initial Family visit.
let committedFamily: ParentDemoFamily | null = null;

export function publishParentDemoFamily(family: ParentDemoFamily) {
  committedFamily = family;
}

export function readParentDemoFamily(uid?: string) {
  return committedFamily?.uid === uid ? committedFamily : null;
}

export function releaseParentDemoFamily(family: ParentDemoFamily, activeTeamId?: string) {
  if (family === committedFamily && activeTeamId && family.teamIds.includes(activeTeamId)) committedFamily = null;
}
