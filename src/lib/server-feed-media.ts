import { getStorage } from 'firebase-admin/storage';
import { getAdminStorageBucketName } from '@/lib/firebase-admin';

export function feedMediaPath(teamId: string, postId: string, seasonId: string) {
  const prefix = seasonId === 'original' ? `teams/${teamId}` : `seasonWorkspaces/${teamId}/seasons/${seasonId}`;
  return `${prefix}/feed/${postId}/image`;
}

export function feedMediaFile(teamId: string, postId: string, seasonId = 'original') {
  return getStorage().bucket(getAdminStorageBucketName()).file(feedMediaPath(teamId,postId,seasonId));
}
