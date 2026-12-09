import React from 'react';
import { isStoreDistribution, isExternalPurchaseUrl } from '@/lib/app-distribution';

export function renderMarkdown(content: string): React.ReactNode[] {
  const lines = content.trim().split('\n');
  const out: React.ReactNode[] = [];
  let listItems: string[] = [];
  let isOrdered = false;
  let tableHead: string[] = [];
  let tableBody: string[][] = [];
  let expectingBody = false;

  /** Inline formatting: bold, italic, code, and [text](url) links */
  const fmt = (t: string) =>
    t
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label: string, href: string) =>
        isStoreDistribution && isExternalPurchaseUrl(href)
          ? label
          : `<a href="${href}" class="text-primary font-bold underline underline-offset-2 hover:opacity-80" target="_blank" rel="noopener noreferrer">${label}</a>`)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code class="bg-muted px-1 py-0.5 rounded text-xs font-mono">$1</code>');

  const pushList = (k: string) => {
    if (!listItems.length) return;
    out.push(
      isOrdered
        ? <ol key={k} className="list-decimal list-inside space-y-1.5 my-3 ml-4 text-foreground/80">
            {listItems.map((x, i) => <li key={i} className="text-sm md:text-base leading-relaxed" dangerouslySetInnerHTML={{ __html: x }} />)}
          </ol>
        : <ul key={k} className="list-disc list-inside space-y-1.5 my-3 ml-4 text-foreground/80">
            {listItems.map((x, i) => <li key={i} className="text-sm md:text-base leading-relaxed" dangerouslySetInnerHTML={{ __html: x }} />)}
          </ul>
    );
    listItems = [];
    isOrdered = false;
  };

  const pushTable = (k: string) => {
    if (!tableHead.length && !tableBody.length) return;
    out.push(
      <div key={k} className="overflow-x-auto my-6 rounded-xl border border-border">
        <table className="w-full text-left">
          {tableHead.length > 0 && (
            <thead>
              <tr className="border-b-2 border-border bg-muted/30">
                {tableHead.map((c, i) => (
                  <th key={i} className="px-4 py-2.5 text-left text-xs font-black uppercase tracking-widest text-muted-foreground">{c}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {tableBody.map((row, ri) => (
              <tr key={ri} className="border-b border-border hover:bg-muted/20 transition-colors">
                {row.map((c, ci) => (
                  <td key={ci} className="px-4 py-3 text-sm text-foreground/80" dangerouslySetInnerHTML={{ __html: fmt(c) }} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    tableHead = [];
    tableBody = [];
    expectingBody = false;
  };

  lines.forEach((line, idx) => {
    const k = `r${idx}`;

    if (line.startsWith('|')) {
      pushList(`l${idx}`);
      const isSep = line.replace(/[|\s:-]/g, '').length === 0;
      if (isSep) { expectingBody = true; return; }
      const cells = line.split('|').filter(Boolean).map(c => c.trim());
      const next = lines[idx + 1] ?? '';
      const nextIsSep = next.startsWith('|') && next.replace(/[|\s:-]/g, '').length === 0;
      if (nextIsSep) {
        tableHead = cells;
      } else {
        tableBody.push(cells);
        expectingBody = true;
      }
      return;
    }

    if (expectingBody || tableHead.length || tableBody.length) {
      pushTable(`t${idx}`);
    }

    if (line.startsWith('## ')) {
      pushList(`l${idx}`);
      out.push(<h2 key={k} className="text-xl md:text-2xl font-black tracking-tight mt-10 mb-4 pb-2 border-b">{line.slice(3)}</h2>);
    } else if (line.startsWith('### ')) {
      pushList(`l${idx}`);
      out.push(<h3 key={k} className="text-lg md:text-xl font-black tracking-tight mt-8 mb-3">{line.slice(4)}</h3>);
    } else if (line.startsWith('#### ')) {
      pushList(`l${idx}`);
      out.push(<h4 key={k} className="text-base font-black tracking-tight mt-6 mb-2">{line.slice(5)}</h4>);
    } else if (line.startsWith('> ')) {
      pushList(`l${idx}`);
      out.push(
        <blockquote key={k} className="border-l-4 border-primary pl-4 py-1 my-4 bg-primary/5 rounded-r-xl italic text-muted-foreground text-sm leading-relaxed"
          dangerouslySetInnerHTML={{ __html: fmt(line.slice(2)) }} />
      );
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      listItems.push(fmt(line.slice(2)));
      isOrdered = false;
    } else if (/^\d+\.\s/.test(line)) {
      listItems.push(fmt(line.replace(/^\d+\.\s/, '')));
      isOrdered = true;
    } else if (line.startsWith('---')) {
      pushList(`l${idx}`);
      out.push(<hr key={k} className="my-8 border-border" />);
    } else if (line.startsWith('```')) {
      pushList(`l${idx}`);
      // skip fence markers
    } else if (line.trim() === '') {
      pushList(`l${idx}`);
      out.push(<div key={k} className="h-2" />);
    } else {
      pushList(`l${idx}`);
      out.push(
        <p key={k} className="text-sm md:text-base leading-relaxed text-foreground/80 my-2"
          dangerouslySetInnerHTML={{ __html: fmt(line) }} />
      );
    }
  });

  pushList('final');
  pushTable('final');

  return out;
}
