'use client';

import { useLayoutEffect, useRef } from 'react';
import { Bold, Italic, Underline, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { GoalLine, GoalRun } from '@/lib/practice-goal';

export function PracticeGoal({ lines }: { lines: GoalLine[] }) {
  return <>{lines.map((line, index) => {
    const content = line.runs.map((run, i) => <span key={i} style={{fontWeight: run.bold ? 'bold' : 'normal', fontStyle: run.italic ? 'italic' : undefined, textDecoration: run.underline ? 'underline' : undefined}}>{run.text}</span>);
    return line.bullet ? <ul className="list-disc pl-6" key={index}><li>{content}</li></ul> : <div key={index}>{line.runs.some(run => run.text) ? content : <br/>}</div>;
  })}</>;
}

function readEditor(root: HTMLElement) {
  const lines: GoalLine[] = [];
  let line: GoalLine | undefined;
  function visit(node: Node, style: Omit<GoalRun,'text'>, bullet: boolean) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent) {
        if (!line) lines.push(line = {bullet, runs: []});
        line.runs.push({...style, text: node.textContent.replace(/\u00a0/g, ' ')});
      }
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const block = ['DIV','P','LI'].includes(node.tagName);
    if (block) line = undefined;
    const list = bullet || node.tagName === 'LI';
    if (node.tagName === 'BR') {
      if (!line) lines.push({bullet: list, runs: []});
      line = undefined;
      return;
    }
    const next = {...style};
    if (['B','STRONG'].includes(node.tagName) || (node.style.fontWeight === 'bold' || Number(node.style.fontWeight) >= 600)) next.bold = true;
    if (['I','EM'].includes(node.tagName) || node.style.fontStyle === 'italic') next.italic = true;
    if (node.tagName === 'U' || node.style.textDecoration.includes('underline')) next.underline = true;
    node.childNodes.forEach(child => visit(child, next, list));
    if (block) line = undefined;
  }
  root.childNodes.forEach(node => visit(node, {}, false));
  return lines;
}

export function GoalEditor({ initial, expanded, onChange, id = 'practice-goal', label = 'Practice goal', compactHeight = 'h-28' }: { id?: string; label?: string; compactHeight?: string; initial: GoalLine[]; expanded: boolean; onChange: (lines: GoalLine[]) => void }) {
  const editor = useRef<HTMLDivElement>(null);
  const seed = useRef(initial);
  useLayoutEffect(() => {
    const root = editor.current;
    if (!root) return;
    root.replaceChildren();
    for (const line of seed.current) {
      const row = document.createElement(line.bullet ? 'li' : 'div');
      for (const run of line.runs) {
        let child: Node = document.createTextNode(run.text);
        for (const [enabled, tag] of [[run.bold,'b'],[run.italic,'i'],[run.underline,'u']] as const) {
          if (enabled) { const wrapper = document.createElement(tag); wrapper.append(child); child = wrapper; }
        }
        row.append(child);
      }
      if (!row.textContent) row.append(document.createElement('br'));
      if (line.bullet) {
        const list = root.lastElementChild?.tagName === 'UL' ? root.lastElementChild : root.appendChild(document.createElement('ul'));
        list.append(row);
      } else root.append(row);
    }
  }, []);
  const buttons = [[Bold,'Bold','bold'],[Italic,'Italic','italic'],[Underline,'Underline','underline'],[List,'Bullet list','insertUnorderedList']] as const;
  return <div className="overflow-hidden rounded-2xl border-2 focus-within:border-primary">
    <div role="group" aria-label={label + " formatting"} className="flex gap-1 border-b bg-muted p-1">
      {buttons.map(([Icon,label,command]) => <Button key={command} type="button" variant="ghost" size="icon" aria-label={label} title={label} className="size-11" onMouseDown={e => e.preventDefault()} onClick={() => {
        editor.current?.focus();
        document.execCommand(command);
        if (editor.current) onChange(readEditor(editor.current));
      }}><Icon/></Button>)}
    </div>
    <div id={id} role="textbox" aria-label={label} aria-multiline="true" contentEditable suppressContentEditableWarning ref={editor} style={{fontWeight: 400}}
      className={'overflow-y-auto whitespace-pre-wrap break-words bg-background p-4 text-base leading-relaxed outline-none [&_ul]:list-disc [&_ul]:pl-6 ' + (expanded ? 'min-h-[45dvh]' : compactHeight)}
      onPaste={e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }}
      onDrop={e => e.preventDefault()} onInput={e => onChange(readEditor(e.currentTarget))}/>
  </div>;
}
