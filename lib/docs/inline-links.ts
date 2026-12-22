/**
 * lib/docs/inline-links.ts — the [label](href) links inside a changelog text (design 048), on their
 * own so the What's new panel can draw them without loading the changelog itself.
 */
export interface Segment { text: string; href?: string }
const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Only a path of this site ("/play", not "//elsewhere") or an https link becomes a link. */
export function safeHref(href: string): string | null {
  if (/^\/(?!\/)/.test(href)) return href;
  if (/^https:\/\/[^\s]+$/i.test(href)) return href;
  return null;
}

/** A changelog text split into plain parts and its [label](href) links. */
export function segments(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at) });
    const href = safeHref(m[2]);
    out.push(href ? { text: m[1], href } : { text: m[1] });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.length ? out : [{ text: '' }];
}
