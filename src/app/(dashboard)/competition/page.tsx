"use client";

import { Component, ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';
import { useTeam } from '@/components/providers/team-provider';

const LeaguesHub = dynamic(
  () => import('../leagues/leagues-page-content').then(m => ({ default: m.LeaguesPageContent })),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    ),
  }
);

class CompetitionSectionErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('[League Hub] Section failed to render:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-4xl border-2 border-dashed p-12 text-center space-y-4">
          <h2 className="text-xl font-black uppercase">League data could not be loaded</h2>
          <p className="text-sm text-muted-foreground">Refresh this section to retry without losing your account session.</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="rounded-xl bg-primary px-6 py-3 text-xs font-black uppercase text-white"
          >
            Retry
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function CompetitionHubPage() {
  const { isSchoolMode } = useTeam();
  return (
    <div className="space-y-6 pb-24">
      <h1 className="text-4xl font-black tracking-tight">{isSchoolMode ? 'Program League Hub' : 'League Hub'}</h1>
      <CompetitionSectionErrorBoundary>
        <LeaguesHub embedded />
      </CompetitionSectionErrorBoundary>
    </div>
  );
}
