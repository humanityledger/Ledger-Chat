/**
 * lib/chat/article.ts — articles in a chat (29 Nov 2026).
 *
 * An article is one end-to-end encrypted message: `__ARTICLE__::` followed by JSON. It is written in the
 * article editor (components/chat/article/ArticleEditor.tsx), shown as a card in the chat and read
 * full screen (components/chat/article/ArticleReader.tsx). Nothing about it reaches the server in clear.
 *
 * Blocks: headings, paragraphs, quotes, callouts, lists (bullets, numbers, checklists), code, formulas
 * (LaTeX, drawn with KaTeX), tables, two or three columns, toggles and dividers. Text inside a block
 * uses a small inline syntax (see parseInline): **bold**, *italic*, ++underline++, ~~strike~~,
 * `code`, ==highlight==, ^superscript^, [link](https://…) and $inline formula$.
 *
 * Everything that arrives is checked again here (parseArticle): unknown block types are dropped,
 * every string is capped, and a link is kept only for https, http and mailto.
 */

export const ARTICLE_PREFIX = '__ARTICLE__::';
/** The encoded message may not exceed this (it is one encrypted message). */
export const ARTICLE_MAX_BYTES = 240_000;
export const ARTICLE_MAX_BLOCKS = 400;
const MAX_TEXT = 20_000;
const MAX_CELLS = 40;

export type CalloutTone = 'info' | 'tip' | 'warning' | 'success';
export type ListStyle = 'bullet' | 'number' | 'check';

export type ArticleBlock =
  | { id: string; type: 'heading'; level: 1 | 2 | 3; text: string }
  | { id: string; type: 'paragraph'; text: string; align?: 'left' | 'center' | 'right' | 'justify' }
  | { id: string; type: 'quote'; text: string; cite?: string }
  | { id: string; type: 'callout'; tone: CalloutTone; text: string }
  | { id: string; type: 'list'; style: ListStyle; items: { text: string; done?: boolean }[] }
  | { id: string; type: 'code'; lang: string; code: string }
  | { id: string; type: 'math'; tex: string }
  | { id: string; type: 'table'; header: boolean; rows: string[][] }
  | { id: string; type: 'columns'; cols: string[] }
  | { id: string; type: 'toggle'; summary: string; text: string }
  | { id: string; type: 'divider' };

export type BlockType = ArticleBlock['type'];

export interface Article {
  v: 1;
  title: string;
  subtitle?: string;
  blocks: ArticleBlock[];
}

let seq = 0;
export function blockId(): string {
  seq = (seq + 1) % 1_000_000;
  return `b${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** A new, empty block of a type, ready to edit. */
export function newBlock(type: BlockType): ArticleBlock {
  const id = blockId();
  switch (type) {
    case 'heading': return { id, type, level: 2, text: '' };
    case 'quote': return { id, type, text: '' };
    case 'callout': return { id, type, tone: 'info', text: '' };
    case 'list': return { id, type, style: 'bullet', items: [{ text: '' }] };
    case 'code': return { id, type, lang: 'text', code: '' };
    case 'math': return { id, type, tex: '' };
    case 'table': return { id, type, header: true, rows: [['', '', ''], ['', '', ''], ['', '', '']] };
    case 'columns': return { id, type, cols: ['', ''] };
    case 'toggle': return { id, type, summary: '', text: '' };
    case 'divider': return { id, type };
    default: return { id, type: 'paragraph', text: '' };
  }
}

export const CODE_LANGS = ['text', 'javascript', 'typescript', 'python', 'rust', 'go', 'java', 'c', 'cpp', 'csharp', 'solidity', 'noir', 'sql', 'bash', 'json', 'yaml', 'html', 'css', 'markdown'] as const;

const str = (v: unknown, max = MAX_TEXT): string => (typeof v === 'string' ? v.replace(/\u0000/g, '').slice(0, max) : '');

function cleanBlock(b: any): ArticleBlock | null {
  if (!b || typeof b !== 'object') return null;
  const id = typeof b.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(b.id) ? b.id : blockId();
  switch (b.type) {
    case 'heading': return { id, type: 'heading', level: b.level === 1 || b.level === 3 ? b.level : 2, text: str(b.text, 300) };
    case 'paragraph': return { id, type: 'paragraph', text: str(b.text), ...(['center', 'right', 'justify'].includes(b.align) ? { align: b.align } : {}) };
    case 'quote': return { id, type: 'quote', text: str(b.text), ...(b.cite ? { cite: str(b.cite, 200) } : {}) };
    case 'callout': return { id, type: 'callout', tone: (['info', 'tip', 'warning', 'success'] as const).includes(b.tone) ? b.tone : 'info', text: str(b.text) };
    case 'list': {
      const items = Array.isArray(b.items) ? b.items.slice(0, 300).map((i: any) => ({ text: str(i?.text, 2000), ...(i?.done === true ? { done: true } : {}) })) : [];
      return { id, type: 'list', style: (['bullet', 'number', 'check'] as const).includes(b.style) ? b.style : 'bullet', items: items.length ? items : [{ text: '' }] };
    }
    case 'code': return { id, type: 'code', lang: (CODE_LANGS as readonly string[]).includes(b.lang) ? b.lang : 'text', code: str(b.code, 60_000) };
    case 'math': return { id, type: 'math', tex: str(b.tex, 4000) };
    case 'table': {
      const rows = Array.isArray(b.rows) ? b.rows.slice(0, 200).map((r: any) => (Array.isArray(r) ? r.slice(0, MAX_CELLS).map((c: any) => str(c, 1000)) : [])) : [];
      const width = Math.max(1, ...rows.map((r: string[]) => r.length));
      return { id, type: 'table', header: b.header !== false, rows: (rows.length ? rows : [['']]).map((r: string[]) => [...r, ...Array(width - r.length).fill('')]) };
    }
    case 'columns': {
      const cols = Array.isArray(b.cols) ? b.cols.slice(0, 3).map((c: any) => str(c)) : [];
      return { id, type: 'columns', cols: cols.length >= 2 ? cols : [...cols, '', ''].slice(0, 2) };
    }
    case 'toggle': return { id, type: 'toggle', summary: str(b.summary, 300), text: str(b.text) };
    case 'divider': return { id, type: 'divider' };
    default: return null;
  }
}

export function isArticleMessage(content: unknown): content is string {
  return typeof content === 'string' && content.startsWith(ARTICLE_PREFIX);
}

/** The article in a message, checked; null when it is not one or cannot be read. */
export function parseArticle(content: string): Article | null {
  if (!isArticleMessage(content) || content.length > ARTICLE_MAX_BYTES * 2) return null;
  try {
    const raw = JSON.parse(content.slice(ARTICLE_PREFIX.length));
    if (!raw || raw.v !== 1) return null;
    const blocks = (Array.isArray(raw.blocks) ? raw.blocks : []).slice(0, ARTICLE_MAX_BLOCKS).map(cleanBlock).filter(Boolean) as ArticleBlock[];
    const title = str(raw.title, 200).trim();
    if (!title && blocks.length === 0) return null;
    return { v: 1, title, ...(raw.subtitle ? { subtitle: str(raw.subtitle, 300) } : {}), blocks };
  } catch {
    return null;
  }
}

/** Drops empty blocks at the ends and returns the message to send. */
export function encodeArticle(a: Article): string {
  const blocks = cleanBlocks(a.blocks).filter((b) => !isEmptyBlock(b) || b.type === 'divider');
  return ARTICLE_PREFIX + JSON.stringify({ v: 1, title: a.title.trim(), ...(a.subtitle?.trim() ? { subtitle: a.subtitle.trim() } : {}), blocks });
}

export function encodedSize(a: Article): number {
  return new TextEncoder().encode(encodeArticle(a)).length;
}

export function isEmptyBlock(b: ArticleBlock): boolean {
  switch (b.type) {
    case 'divider': return false;
    case 'list': return b.items.every((i) => !i.text.trim());
    case 'code': return !b.code.trim();
    case 'math': return !b.tex.trim();
    case 'table': return b.rows.every((r) => r.every((c) => !c.trim()));
    case 'columns': return b.cols.every((c) => !c.trim());
    case 'toggle': return !b.summary.trim() && !b.text.trim();
    default: return !String((b as { text?: unknown }).text ?? '').trim();
  }
}

/** Blocks from storage or elsewhere, checked the same way as a received article. */
export function cleanBlocks(list: unknown): ArticleBlock[] {
  return (Array.isArray(list) ? list : []).slice(0, ARTICLE_MAX_BLOCKS).map(cleanBlock).filter(Boolean) as ArticleBlock[];
}

/** The article as plain text (search, copy, word count). Inline marks are removed. */
export function articleText(a: Article): string {
  const out: string[] = [a.title, a.subtitle ?? ''];
  for (const b of a.blocks) {
    switch (b.type) {
      case 'list': out.push(b.items.map((i) => stripInline(i.text)).join('\n')); break;
      case 'code': out.push(b.code); break;
      case 'math': out.push(b.tex); break;
      case 'table': out.push(b.rows.map((r) => r.map(stripInline).join('\t')).join('\n')); break;
      case 'columns': out.push(b.cols.map(stripInline).join('\n\n')); break;
      case 'toggle': out.push(stripInline(b.summary), stripInline(b.text)); break;
      case 'divider': break;
      default: out.push(stripInline((b as { text: string }).text));
    }
  }
  return out.filter(Boolean).join('\n\n');
}

export function wordCount(a: Article): number {
  return (articleText(a).match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;
}

/** Minutes to read at 220 words a minute, at least one. */
export function readingMinutes(a: Article): number {
  return Math.max(1, Math.round(wordCount(a) / 220));
}

/** First words of the body, for the card. */
export function articleExcerpt(a: Article, max = 160): string {
  const body = a.blocks.find((b) => b.type === 'paragraph' && b.text.trim()) as { text: string } | undefined;
  const t = stripInline(body?.text ?? a.subtitle ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export function headings(a: Article): { id: string; level: 1 | 2 | 3; text: string }[] {
  return a.blocks.filter((b): b is Extract<ArticleBlock, { type: 'heading' }> => b.type === 'heading' && !!b.text.trim()).map((b) => ({ id: b.id, level: b.level, text: stripInline(b.text) }));
}

/* ── Inline syntax ─────────────────────────────────────────────────────────── */

export type InlineNode =
  | { k: 'text'; v: string }
  | { k: 'b' | 'i' | 'u' | 's' | 'mark' | 'sup'; c: InlineNode[] }
  | { k: 'code'; v: string }
  | { k: 'math'; v: string }
  | { k: 'link'; href: string; c: InlineNode[] };

const MARKS: { open: string; close: string; k: 'b' | 'i' | 'u' | 's' | 'mark' | 'sup' }[] = [
  { open: '**', close: '**', k: 'b' },
  { open: '++', close: '++', k: 'u' },
  { open: '~~', close: '~~', k: 's' },
  { open: '==', close: '==', k: 'mark' },
  { open: '*', close: '*', k: 'i' },
  { open: '^', close: '^', k: 'sup' },
];

export function safeHref(raw: string): string | null {
  const v = raw.trim();
  if (/^mailto:[^\s]+$/i.test(v)) return v;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The only characters that can start something (the marks above, code, math, a link, an escape). */
const STARTERS = '\\`$[*+~=^';
const NEXT_STARTER = /[\\`$[*+~=^]/g;

/** Parses the inline syntax into nodes. Never produces HTML; unmatched marks stay text. */
export function parseInline(src: string, depth = 0): InlineNode[] {
  const out: InlineNode[] = [];
  let buf = '';
  const flush = () => { if (buf) { out.push({ k: 'text', v: buf }); buf = ''; } };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (!STARTERS.includes(ch)) {
      // Plain text is copied in one piece up to the next character that can start something.
      NEXT_STARTER.lastIndex = i;
      const next = NEXT_STARTER.exec(src)?.index ?? src.length;
      buf += src.slice(i, next); i = next; continue;
    }
    if (ch === '\\' && i + 1 < src.length) { buf += src[i + 1]; i += 2; continue; }
    if (ch === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i + 1) { flush(); out.push({ k: 'code', v: src.slice(i + 1, end) }); i = end + 1; continue; }
    }
    if (ch === '$' && src[i + 1] !== ' ') {
      const end = src.indexOf('$', i + 1);
      if (end > i + 1 && src[end - 1] !== ' ') { flush(); out.push({ k: 'math', v: src.slice(i + 1, end) }); i = end + 1; continue; }
    }
    if (ch === '[' && depth < 4) {
      const close = src.indexOf('](', i + 1);
      const endParen = close > 0 ? src.indexOf(')', close + 2) : -1;
      if (close > i && endParen > close) {
        const href = safeHref(src.slice(close + 2, endParen));
        if (href) { flush(); out.push({ k: 'link', href, c: parseInline(src.slice(i + 1, close), depth + 1) }); i = endParen + 1; continue; }
      }
    }
    if (depth < 6) {
      const m = MARKS.find((mk) => src.startsWith(mk.open, i));
      if (m) {
        const from = i + m.open.length;
        const end = src.indexOf(m.close, from);
        if (end > from && src[from] !== ' ' && src[end - 1] !== ' ') {
          flush();
          out.push({ k: m.k, c: parseInline(src.slice(from, end), depth + 1) });
          i = end + m.close.length;
          continue;
        }
      }
    }
    buf += ch;
    i++;
  }
  flush();
  return out;
}

export function stripInline(src: string): string {
  const walk = (ns: InlineNode[]): string => ns.map((n) => ('v' in n ? n.v : walk(n.c))).join('');
  return walk(parseInline(src));
}
