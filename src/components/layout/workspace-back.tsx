'use client';

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useTeam } from '@/components/providers/team-provider';
import { NavigationLink } from './navigation-feedback';

type ReturnPage = { userId: string; href: string };

// Attach the source to the destination entry so reload, Back and Forward
// retain that entry's own return path, including filters and anchors.
export function useWorkspaceHistory(userId?: string) {
  useEffect(() => {
    if (!userId) return;
    const { pushState, replaceState } = window.history;
    window.history.pushState = function (state, title, url) {
      const { pathname, search, hash } = window.location;
      const source: ReturnPage = { userId, href: pathname + search + hash };
      pushState.call(this, { ...state, squadReturnPage: source }, title, url);
    };
    window.history.replaceState = function (state, title, url) {
      const source = this.state?.squadReturnPage;
      replaceState.call(this, source ? { ...state, squadReturnPage: source } : state, title, url);
    };
    return () => {
      window.history.pushState = pushState;
      window.history.replaceState = replaceState;
    };
  }, [userId]);
}

export function WorkspaceBack({ className, hideWithoutHistory = false }: {
  className?: string;
  hideWithoutHistory?: boolean;
}) {
  const { user } = useTeam();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [source, setSource] = useState<ReturnPage>();
  useEffect(() => {
    const readEntry = () => setSource(window.history.state?.squadReturnPage);
    readEntry();
    window.addEventListener('popstate', readEntry);
    window.addEventListener('hashchange', readEntry);
    return () => {
      window.removeEventListener('popstate', readEntry);
      window.removeEventListener('hashchange', readEntry);
    };
  }, [pathname, search]);
  const previous = source && user?.id === source.userId ? source.href : undefined;
  if (!previous && pathname === '/games' && new URLSearchParams(search).has('recordEventId')) return <NavigationLink className={className} href="/games" replace>Back to games</NavigationLink>;
  if (!previous && pathname === '/games') return <NavigationLink className={className} href="/dashboard?from=scorekeeper">Dashboard</NavigationLink>;
  if (!previous && hideWithoutHistory) return null;
  return <NavigationLink className={className} href={previous || '/dashboard'} onNavigate={event => {
    if (previous && window.history.state?.squadReturnPage?.href === previous) {
      event.preventDefault();
      window.history.back();
    }
  }}>{previous ? 'Back' : 'Dashboard'}</NavigationLink>;
}
