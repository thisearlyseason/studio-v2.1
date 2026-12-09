'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const visited = new Set<string>();
let navigation: { path: string; start: number } | null = null;

let squadSwitch: { id: string; start: number } | null = null;

export function startSquadTiming(id: string | undefined) {
  squadSwitch = id ? { id, start: performance.now() } : null;
}

function startActionTiming(path: string) {
  navigation = { path, start: performance.now() };
}

export function useActionNavigationTiming() {
  useEffect(() => {
    const follow = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin || link.pathname === location.pathname) return;
      startActionTiming(link.pathname);
    };
    document.addEventListener('click', follow, true);
    return () => document.removeEventListener('click', follow, true);
  }, []);
}

// User Timing entries stay in the browser. Names contain only action, role and visit type.
export function useActionReady(action: string, role: string | undefined, scope: string | undefined, ready: boolean) {
  const path = usePathname();
  const visit = useRef<{ key: string; start: number; measured: boolean } | null>(null);
  useEffect(() => {
    if (!scope || !role) return;
    const key = JSON.stringify([action, path, scope, role]);
    if (visit.current?.key !== key) {
      const documentPath = performance.getEntriesByType('navigation')[0]?.name;
      const initial = documentPath && new URL(documentPath).pathname === path && !visited.has(action + role);
      const switching = (action === 'squad' || action === 'hub') && squadSwitch?.id === scope;
      const start = switching && squadSwitch ? squadSwitch.start : navigation?.path === path ? navigation.start : initial ? 0 : performance.now();
      visit.current = { key, start, measured: false };
    }
    if (!ready || visit.current.measured) return;
    const frame = requestAnimationFrame(() => {
      const current = visit.current;
      if (!current || current.key !== key || current.measured) return;
      current.measured = true;
      const name = 'squad.ready.' + action + '.' + role + '.' + (visited.has(action + role) ? 'repeat' : 'first');
      performance.clearMeasures(name);
      performance.measure(name, { start: current.start, end: performance.now() });
      visited.add(action + role);
      if (squadSwitch?.start === current.start) squadSwitch = null;
      if (navigation?.start === current.start) navigation = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [action, path, role, scope, ready]);
}
