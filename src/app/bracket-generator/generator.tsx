'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import { BracketBoard } from './bracket-board';
import BrandLogo from '@/components/BrandLogo';
import { formats, eliminationRounds, robinRound, type Format } from '@/lib/printable-bracket';

const control = 'rounded-lg border border-zinc-300 bg-white px-3 py-2';
const button = 'rounded-lg bg-zinc-950 px-5 py-3 font-bold text-white';
export default function Generator({ showTournamentSetup = true }: { showTournamentSetup?: boolean }) {
  const [ready, setReady] = useState(false);
  const [input, setInput] = useState('');
  const [format, setFormat] = useState<Format>('single');
  const [draw, setDraw] = useState<{names: string[]; format: Format}>();
  const [error, setError] = useState('');
  const [orientation, setOrientation] = useState('portrait');
  const [printing, setPrinting] = useState(false);
  const [round, setRound] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    setReady(true);
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); };
  }, []);
  async function printBracket() {
    if (!draw) return;
    const native = (window as Window & {webkit?: {messageHandlers?: {squadNativeDocuments?: unknown}}}).webkit?.messageHandlers?.squadNativeDocuments;
    if (!native) { window.print(); return; }
    try {
      const { printNativeBracket } = await import('./native-print');
      await printNativeBracket(draw.names, draw.format, orientation === 'landscape');
    } catch {
      window.alert('Your bracket could not be prepared for printing. Please try again.');
    }
  }
  const rounds = useMemo(() => draw && draw.format !== 'robin' ? eliminationRounds(draw.names, draw.format === 'double') : [], [draw]);
  const count = draw ? draw.names.length - 1 + draw.names.length % 2 : 0;
  const visible = draw?.format === 'robin' ? (printing ? Array.from({length: count}, (_, i) => robinRound(draw.names, i)) : [robinRound(draw.names, round)]) : rounds;
  return <>
    <style>{'@page { size: ' + orientation + '; margin: 12mm; } @media print { body, main { background: white !important; } .bracket-game { break-inside: avoid; } .bracket-round h3 { break-after: avoid; } }'}</style>
    <form className="grid gap-5 rounded-2xl border bg-white p-6 print:hidden" onSubmit={e => {
      e.preventDefault();
      const names = input.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      if (names.length < 2) { setError('Add at least two teams, one per line.'); return; }
      if (new Set(names.map(s => s.toLowerCase())).size !== names.length) { setError('Give each team a distinct name so you can tell the matchups apart.'); return; }
      setError(''); setDraw({names, format}); setRound(0);
      requestAnimationFrame(() => {
        result.current?.focus({preventScroll:true});
        result.current?.scrollIntoView({block:'start'});
      });
    }}>
      <label className="grid gap-2 font-bold">Team names <span className="text-sm font-normal">One per line, highest seed first. Byes are handled automatically.</span>
        <textarea className={control} rows={5} placeholder={'Falcons\nWildcats\nBears'} value={input} onChange={e => setInput(e.target.value)} />
      </label>
      <div className="flex flex-wrap items-end gap-4"><label className="grid gap-2 font-bold">Tournament format
        <select className={control} value={format} onChange={e => setFormat(e.target.value as Format)}>{Object.entries(formats).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select>
      </label><button disabled={!ready} className={button}>{ready ? 'Generate bracket' : 'Loading generator…'}</button></div>
      {error && <p role="alert">{error}</p>}
    </form>
    {draw && <section className="min-w-0 mt-8 rounded-2xl border bg-white p-4 sm:p-6 print:m-0 print:border-0 print:p-0">
      <BrandLogo variant="light-background" className="h-12 w-32" />
      <h2 ref={result} tabIndex={-1} className="mt-4 scroll-mt-4 text-3xl font-black">{formats[draw.format]} · {draw.names.length} teams</h2>
      {draw.format === 'robin' && <div className="flex items-center gap-4 print:hidden"><button className={control} disabled={!round} onClick={() => setRound(round - 1)}>Previous</button><span>{round + 1} of {count} rounds</span><button className={control} disabled={round + 1 === count} onClick={() => setRound(round + 1)}>Next</button></div>}
      {draw.format !== 'robin' && <>
        <p className="mt-2 text-sm text-zinc-600 print:hidden">Follow the game numbers to see who advances. Swipe across for later rounds.</p>
        <div className={rounds.length > 3 || draw.names.length > 8 || draw.names.some(n => n.length > 16) ? 'print:hidden' : ''}><BracketBoard rounds={rounds} /></div>
      </>}
      <div className={draw.format === 'robin' ? '' : rounds.length > 3 || draw.names.length > 8 || draw.names.some(n => n.length > 16) ? 'hidden print:block' : 'hidden'}>
      {visible.map(r => <section key={r.title} className="bracket-round mt-5"><h3 className="border-b-2 border-black pb-1 text-lg font-bold">{r.title}</h3>
        <div className="grid gap-3 py-3 sm:grid-cols-2 print:block">{r.games.map(g => <div key={g.number} className="bracket-game rounded border p-3 print:mb-2">
          <strong className="text-xs">G{g.number}</strong>{g.sides.map((name, i) => <div className="flex justify-between gap-4 border-b py-1" key={i}><span className="min-w-0 break-words">{name}</span><span aria-label="Score">____</span></div>)}
        </div>)}</div></section>)}
      </div>
      <div className="mt-6 grid gap-3 border-t pt-5 sm:flex sm:flex-wrap sm:items-center print:hidden"><label>Print layout <select className={control} value={orientation} onChange={e => setOrientation(e.target.value)}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label><button className={button} onClick={printBracket}>Print bracket</button>
        {showTournamentSetup && <button className={control} onClick={() => dialog.current?.showModal()}>Run this tournament in The Squad</button>}</div>
    </section>}
    {showTournamentSetup && <dialog ref={dialog} aria-labelledby="handoff" className="m-auto max-w-sm rounded-xl p-6 text-zinc-950 backdrop:bg-black/60">
      <h2 id="handoff" className="text-xl font-black">One small lineup change…</h2><p className="my-4">Don’t hate us, but your team names need a second warm-up. You’ll enter them again in The Squad. Your printable bracket stays here.</p>
      <div className="flex gap-2"><button className={control} onClick={() => dialog.current?.close()}>Stay here</button><Link className={button} href="/manage-tournaments" target="_blank" rel="noopener" onClick={() => dialog.current?.close()}>Open tournament setup ↗</Link></div>
    </dialog>}
  </>;
}
