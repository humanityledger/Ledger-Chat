/**
 * lib/security/htmlHead.ts: the few things a link preview needs from the head of a page: `<meta>`, `<title>` and the icon.
 *
 * The page is somebody else's, so reading it takes a time that grows with its length and never faster: one pass from start to
 * end, no regular expression over the text, and a tag or a title longer than MAX_TAG is not read (26 Dec 2026).
 */
const MAX_TAG = 16_384;

export interface HtmlHead {
  /** By `property` or `name`, lower case. The first of each name counts. */
  meta: Map<string, string>;
  title?: string;
  icon?: string;
}

const isSpace = (c: number): boolean => c === 32 || (c >= 9 && c <= 13);
const isLetter = (c: number): boolean => (c >= 97 && c <= 122) || (c >= 65 && c <= 90);

/** The attributes of one tag, from just after its name to its end. */
function attributes(html: string, from: number, end: number): Map<string, string> {
  const out = new Map<string, string>();
  let i = from;
  while (i < end) {
    while (i < end && (isSpace(html.charCodeAt(i)) || html[i] === '/')) i++;
    const start = i;
    while (i < end && !isSpace(html.charCodeAt(i)) && html[i] !== '=' && html[i] !== '/') i++;
    const name = html.slice(start, i).toLowerCase();
    while (i < end && isSpace(html.charCodeAt(i))) i++;
    if (html[i] !== '=' || i >= end) { if (i === start) i++; continue; }
    i++;
    while (i < end && isSpace(html.charCodeAt(i))) i++;
    const quote = html[i];
    let value: string;
    if (quote === '"' || quote === "'") {
      const close = html.indexOf(quote, i + 1);
      const stop = close < 0 || close > end ? end : close;
      value = html.slice(i + 1, stop);
      i = stop + 1;
    } else {
      const s = i;
      while (i < end && !isSpace(html.charCodeAt(i))) i++;
      value = html.slice(s, i);
    }
    if (name && !out.has(name)) out.set(name, value);
  }
  return out;
}

/**
 * Where the tag that starts at `from` ends, or -1 when it is not within MAX_TAG. A quote only opens a value right after its
 * equal sign: pages are full of loose ones (27", Don't), and one of those must not hide the rest of the page.
 */
function tagEnd(html: string, from: number): number {
  const limit = Math.min(html.length, from + MAX_TAG);
  let quote = 0, last = 0;
  for (let i = from; i < limit; i++) {
    const c = html.charCodeAt(i);
    if (quote) { if (c === quote) quote = 0; }
    else if ((c === 34 || c === 39) && last === 61) quote = c;
    else if (c === 62) return i;
    if (!isSpace(c)) last = c;
  }
  // A value that is never closed: the tag ends where a reader would say.
  const plain = quote ? html.indexOf('>', from) : -1;
  return plain < limit ? plain : -1;
}

export function readHtmlHead(html: string): HtmlHead {
  const head: HtmlHead = { meta: new Map() };
  let at = html.indexOf('<');
  while (at >= 0) {
    let n = at + 1;
    while (n < at + 9 && isLetter(html.charCodeAt(n))) n++;
    const name = html.slice(at + 1, n).toLowerCase();
    let next = at + 1;
    if (name === 'meta' || name === 'link' || name === 'title') {
      const end = tagEnd(html, n);
      if (end < 0) next = at + MAX_TAG; // it does not end where a tag would: nothing in there is one of ours
      else if (name === 'title') {
        const text = html.slice(end + 1, end + 1 + MAX_TAG), stop = text.indexOf('<');
        if (head.title === undefined && stop >= 0) head.title = text.slice(0, stop);
        next = end + 1;
      } else {
        const a = attributes(html, n, end);
        if (name === 'meta') {
          const content = a.get('content');
          for (const attr of ['property', 'name']) {
            const key = a.get(attr)?.trim().toLowerCase();
            if (key && content !== undefined && !head.meta.has(key)) head.meta.set(key, content);
          }
        } else if (head.icon === undefined && /^(?:shortcut )?icon$/i.test((a.get('rel') ?? '').trim())) head.icon = a.get('href');
        next = end + 1;
      }
    }
    at = html.indexOf('<', next);
  }
  return head;
}
