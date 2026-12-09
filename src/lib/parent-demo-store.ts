import { collection, deleteDoc, doc, getDocs, getFirestore, query, where, writeBatch } from 'firebase/firestore/lite';
import type { FirebaseApp } from 'firebase/app';
import type { DocumentData, DocumentReference, SetOptions } from 'firebase/firestore';

// Seeding is a finite sequence of authorized reads and writes. Direct requests
// acknowledge each step without waiting for a WebKit streaming connection.
export function createParentDemoStore(app: FirebaseApp) {
  const db = getFirestore(app);
  return {
    async list(path: string, owner?: string) {
      const ref = collection(db, path);
      const snapshot = await getDocs(owner === undefined ? ref : query(ref, where('creatorId', '==', owner)));
      return snapshot.docs.map(row => row.id);
    },
    remove: (path: string) => deleteDoc(doc(db, path)),
    createBatch() {
      const writes: { path: string; data: DocumentData; options?: SetOptions }[] = [];
      return {
        set(ref: DocumentReference, data: DocumentData, options?: SetOptions) {
          writes.push({ path: ref.path, data, options });
        },
        async commit() {
          // A rejected WriteBatch cannot be reused. Rebuild the deterministic
          // writes on each retry while retaining the existing rule-check limits.
          const batch = writeBatch(db);
          for (const { path, data, options } of writes) {
            if (options) batch.set(doc(db, path), data, options);
            else batch.set(doc(db, path), data);
          }
          await batch.commit();
        },
      };
    },
  };
}
