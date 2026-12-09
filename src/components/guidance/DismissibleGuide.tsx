'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { useFirestore, useUser } from '@/firebase';
import { toast } from '@/hooks/use-toast';

export function DismissibleGuide({ id, legacyKey, children, fallback }: {
  id: string; legacyKey?: string; children: ReactNode; fallback?: ReactNode;
}) {
  const { user } = useUser();
  const db = useFirestore();
  const uid = user?.uid;
  const key = uid ? `guide:${uid}:${id}` : '';
  const [visibleKey, setVisibleKey] = useState('');
  const [hiddenKey, setHiddenKey] = useState('');

  useEffect(() => {
    if (!uid || !db) return;
    const ref = doc(db, 'users', uid, 'guideDismissals', id);
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(key) === '1' || (!!legacyKey && localStorage.getItem(legacyKey) === '1');
    } catch {}
    if (dismissed) {
      setHiddenKey(key);
      // Also migrate dismissals made by older versions that saved only on this device.
      void setDoc(ref, { dismissed: true }, { merge: true }).catch(() => {});
      return;
    }
    return onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
      if (snapshot.exists()) {
        setHiddenKey(key);
        if (!snapshot.metadata.hasPendingWrites) {
          try { localStorage.setItem(key, '1'); } catch {}
        }
      } else if (!snapshot.metadata.fromCache) {
        setHiddenKey('');
        setVisibleKey(key);
      }
    }, () => { /* Leave the guide hidden until its saved preference is available. */ });
  }, [uid, db, id, key, legacyKey]);

  async function dismiss() {
    if (!db || !uid) return;
    setHiddenKey(key);
    try {
      await setDoc(doc(db, 'users', uid, 'guideDismissals', id), { dismissed: true }, { merge: true });
      try { localStorage.setItem(key, '1'); } catch {}
    } catch {
      setHiddenKey('');
      toast({ title: 'Could not save dismissal', description: 'Please try again.', variant: 'destructive' });
    }
  }

  if (key && hiddenKey === key) return <>{fallback}</>;
  if (!key || visibleKey !== key) return null;
  return <div className="relative col-span-full">
    {children}
    <button type="button" onClick={dismiss} aria-label="Dismiss this guide"
      className="absolute right-3 top-3 rounded-lg bg-background px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-2">Dismiss</button>
  </div>;
}
