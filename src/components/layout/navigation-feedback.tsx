'use client';

import React, { createContext, forwardRef, useContext, useEffect, useRef, useState, useTransition } from 'react';
import NextLink from 'next/link';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';

type Router = ReturnType<typeof useRouter>;
type Navigate = (href: string, options?: Parameters<Router['push']>[1], replace?: boolean) => void;
const NavigationContext = createContext<{ navigate: Navigate; pending: boolean; canNavigate: () => boolean } | null>(null);

export function NavigationFeedback({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);
  const destinationInFlight = useRef<string | null>(null);
  const observedPending = useRef(false);
  const originalURL = useRef('');
  const initiatingElement = useRef<HTMLElement | null>(null);
  const status = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (pending) {
      observedPending.current = true;
      const timer = window.setTimeout(() => setSlow(true), 8000);
      return () => window.clearTimeout(timer);
    }
    if (observedPending.current) {
      observedPending.current = false;
      destinationInFlight.current = null;
      setSlow(false);
      if (window.location.href === originalURL.current && initiatingElement.current?.isConnected) {
        initiatingElement.current.focus();
      }
    }
  }, [pending]);

  const navigate: Navigate = (href, options, replace = false) => {
    const destination = new URL(href, window.location.href);
    if (destinationInFlight.current === destination.href) return;
    // Native same-page anchors and no-op destinations need no pending state.
    if (destination.origin !== window.location.origin ||
        (destination.pathname === window.location.pathname && destination.search === window.location.search)) {
      if (destinationInFlight.current && destination.hash) return;
      if (replace) router.replace(href, options); else router.push(href, options);
      return;
    }
    destinationInFlight.current = destination.href;
    originalURL.current = window.location.href;
    initiatingElement.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setFailed(false);
    startTransition(() => {
      try {
        if (replace) router.replace(href, options); else router.push(href, options);
      } catch {
        destinationInFlight.current = null;
        setFailed(true);
      }
    });
  };

  return (
    <NavigationContext.Provider value={{ navigate, pending, canNavigate: () => !destinationInFlight.current }}>
      <div style={{ display: 'contents' }} aria-busy={pending || undefined}>
        {children}
      </div>
      {(pending || failed) && createPortal(
        <div ref={status} role="status" aria-live="polite" tabIndex={-1}
          className="pointer-events-none fixed bottom-24 left-1/2 z-[200] w-max max-w-[90vw] -translate-x-1/2 rounded-xl border bg-background px-5 py-3 text-sm font-semibold text-foreground shadow-lg outline-none">
          {pending ? (slow ? 'Still opening… Please wait.' : 'Opening section…') : 'Unable to open this section. Please try again.'}
        </div>, document.body
      )}
    </NavigationContext.Provider>
  );
}

export function useNavigationPending(): boolean {
  return useContext(NavigationContext)?.pending ?? false;
}

export function useNavigationAllowed(): () => boolean {
  return useContext(NavigationContext)?.canNavigate ?? (() => true);
}

export function useNavigationRouter(): Router {
  const router = useRouter();
  const navigate = useContext(NavigationContext)?.navigate;
  return navigate ? { ...router, push: (href, options) => navigate(href, options), replace: (href, options) => navigate(href, options, true) } : router;
}

// Keep Next Link's prefetch and native click semantics. onNavigate runs only
// after capture-phase draft guards and modified/external click handling.
export const NavigationLink = forwardRef<HTMLAnchorElement, React.ComponentProps<typeof NextLink>>(
  function NavigationLink({ onNavigate, href, replace, scroll, ...props }, ref) {
    const navigate = useContext(NavigationContext)?.navigate;
    return <NextLink {...props} ref={ref} href={href} replace={replace} scroll={scroll} onNavigate={event => {
      let canceled = false;
      onNavigate?.({ preventDefault() { canceled = true; event.preventDefault(); } });
      if (canceled || !navigate || typeof href !== 'string') return;
      const destination = new URL(href, window.location.href);
      if (destination.pathname === window.location.pathname && destination.search === window.location.search) return;
      event.preventDefault();
      navigate(href, { scroll }, replace);
    }} />;
  },
);
