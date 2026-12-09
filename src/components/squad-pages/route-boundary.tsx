'use client';
import { usePathname } from 'next/navigation';
import { TeamProvider } from '@/components/providers/team-provider';
import { AppServiceWorkerRegistration } from '@/components/pwa/AppServiceWorkerRegistration';
import dynamic from 'next/dynamic';
import { PageEntityProvider } from './entity-context';
import { Toaster } from '@/components/ui/toaster';
const BugReporter = dynamic(() => import('@/components/BugReporter'));
export function SquadPageBoundary({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (process.env.NEXT_PUBLIC_SQUAD_PAGES_ENABLED === 'true' && (pathname.startsWith('/p/') || pathname === '/squad-pages')) return <>{children}<Toaster /></>;
  return <><AppServiceWorkerRegistration /><TeamProvider><PageEntityProvider>{children}{pathname === '/' && <BugReporter />}<Toaster /></PageEntityProvider></TeamProvider></>;
}
