/**
 * lib/assistant/markdown.ts: the little of Markdown that an answer needs, as data. The page draws it with React elements, so
 * nothing a model writes is ever HTML. No images: an address inside an answer must not be loaded by itself.
 */
import { webUrl } from './stream';

export type Inline =
  | { t: 'text' | 'strong' | 'em' | 'code'; v: string }
  | { t: 'link'; v: string; href: string }
  | { t: 'cite'; n: number };
export type Block =
  | { t: 'p' | 'h'; c: Inline[] }
  | { t: 'list'; ordered: boolean; start: number; items: Inline[][] }
  | { t: 'code'; v: string }
  /** Something the page can turn into a button (actions.ts). `open`: it is still being written. */
  | ActBlock;
type ActBlock = { [K in Act]: { t: K; v: string; open: boolean } }[Act];
export type Act = 'reply' | 'event' | 'email' | 'remember';
const ACTS: readonly string[] = ['reply', 'event', 'email', 'remember'];

const INLINE = /`([^`\n]+)`|\*\*([^*\n](?:[^\n]*?[^*\n])?)\*\*|(?<![\w*])\*([^*\s](?:[^*\n]*[^*\s])?)\*(?![\w*])|!?\[([^\]\n]*)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()\uE000]+[^\s<>().,;:!?'"\uE000])|\uE000(\d+)\uE001/g;

export function inline(s: string): Inline[] {
  const out: Inline[] = [];
  const text = (v: string) => { if (!v) return; const last = out[out.length - 1]; if (last?.t === 'text') last.v += v; else out.push({ t: 'text', v }); };
  let at = 0;
  for (const m of s.matchAll(INLINE)) {
    text(s.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[1] !== undefined) out.push({ t: 'code', v: m[1] });
    else if (m[2] !== undefined) out.push({ t: 'strong', v: m[2] });
    else if (m[3] !== undefined) out.push({ t: 'em', v: m[3] });
    else if (m[7] !== undefined) out.push({ t: 'cite', n: Number(m[7]) });
    else {
      const href = webUrl(m[5] ?? m[6]);
      if (href) out.push({ t: 'link', v: m[4] || m[6] || new URL(href).hostname, href }); else text(m[0]);
    }
  }
  text(s.slice(at));
  return out;
}

export function parse(src: string): Block[] {
  const out: Block[] = [];
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  let para: string[] = [];
  const flush = () => { const v = para.join('\n').trim(); para = []; if (v) out.push({ t: 'p', c: inline(v) }); };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^\s*(`{3,})\s*([\w-]*)\s*$/);
    if (fence) {
      flush();
      const body: string[] = [];
      let open = true;
      for (i += 1; i < lines.length; i++) { if (new RegExp(`^\\s*\`{${fence[1].length},}\\s*$`).test(lines[i])) { open = false; break; } body.push(lines[i]); }
      const v = body.join('\n').replace(/\s+$/, '');
      const kind = fence[2].toLowerCase();
      out.push(ACTS.includes(kind) ? ({ t: kind, v, open } as ActBlock) : { t: 'code', v });
      continue;
    }
    const head = line.match(/^#{1,6}\s+(.+?)\s*#*$/);
    if (head) { flush(); out.push({ t: 'h', c: inline(head[1]) }); continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); continue; }
    const li = line.match(/^\s*(?:([-*•])|(\d{1,3})[.)])\s+(.*)$/);
    if (li) {
      flush();
      const ordered = li[2] !== undefined;
      const last = out[out.length - 1];
      if (last?.t === 'list' && last.ordered === ordered) last.items.push(inline(li[3]));
      else out.push({ t: 'list', ordered, start: ordered ? Number(li[2]) : 1, items: [inline(li[3])] });
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    // A line that goes on under a list item belongs to it.
    const last = out[out.length - 1];
    if (!para.length && last?.t === 'list' && /^\s{2,}/.test(line) && lines[i - 1]?.trim()) { last.items[last.items.length - 1].push({ t: 'text', v: '\n' }, ...inline(line.trim())); continue; }
    para.push(line);
  }
  flush();
  return out;
}

/** The answer as plain words, for the clipboard. */
export const plain = (src: string): string => src.replace(/\uE000\d+\uE001/g, '').replace(/^\s*`{3,}remember\s*\n[\s\S]*?^\s*`{3,}\s*$/gm, '').replace(/^\s*`{3,}[\w-]*\s*$/gm, '').replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '').replace(/\n{3,}/g, '\n\n').trim();
