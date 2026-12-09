import { notFound } from 'next/navigation';
import DemoLaunch from './demo-launch';

const demos: Record<string, string> = {
  league_demo: 'Free League Creator', school_demo: 'School', parent_demo: 'Parent',
  elite_teams: 'Elite Org', squad_pro: 'Squad Pro', player_demo: 'Player', starter_squad: 'Starter',
};

export const metadata = { title: 'Open demo', robots: { index: false, follow: false } };
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(demos).map(planId => ({ planId }));
}

export default async function DemoPage({ params }: { params: Promise<{ planId: string }> }) {
  const { planId } = await params;
  if (!Object.hasOwn(demos, planId)) notFound();
  return <DemoLaunch key={planId} planId={planId} name={demos[planId]} />;
}
