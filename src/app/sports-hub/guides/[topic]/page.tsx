import { SPORT_SCORESHEETS } from '@/lib/sport-scoresheets';
import { scoringExamples } from '@/lib/scoring-examples';
import Link from 'next/link';
import { renderMarkdown } from '@/components/sports-hub/resource-markdown';
import { notFound } from 'next/navigation';
import { WORKBOOKS, workbookEntries, type WorkbookTopic } from '@/lib/sports-hub-workbooks';
import { resourceGuidance, resourceSources } from '@/lib/sports-hub-resource-guidance';
import { sportsHubPageMetadata } from '@/lib/sports-hub-page-metadata';

type Props = { params: Promise<{ topic: string }> };
function getTopic(value: string): WorkbookTopic {
  if (!Object.hasOwn(WORKBOOKS, value)) notFound();
  return value as WorkbookTopic;
}
export function generateStaticParams() {
  return Object.keys(WORKBOOKS).map(topic => ({ topic }));
}
export async function generateMetadata({ params }: Props) {
  const topic = getTopic((await params).topic);
  const [title, description] = WORKBOOKS[topic];
  return sportsHubPageMetadata('/sports-hub/guides/' + topic, title, description);
}
export default async function Guide({ params }: Props) {
  const topic = getTopic((await params).topic);
  const entries = workbookEntries(topic);
  const [title, description] = WORKBOOKS[topic];
  const guidance = topic === 'team-operations' ? undefined : resourceGuidance(topic);
  const sources = Array.from(new Map(entries.flatMap(entry => resourceSources(entry.type)).map(source => [source.url, source])).values());
  return <main className="mx-auto max-w-3xl space-y-7 px-6 py-12">
    <nav aria-label="Breadcrumb"><Link href="/sports-hub" className="underline">Sports Hub</Link> / <Link href="/sports-hub/resources" className="underline">Resources</Link></nav>
    <header><h1 className="text-4xl font-bold">{title}</h1><p className="mt-4">{guidance?.definition} {description}</p></header>
    <nav aria-label="Find a worksheet"><ul className="grid gap-2 sm:grid-cols-2">{entries.map(entry=><li key={entry.id}><a className="underline" href={'#'+entry.id}>{entry.title}</a></li>)}</ul></nav>
    {entries.map(entry=>{
      const body = entry.content.body.trim();
      const headingEnd = body.indexOf('\n');
      const heading = body.startsWith('## ') ? body.slice(3, headingEnd).trim() : entry.title;
      const instructions = body.startsWith('## ') ? body.slice(headingEnd).trim() : body;
      return <section key={entry.id} id={entry.id} className="scroll-mt-24 space-y-3 border-t pt-5">
        <p className="text-sm text-muted-foreground">{entry.title}</p>
        <h2 className="text-2xl font-semibold">{heading}</h2>
        {renderMarkdown(instructions)}
        {entry.type === 'score-sheet' && entry.downloadUrl && <p className="flex flex-wrap gap-4"><a href={entry.downloadUrl} className="underline" download>Download landscape PDF</a>{entry.portraitDownloadUrl && <a href={entry.portraitDownloadUrl} className="underline" download>Download portrait PDF</a>}</p>}
        <Link href={'/sports-hub/resources/'+entry.id} className="underline">{entry.isVideo ? 'Open video guide' : 'Open worksheet'} · {entry.title}</Link>
      </section>;
    })}
    {topic === 'score-sheet' && <section aria-labelledby="printable-records" className="space-y-6">
      <h2 id="printable-records" className="text-2xl font-bold">Which printable record fits my sport?</h2>
      <p>Choose the sport and check the competition format with the official before play. Each link opens the blank tables for printing or saving as a PDF.</p>
      {SPORT_SCORESHEETS.map(sheet => <section key={sheet.slug} id={sheet.slug} className="scroll-mt-24 space-y-2 border-t pt-4">
        <h3 className="text-xl font-bold">{sheet.title}</h3>
        <p>{sheet.instructions}</p>
        <p>{scoringExamples[sheet.sportSlug === 'ice-hockey' ? 'hockey' : sheet.sportSlug]}</p>
        <ul className="ml-5 list-disc">{sheet.pages.map(page => <li key={page.title}><strong>{page.title}:</strong> {page.tables.map(table => table.title).join(', ')}.</li>)}</ul>
        <Link href={'/sports-hub/templates/'+sheet.slug} className="inline-block underline">Print the {sheet.title.toLowerCase()}</Link>
      </section>)}
    </section>}
    {!!sources.length && <section><h2 className="text-xl font-bold">Sources and further reading</h2>{sources.map(source=><p key={source.url} className="mt-3"><a href={source.url} className="underline">{source.title}</a> · {source.note}</p>)}</section>}
    <p className="text-sm text-muted-foreground">The Squad used AI assistance to draft and revise these worksheets. Individual review credits appear on the worksheet when confirmed.</p>
  </main>;
}
