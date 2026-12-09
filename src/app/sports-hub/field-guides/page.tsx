import Link from 'next/link';
import { FIELD_GUIDES } from '@/lib/sports-hub-field-guides';

export const metadata = {
  title: 'Youth sports field guides for coaches and team managers',
  description: 'Browse 30 practical guides to running practices, coordinating families and staffing tournaments, each with a worked example.',
  alternates: { canonical: '/sports-hub/field-guides' },
};

export default function FieldGuidesPage() {
  const guides = Object.values(FIELD_GUIDES);
  return <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
    <Link href="/sports-hub" className="underline">Sports Hub</Link>
    <h1 className="text-4xl font-bold">Youth sports field guides</h1>
    <p>Choose the job you’re working on. Each guide includes a worked example you can adapt for your team.</p>
    {['Coaching', 'Team Management', 'Tournament Management'].map(category => (
      <section key={category}>
        <h2 className="mb-4 text-2xl font-bold">{category}</h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {guides.filter(guide => guide.categories.includes(category)).map(guide => (
            <li key={guide.slug} className="rounded-xl border p-4">
              <Link className="font-semibold underline" href={`/sports-hub/articles/${guide.slug}`}>{guide.title}</Link>
              <p className="mt-2 text-sm text-muted-foreground">{guide.excerpt}</p>
            </li>
          ))}
        </ul>
      </section>
    ))}
  </main>;
}
