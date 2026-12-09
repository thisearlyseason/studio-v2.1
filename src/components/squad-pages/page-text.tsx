'use client';
import { useLayoutEffect, useRef } from 'react';
import { escapeHtml } from '@/lib/html-escape';

function inline(value: string) {
  return escapeHtml(value).replace(/\*\*\*([^*\n]+)\*\*\*/g,'<strong><em>$1</em></strong>')
    .replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>');
}
function markup(text: string) {
  const lines = text.split('\n');
  const result: string[] = [];
  let list = false;
  for (const line of lines) {
    const bullet = line.startsWith('- ');
    if (bullet !== list) result.push(bullet ? '<ul>' : '</ul>');
    list = bullet;
    result.push(bullet ? '<li>'+inline(line.slice(2))+'</li>' : '<div>'+(inline(line)||'<br>')+'</div>');
  }
  if (list) result.push('</ul>');
  return result.join('');
}
export function PageText({text,inlineOnly=false}:{text:string;inlineOnly?:boolean}) {
  if (inlineOnly && !text.includes('*')) return <>{text}</>;
  if (inlineOnly) return <span dangerouslySetInnerHTML={{__html:inline(text)}}/>;
  return <div className="break-words [&_ul]:list-disc [&_ul]:pl-6" dangerouslySetInnerHTML={{__html:markup(text)}}/>;
}

function serializeChildren(el: Node): string {
  let text='';
  for(const child of Array.from(el.childNodes)) {
    if(child instanceof HTMLElement && ['DIV','P','UL'].includes(child.tagName) && text && !text.endsWith('\n')) text+='\n';
    text+=serialize(child);
  }
  return text;
}
function serialize(el: Node): string {
  if (el.nodeType === Node.TEXT_NODE) return el.textContent || '';
  if (!(el instanceof HTMLElement)) return '';
  if (el.tagName==='BR') return '\n';
  const children=serializeChildren(el);
  switch (el.tagName) {
    case 'STRONG': case 'B': return '**'+children+'**';
    case 'EM': case 'I': return '*'+children+'*';
    case 'LI': return '- '+children.replace(/\n$/,'')+'\n';
    case 'DIV': case 'P': return children.replace(/\n$/,'')+'\n';
    default: return children;
  }
}
export function PageTextEditor({label,value,onChange,inlineOnly=false}:{label:string;value:string;onChange:(v:string)=>void;inlineOnly?:boolean}) {
  const editor=useRef<HTMLDivElement>(null);
  const last=useRef<string | null>(null);
  useLayoutEffect(()=>{
    if(editor.current && last.current!==value) { editor.current.innerHTML=markup(value);last.current=value; }
  },[value]);
  function emit() {
    if(!editor.current) return;
    const next=serializeChildren(editor.current).replace(/\n$/,'');
    last.current=next;onChange(next);
  }
  const commands = [['Bold','bold'],['Italic','italic'],...(!inlineOnly ? [['Bullets','insertUnorderedList']] : [])];
  return <div className="my-3"><span className="text-sm font-semibold">{label}</span>
    <div className="mt-1 overflow-hidden rounded-lg border bg-background"><div role="toolbar" aria-label={label+' formatting'} className="flex gap-1 border-b p-1">
      {commands.map(([name,cmd])=><button key={cmd} type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{editor.current?.focus();document.execCommand(cmd);emit();}}>{name}</button>)}
    </div><div ref={editor} contentEditable suppressContentEditableWarning role="textbox" aria-label={label} aria-multiline="true" className="min-h-16 p-2 font-normal [&_ul]:list-disc [&_ul]:pl-6" onInput={emit}
      onPaste={e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));}} onDrop={e=>e.preventDefault()}/></div></div>;
}
