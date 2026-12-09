'use client';

import { 
  Firestore, 
  doc, 
  writeBatch,
  type WriteBatch,
  type DocumentData,
  type DocumentReference,
  type SetOptions,
  collection,
  serverTimestamp,
  setDoc,
  getDocs,
  deleteDoc,
  query,
  where
} from 'firebase/firestore';
import { populateDemoWorkspace } from '@/lib/demo-workspace-blueprint';
import { publishParentDemoFamily } from '@/lib/parent-demo-family';
export { pendingDemoYouthIdentity } from '@/lib/demo-workspace-blueprint';

type SeedBatch = Pick<WriteBatch, 'commit'> & {
  set(ref: DocumentReference, data: DocumentData, options?: SetOptions): unknown;
};

/**
 * BatchHelper — safely accumulates Firestore writes and auto-commits every
 * CHUNK_SIZE operations to stay well under the 500-op hard limit.
 * Tracks the last 20 document paths per chunk for permission-denied diagnostics.
 */
class BatchHelper {
  private readonly createBatch: () => SeedBatch;
  private batch: SeedBatch;
  private opCount = 0;
  // Firestore rules allow only a small number of document lookups across one
  // atomic batch. Demo writes repeatedly verify their owning team, so keep
  // chunks deliberately small even though Firestore's write-count limit is 500.
  // Five writes keeps rules-engine document lookups comfortably below the
  // multi-write access-call ceiling, including player/media writes that verify
  // both the player and owning squad.
  private readonly CHUNK_SIZE = 5;
  private chunkPaths: string[] = [];  // paths in current chunk for debugging
  private pendingChunks: Array<{ batch: SeedBatch; count: number; paths: string[] }> = [];

  constructor(createBatch: () => SeedBatch) {
    this.createBatch = createBatch;
    this.batch = createBatch();
  }

  set(ref: any, data: any, opts?: any) {
    // Track up to 20 paths per chunk so we know what was in the failing commit
    if (this.chunkPaths.length < 20) {
      this.chunkPaths.push(ref.path ?? ref._key?.path?.segments?.join('/') ?? String(ref));
    }
    // Trusted server code creates demo team roots first. League blueprints use
    // persistDemoLeague() so no client batch can mutate a league root directly.
    const isProtectedDemoRoot = /^teams\/[^/]+$/.test(ref.path || '') && data?.isDemo === true;
    if (opts) {
      this.batch.set(ref, data, opts);
    } else if (isProtectedDemoRoot) {
      this.batch.set(ref, data, { merge: true });
    } else {
      this.batch.set(ref, data);
    }
    this.opCount++;
    if (this.opCount >= this.CHUNK_SIZE) {
      this.queueCurrentChunk();
    }
    return this;
  }

  async maybeCommit() {
    if (this.pendingChunks.length > 0) {
      await this.flush();
    }
  }

  /**
   * Always commit the current batch immediately, regardless of op count.
   * Use this at strategic checkpoints to isolate writes into sequential,
   * independent commits — preventing one failing rule from poisoning an
   * entire batch of unrelated documents.
   */
  async flush() {
    this.queueCurrentChunk();
    while (this.pendingChunks.length > 0) {
      const chunk = this.pendingChunks.shift()!;
      await this._commitChunk(chunk);
    }
  }

  // Only use for distinct records whose authorization dependencies are committed.
  async flushIndependent() {
    this.queueCurrentChunk();
    while (this.pendingChunks.length) {
      const wave = this.pendingChunks.splice(0, 3);
      const outcomes = await Promise.allSettled(wave.map(chunk => this._commitChunk(chunk)));
      for (const outcome of outcomes) if (outcome.status === 'rejected') throw outcome.reason;
    }
  }

  async commit() {
    await this.flush();
  }

  private queueCurrentChunk() {
    if (this.opCount === 0) return;
    this.pendingChunks.push({
      batch: this.batch,
      count: this.opCount,
      paths: [...this.chunkPaths],
    });
    this.batch = this.createBatch();
    this.opCount = 0;
    this.chunkPaths = [];
  }

  private async _commitChunk(chunk: { batch: SeedBatch; count: number; paths: string[] }) {
    console.log(`[Demo] Committing batch chunk (${chunk.count} ops). Paths sampled:`, chunk.paths);
    const transientCodes = new Set([
      'aborted',
      'cancelled',
      'deadline-exceeded',
      'firestore/aborted',
      'firestore/cancelled',
      'firestore/deadline-exceeded',
      'firestore/internal',
      'firestore/unavailable',
      'internal',
      'unavailable',
    ]);
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        await chunk.batch.commit();
        return;
      } catch (err: any) {
        const code = typeof err?.code === 'string' ? err.code.toLowerCase() : '';
        const canRetry = transientCodes.has(code) && attempt < 3;
        if (!canRetry) {
          console.error('[Demo] Batch chunk FAILED. Paths in this chunk:', chunk.paths);
          throw err;
        }
        await new Promise(resolve => setTimeout(resolve, attempt * 500));
      }
    }
  }
}

/**
 * HIGH-SPEED ATOMIC SEEDER
 * Ensures a stable, predictable reset for demo users.
 * Pass isBetaTester=true to preserve the user's real name/email (beta accounts use real auth identities).
 */
export async function seedGuestDemoTeam(db: Firestore, userId: string, planId: string, demoNamespace: string, isBetaTester = false, idToken?: string) {
  const resourcesKey = `demo-team-resources:${userId}:${planId}`;
  const resourcesCommitted = !isBetaTester && sessionStorage.getItem(resourcesKey) === demoNamespace;
  sessionStorage.removeItem(resourcesKey);
  const activeDemoLeagueId = `demo_league_${demoNamespace}`;
  const persistDemoLeague = async () => {
    const readyKey = `demo-league-ready:${userId}:${planId}`;
    if (!isBetaTester && sessionStorage.getItem(readyKey) === demoNamespace) {
      sessionStorage.removeItem(readyKey);
      return;
    }
    if (!idToken) throw new Error('Demo session expired. Please start the demo again.');
    const response = await fetch('/api/demo/seed', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ planId }),
    });
    if (!response.ok) throw new Error((await response.json()).error || 'Unable to initialize the demo league.');
  };

  const direct = !isBetaTester && process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== 'true'
    ? (await import('@/lib/parent-demo-store')).createParentDemoStore(db.app)
    : null;
  const createBatch = direct?.createBatch || (() => writeBatch(db));
  const listDocuments = direct?.list || (async (path: string, owner?: string) => {
    const ref = collection(db, path);
    const snapshot = await getDocs(owner === undefined ? ref : query(ref, where('creatorId', '==', owner)));
    return snapshot.docs.map(row => row.id);
  });
  const removeDocument = direct?.remove || ((path: string) => deleteDoc(doc(db, path)));

  // --- PRE-FLIGHT CLEANUP ROUTINE ---
  // If the user is running the seeder multiple times, ghost events and overlapping teams pile up.
  // We wipe their existing team memberships and attached events for a clean slate.
  // NOTE: Each team is wrapped in its own try/catch. If a team was seeded by a prior session
  // (different UID or institution record), Firestore may deny the read — we skip it gracefully
  // rather than aborting the entire seeder with a permission error.
  try {
    const membershipIds = await listDocuments(`users/${userId}/teamMemberships`);
    for (const existingTeamId of membershipIds) {
      try {
        const path = `teams/${existingTeamId}/events`;
        for (const eventId of await listDocuments(path)) await removeDocument(`${path}/${eventId}`);
      } catch (teamErr) {
        // Permission denied on a team we don't own (e.g. institution from prior session) — skip
        console.warn(`[Demo] Cleanup skipped for team ${existingTeamId} (insufficient permissions — safe to ignore):`, teamErr);
      }
      // Always sever the membership record regardless of events cleanup success
      await removeDocument(`users/${userId}/teamMemberships/${existingTeamId}`);
    }

    // Cleanup prior leagues created by the user. The seed API has already
    // created the current protected league shell, so preserve it for the
    // client blueprint to enrich. Deleting it here would make the next write
    // a client-side league create, which production rules correctly reject.
    for (const leagueId of await listDocuments('leagues', userId)) {
      if (leagueId !== activeDemoLeagueId) await removeDocument(`leagues/${leagueId}`);
    }
  } catch (err) {
    console.warn("Cleanup routine skipped or failed (safe to ignore if first run): ", err);
  }

  await persistDemoLeague();
  const result = await populateDemoWorkspace(userId, planId, demoNamespace, resourcesCommitted, !!direct,
    (collection, ...segments) => doc(db, collection, ...segments), () => new BatchHelper(createBatch));
  if (result.family && !isBetaTester) publishParentDemoFamily(result.family);
  return result.primaryTeamId;
}
