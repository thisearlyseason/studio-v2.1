"use client";

import { useLayoutEffect, useRef } from "react";
import { welcomeHtml, type WelcomeToken } from "@/lib/welcome-format";

function tokensFrom(node: Node): WelcomeToken[] {
  if (node.nodeType === Node.TEXT_NODE) return [node.textContent || ""];
  if (!(node instanceof HTMLElement)) return [];
  if (node.tagName === "BR") return [8];
  const formats: number[] = [];
  const tag = node.tagName;
  if (tag === "DIV" || tag === "P") formats.push(7);
  if (tag === "UL") formats.push(4);
  if (tag === "OL") formats.push(5);
  if (tag === "LI") formats.push(6);
  if (tag === "B" || tag === "STRONG" || (node.style.fontWeight === "bold" || Number(node.style.fontWeight) >= 600)) formats.push(1);
  if (tag === "I" || tag === "EM" || node.style.fontStyle === "italic") formats.push(2);
  if (tag === "MARK" || node.style.backgroundColor) formats.push(3);
  return [...formats, ...Array.from(node.childNodes).flatMap(tokensFrom), ...formats.reverse().map(value => -value)];
}

export function WelcomeMessageEditor({ message, tokens, change }: {
  message: string; tokens: WelcomeToken[]; change: (text: string, tokens: WelcomeToken[]) => void;
}) {
  const editor = useRef<HTMLDivElement>(null);
  const initial = useRef({message, tokens});
  useLayoutEffect(() => {
    const node = editor.current!;
    const html = welcomeHtml(initial.current.tokens);
    if (html) node.innerHTML = html;
    else node.innerText = initial.current.message;
  }, []);
  function update() {
    const node = editor.current!;
    change(node.innerText, Array.from(node.childNodes).flatMap(tokensFrom));
  }
  return <div className="space-y-2">
    <span className="text-sm font-semibold">Welcome message</span>
    <div className="rounded-xl border bg-background">
      <div role="group" aria-label="Message formatting" className="flex flex-wrap gap-1 border-b p-2">
        {([["Bold","bold"],["Italic","italic"],["Highlight","hiliteColor"],["Bullets","insertUnorderedList"],["Numbering","insertOrderedList"]] as const).map(([label, command]) =>
          <button key={command} type="button" className="min-h-10 rounded-md border px-2 text-sm" onMouseDown={e => e.preventDefault()}
            onClick={() => { editor.current?.focus(); document.execCommand(command, false, command === "hiliteColor" ? "#fff09a" : undefined); update(); }}>{label}</button>)}
      </div>
      <div ref={editor} role="textbox" aria-label="Welcome message" aria-multiline="true" style={{fontWeight: 400, fontStyle: "normal"}} contentEditable suppressContentEditableWarning
        className="min-h-28 whitespace-pre-wrap break-words rounded-b-xl p-3 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-6 [&_ol]:pl-6"
        onInput={update} onDrop={e => e.preventDefault()} onPaste={e => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }}/>
    </div>
    {message.length > 1500 && <p role="alert" className="text-sm text-destructive">Shorten the welcome message to 1,500 characters before continuing.</p>}
  </div>;
}
