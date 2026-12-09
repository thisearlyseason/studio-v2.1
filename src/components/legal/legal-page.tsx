import Link from 'next/link';
import BrandLogo from '@/components/BrandLogo';
import { SquadFooter } from '@/components/marketing/squad-footer';
import { ConsentControls } from './signature-consent';
import './legal.css';

type LegalDocument = { title: string; updated?: string; meta: string[]; headings: string[][]; html: string };

export function LegalPage({ document, consent }: { document: LegalDocument; consent?: boolean }) {
  const contents = <ul>{document.headings.map(([id, text]) => <li key={id}><a href={`#${id}`}>{text}</a></li>)}</ul>;
  return <>
    <header className="border-b px-6 py-4"><Link href="https://thesquad.pro/" aria-label="The Squad home"><BrandLogo variant="light-background" className="h-8 w-32" /></Link></header>
    <main className="legal-layout">
      <nav aria-label="Document contents" className="legal-nav">
        <strong className="hidden lg:block">Contents</strong>
        <label className="legal-toggle"><input type="checkbox" aria-controls="legal-contents" /> Contents</label>
        <div id="legal-contents">{contents}</div>
      </nav>
      <article className="legal-copy">
        <h1>{document.title}</h1>
        <p>Last updated: {document.updated ?? '28 November 2026'}</p>
        {document.meta.map(line => <p key={line}>{line}</p>)}
        <div dangerouslySetInnerHTML={{ __html: document.html }} />
        {consent && <ConsentControls />}
      </article>
    </main>
    <SquadFooter />
  </>;
}
