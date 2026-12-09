import BrandLogo from '@/components/BrandLogo';
import Link from 'next/link';
import Generator from './generator';

export const metadata = {
  title: 'Free Tournament Bracket Generator',
  description: 'Enter team names and print a seeded single elimination bracket, double elimination bracket, or round robin schedule. No account required.',
  alternates: { canonical: 'https://www.thesquad.pro/bracket-generator' },
};

export default function BracketGeneratorPage() {
  return <main className="min-h-screen bg-stone-50 text-zinc-950">
    <header className="border-b bg-white px-5 py-3 print:hidden"><div className="mx-auto flex max-w-5xl items-center justify-between gap-3"><Link href="/" aria-label="The Squad home"><BrandLogo variant="light-background" className="h-11 w-32" /></Link><Link href="/" className="rounded-lg border px-3 py-2 text-sm font-bold">← Back to homepage</Link></div></header>
    <div className="mx-auto max-w-5xl px-5 py-12 print:p-0">
      <h1 className="text-4xl font-black tracking-tight sm:text-6xl print:hidden">Free bracket generator</h1>
      <p className="mt-3 mb-8 text-lg print:hidden">Add your teams, choose a format, and print your tournament bracket.</p>
      <Generator />
    </div>
  </main>;
}
