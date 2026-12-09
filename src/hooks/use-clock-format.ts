'use client';

import { useSyncExternalStore } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import type { ClockFormat } from '@/lib/format-activity-time';

const listeners = new Set<() => void>();
let account: User | null = null;
let mode: ClockFormat = '12';
let revision = 0;
let stop: (() => void) | undefined;
let saving = false;

function publish(value: ClockFormat) {
  mode = value;
  listeners.forEach(listener => listener());
}
const cacheKey = (uid: string) => 'squad.clock-format.' + uid;
function cache(uid: string, value: ClockFormat) {
  try { localStorage.setItem(cacheKey(uid), value); } catch {}
}
async function refresh() {
  const user = account;
  if (!user || saving) return;
  const current = ++revision;
  try {
    const response = await fetch('/api/account/clock-format', {headers:{Authorization:'Bearer ' + await user.getIdToken()}, cache:'no-store'});
    if (!response.ok) return;
    const {format} = await response.json();
    if (current === revision && account?.uid === user.uid && (format === '24' || format === '12')) {
      cache(user.uid, format);
      publish(format);
    }
  } catch {}
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!stop && getApps().length) {
    stop = onAuthStateChanged(getAuth(), user => {
      revision++;
      account = user;
      let value: ClockFormat = '12';
      try { if (user && localStorage.getItem(cacheKey(user.uid)) === '24') value = '24'; } catch {}
      publish(value);
      void refresh();
    });
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', storageChanged);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      stop?.(); stop = undefined; account = null; mode = '12'; revision++;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', storageChanged);
    }
  };
}
function storageChanged(event: StorageEvent) {
  if (account && event.key === cacheKey(account.uid)) void refresh();
}
export function useClockFormat() {
  return useSyncExternalStore(subscribe, () => mode, (): ClockFormat => '12');
}
export async function setClockFormat(value: ClockFormat) {
  const user = account;
  if (!user || saving) throw new Error('Please try again.');
  saving = true;
  revision++;
  try {
    const response = await fetch('/api/account/clock-format', {method:'PUT',headers:{Authorization:'Bearer ' + await user.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({format:value})});
    if (!response.ok) throw new Error('Clock preference could not be saved.');
    cache(user.uid,value);
    if (account?.uid === user.uid) publish(value);
  } finally { saving = false; }
}
