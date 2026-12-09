import type {
  SeasonDetails,
  SeasonScope,
  SeasonSelection,
  SeasonStatus,
} from './season-rollover';
export type { SeasonDetails, SeasonScope, SeasonSelection, SeasonStatus };
export type SeasonSummary = SeasonDetails & {
  id: string;
  status: SeasonStatus;
  scope?: SeasonScope;
  workspaceId?: string;
};
export type SeasonCatalog = {
  currentSeasonId: string;
  seasons: SeasonSummary[];
  canManage: boolean;
};
export type SeasonCandidate = {
  id: string;
  name: string;
  userId?: string;
  parentId?: string;
  guardianIds?: string[];
  formScope?: 'organization' | 'individual' | 'team';
  detail?: string;
};
export type SeasonCandidates = Record<keyof SeasonSelection, SeasonCandidate[]>;
export type SeasonRequest =
  | { action: 'catalog'; teamId: string }
  | { action: 'teams'; scope: SeasonScope; workspaceId: string }
  | { action: 'preview' | 'candidates'; teamId: string; seasonId?: string }
  | {
      action: 'history';
      teamId: string;
      seasonId: string;
      section: string;
      cursor?: string;
    }
  | { action: 'edit'; scope: SeasonScope; workspaceId: string; seasonId: string; details: SeasonDetails }
  | { action: 'delete'; scope: SeasonScope; workspaceId: string; seasonId: string }
  | { action: 'rename'; teamId: string; seasonId: 'original'; name: string }
  | {
      action: 'activate';
      teamId?: string;
      scope?: SeasonScope;
      workspaceId?: string;
      seasonId: string;
    }
  | {
      action: 'create';
      scope: SeasonScope;
      workspaceId: string;
      teamIds: string[];
      requestId: string;
      details: SeasonDetails;
      mode: 'blank' | 'copy';
      selections: Record<string, SeasonSelection>;
      sourceSeasonIds: Record<string, string>;
    };
export function seasonCollectionName(collection: string) {
  return 'season' + collection.charAt(0).toUpperCase() + collection.slice(1);
}
export type SeasonHistoryItem = {
  id: string;
  name: string;
  detail?: string;
  section?: string;
};
export type SeasonHistorySection = {
  key: string;
  title: string;
  items: SeasonHistoryItem[];
  nextCursor?: string;
};
