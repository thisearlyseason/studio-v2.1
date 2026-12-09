import { escapeHtml } from "./html-escape";

// Strings are literal text. Positive and negative numbers open and close a format.
export const welcomeTags = ["", "strong", "em", "mark", "ul", "ol", "li", "div", "br"] as const;
export type WelcomeToken = string | number;

export function welcomeHtml(tokens: unknown): string | null {
  if (!Array.isArray(tokens) || !tokens.length || tokens.length > 6000) return null;
  const stack: number[] = [];
  let html = "", length = 0;
  for (const token of tokens) {
    if (typeof token === "string") {
      length += token.length;
      if (length > 3000) return null;
      html += escapeHtml(token).replace(/\n/g, "<br>");
    } else if (Number.isInteger(token) && token > 0 && token < welcomeTags.length) {
      html += token === 3 ? '<mark style="background-color:#fff09a;color:#171719">' : "<" + welcomeTags[token] + ">";
      if (token !== 8) stack.push(token);
    } else if (typeof token === "number" && token < 0 && stack.length && stack.pop() === -token) {
      html += "</" + welcomeTags[-token] + ">";
    } else return null;
  }
  return stack.length ? null : html;
}
