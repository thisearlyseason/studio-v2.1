import Link from 'next/link';
import { FamilyConnections } from '@/components/family-connections';

export default async function FamilyConnectionsPage({ searchParams }: { searchParams: Promise<{ joined?: string }> }) {
  return <main className="mx-auto max-w-xl space-y-4 p-4">
    <FamilyConnections joined={(await searchParams).joined} />
    <Link className="font-semibold text-primary underline" href="/dashboard">Go to dashboard</Link>
  </main>;
}
