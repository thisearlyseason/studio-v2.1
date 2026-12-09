import {adminDb} from '@/lib/firebase-admin';
import {seasonCollectionName} from '@/lib/season-contract';
import type {Transaction} from 'firebase-admin/firestore';

export async function currentSeasonWorkspace(teamId: string, transaction?: Transaction) {
  const pointerRef = adminDb.collection('seasonWorkspaces').doc(teamId);
  const snapshot = transaction ? await transaction.get(pointerRef) : await pointerRef.get();
  const seasonId = snapshot.data()?.currentSeasonId || 'original';
  const original = seasonId === 'original';
  const root = original ? adminDb.collection('teams').doc(teamId) : pointerRef.collection('seasons').doc(seasonId);
  const name = (value: string) => original ? value : seasonCollectionName(value);
  return {
    seasonId, original, root, name,
    collection: (value: string) => root.collection(name(value)),
    async isCurrent(tx: Transaction) {
      return ((await tx.get(pointerRef)).data()?.currentSeasonId || 'original') === seasonId;
    },
  };
}
