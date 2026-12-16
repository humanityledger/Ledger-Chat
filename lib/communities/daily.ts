/**
 * lib/communities/daily.ts: what a community uses every day (4 Dec 2026).
 *
 * - Mentions. Typing @ in the composer lists members; picking one writes "@Name" in the box and
 *   "@0x<wallet>" in the post, so every app (also an old one) knows exactly who is meant and nobody
 *   can be impersonated by a look-alike name. A post that mentions you is marked and counted, and one
 *   button jumps through the mentions you have not read yet.
 * - Pinned bar. The pinned posts of a channel show in a bar above the posts, newest first; tapping
 *   it jumps to that post and moves on to the next, as Telegram does.
 * - Ethereum and Aztec in a post. A wallet address shows as the member's name when they are in the
 *   community; a 32-byte hash (an Ethereum transaction, an Aztec transaction or address) gets
 *   one-tap links to Etherscan and Aztecscan. Nothing is fetched to do this: it is read from the text.
 *
 * Pure functions only, so the reader and the tests share them.
 */

export const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+[^\s<>"'`.,;:!?)\]]/gi;
const CHAIN_RE = /@?0x[0-9a-fA-F]{64}(?![0-9a-fA-F])|@?0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g;
// No lookbehind (older Safari refuses the whole module): the character before @ is matched instead.
const MENTION_RE = /(?:^|[^0-9A-Za-z_])@(0x[0-9a-fA-F]{40})(?![0-9a-fA-F])/g;

export const ETHERSCAN_TX = (h: string) => `https://etherscan.io/tx/${h}`;
export const AZTECSCAN_TX = (h: string) => `https://aztecscan.xyz/tx-effects/${h}`;

export type Segment =
  | { t: 'text'; v: string }
  | { t: 'link'; v: string }
  | { t: 'mention'; a: string }
  | { t: 'wallet'; a: string }
  | { t: 'hash'; h: string };

/** The lowercase wallets a post mentions, each once, in order. */
export function mentionsOf(text: string | null | undefined): string[] {
  const out: string[] = [];
  for (const m of String(text ?? '').matchAll(MENTION_RE)) {
    const a = m[1].toLowerCase();
    if (!out.includes(a)) out.push(a);
  }
  return out;
}

export function mentionsMe(text: string | null | undefined, me: string): boolean {
  return !!me && mentionsOf(text).includes(me.toLowerCase());
}

/**
 * The @-word being typed at the caret, or null. "@" must start the text or follow a space or an
 * opening bracket, so an e-mail address never opens the list.
 */
export function mentionQuery(value: string, caret: number): { start: number; q: string } | null {
  if (caret < 1 || caret > value.length) return null;
  let i = caret - 1;
  while (i >= 0 && !/\s/.test(value[i]) && value[i] !== '@') i--;
  if (i < 0 || value[i] !== '@') return null;
  if (i > 0 && !/[\s([{]/.test(value[i - 1])) return null;
  const q = value.slice(i + 1, caret);
  if (q.length > 42) return null;
  return { start: i, q };
}

export interface MentionCandidate { address: string; name: string }

/** Members matching what follows "@": name start first, then a word in the name, then the wallet. */
export function rankMembers(members: readonly MentionCandidate[], q: string, me: string, limit = 6): MentionCandidate[] {
  const s = q.trim().toLowerCase();
  const hex = s.replace(/^0x/, '');
  const scored: { m: MentionCandidate; score: number }[] = [];
  const seen = new Set<string>();
  for (const m of members) {
    const a = m.address.toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(a) || a === me.toLowerCase() || seen.has(a)) continue;
    seen.add(a);
    const n = m.name.toLowerCase();
    let score = -1;
    if (!s) score = 0;
    else if (n.startsWith(s)) score = 0;
    else if (n.split(/\s+/).some((w) => w.startsWith(s))) score = 1;
    else if (hex && a.slice(2).startsWith(hex)) score = 2;
    else if (n.includes(s)) score = 3;
    if (score >= 0) scored.push({ m: { address: a, name: m.name }, score });
  }
  return scored.sort((x, y) => x.score - y.score || x.m.name.localeCompare(y.m.name)).slice(0, limit).map((x) => x.m);
}

/** Replace the @-word with "@Label " and return the new text and caret. */
export function insertMention(value: string, start: number, caret: number, label: string): { value: string; caret: number } {
  const ins = `@${label} `;
  const next = value.slice(0, start) + ins + value.slice(caret);
  return { value: next, caret: start + ins.length };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * At send: every "@Label" picked from the list becomes "@0x<wallet>". Longer labels first, so
 * "@Ana Maria" is not taken for "@Ana". A label typed by hand, not picked, stays plain text.
 */
export function encodeMentions(text: string, picks: ReadonlyMap<string, string>): string {
  let out = text;
  const labels = [...picks.keys()].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const label of labels) {
    const a = picks.get(label)!.toLowerCase();
    if (!/^0x[0-9a-f]{40}$/.test(a)) continue;
    out = out.replace(new RegExp(`@${escapeRe(label)}(?![\\p{L}\\p{N}_])`, 'gu'), `@${a}`);
  }
  return out;
}

/** Text cut into plain text, links, mentions, wallets and hashes. Never markup. */
export function richSegments(text: string): Segment[] {
  const out: Segment[] = [];
  const pushText = (v: string) => { if (!v) return; const last = out[out.length - 1]; if (last?.t === 'text') last.v += v; else out.push({ t: 'text', v }); };
  const chain = (chunk: string) => {
    let at = 0;
    for (const m of chunk.matchAll(CHAIN_RE)) {
      const i = m.index ?? 0;
      const prev = i > 0 ? chunk[i - 1] : '';
      if (prev && /[0-9A-Za-z_]/.test(prev)) continue; // part of a longer word
      pushText(chunk.slice(at, i));
      const tok = m[0];
      const at0 = tok.startsWith('@');
      const hexTok = at0 ? tok.slice(1) : tok;
      if (hexTok.length === 66) { if (at0) pushText('@'); out.push({ t: 'hash', h: hexTok.toLowerCase() }); }
      else if (at0) out.push({ t: 'mention', a: hexTok.toLowerCase() });
      else out.push({ t: 'wallet', a: hexTok.toLowerCase() });
      at = i + tok.length;
    }
    pushText(chunk.slice(at));
  };
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const i = m.index ?? 0;
    chain(text.slice(last, i));
    out.push({ t: 'link', v: m[0] });
    last = i + m[0].length;
  }
  chain(text.slice(last));
  return out;
}

/** The loaded posts that are pinned, in the order of `ids` (newest pin first). */
export function pinnedPosts<T extends { id: string }>(posts: readonly T[], ids: readonly string[]): T[] {
  const byId = new Map(posts.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is T => !!p);
}

/** Server-mode pins: posts carrying pinnedAt, newest pin first. */
export function serverPinnedIds(posts: readonly { id: string; pinnedAt?: string | number | Date | null }[]): string[] {
  return posts
    .filter((p) => p.pinnedAt)
    .map((p) => ({ id: p.id, at: new Date(p.pinnedAt as string).getTime() || 0 }))
    .sort((a, b) => b.at - a.at)
    .map((p) => p.id);
}

/** Posts by others, newer than `after` (ms), that mention me: oldest first, to jump through in order. */
export function unreadMentionIds(
  posts: readonly { id: string; authorAddress?: string | null; content?: string | null; state?: string | null }[],
  me: string,
  after: number,
  timeOf: (p: { id: string }) => number,
): string[] {
  const m = me.toLowerCase();
  return posts
    .filter((p) => !p.state && (p.authorAddress || '').toLowerCase() !== m && timeOf(p) > after && mentionsMe(p.content, m))
    .sort((a, b) => timeOf(a) - timeOf(b))
    .map((p) => p.id);
}

/** "0x1234…cdef" */
export function shortHex(h: string): string {
  return h.length > 14 ? `${h.slice(0, 6)}…${h.slice(-4)}` : h;
}
