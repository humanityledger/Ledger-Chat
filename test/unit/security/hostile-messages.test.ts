/**
 * What a contact can put in a message (audit prompt, campaign C2 and I.2). Everything that reads a message
 * somebody else wrote gets thousands of broken, huge and forged ones. No new dependency: a small seeded
 * generator, so a failure repeats. For every decoder: it never throws and it never takes long.
 */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeCapsule, decodeRequest } from '@/lib/sync/history-relay';
import { decodeMessage } from '@/lib/sync/lww';
import { envelopeCacheKey, isPqMessage, parsePrekey, parseSession } from '@/lib/crypto/pq-envelope/session';
import { parseAttachmentMessage } from '@/lib/chat/remote-attachment';
import { parseMeeting } from '@/lib/chat/meeting';
import { articleExcerpt, isArticleMessage, parseArticle, parseInline, safeHref, stripInline } from '@/lib/chat/article';
import { agreementMessageKind } from '@/lib/aztec/agreement-message';
import { isControlContent, isControlMessage, isHlPayload, isSealedPqEnvelope } from '@/lib/xmtp/message-kind';
import { unwrapMessage } from '@/lib/chat/unwrap-message';
import { unwrapForSearch } from '@/lib/chat/local-search';
import { parsePoll } from '@/lib/communities/media-index';
import { parsePaymentMessage } from '@/lib/payments/payment-message';
import { parseGiftMessage } from '@/lib/gifts/message';

const DECODERS: Record<string, (s: any) => unknown> = {
  decodeRequest, decodeCapsule: (s) => decodeCapsule(s, Date.now()), decodeMessage, parsePrekey, parseSession, isPqMessage, envelopeCacheKey, parseAttachmentMessage,
  parseMeeting, parseArticle: (s) => { const a = isArticleMessage(s) ? parseArticle(s) : null; return a && articleExcerpt(a); }, parseInline, stripInline, safeHref,
  unwrapMessage, unwrapForSearch, agreementMessageKind, isControlContent, isControlMessage: (s) => isControlMessage({ content: s }), isHlPayload, isSealedPqEnvelope, parsePoll, parsePaymentMessage, parseGiftMessage,
};
/** Written for text only: the callers check the type first. */
const TEXT_ONLY = new Set(['envelopeCacheKey', 'parseInline', 'stripInline', 'safeHref', 'parsePoll', 'unwrapMessage', 'unwrapForSearch']);

let seed = 20261224;
const rnd = (n: number): number => { seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0; return ((seed ^ (seed >>> 13)) >>> 0) % n; };
const pick = <T,>(l: readonly T[]): T => l[rnd(l.length)];

const TYPES = ['hl.pq', 'hl.pq_prekey', 'hl.pq_session', 'hl.payment', 'hl.gift', 'hl.aztec_address', 'hl.address_request', 'hl.agreement', 'hl.attachment', 'hl.meeting', 'hl.poll', 'hl.device-sync.v1', 'hl.nobody-knows'];
const PREFIXES = ['', '__ARTICLE__::', '__HL_DEVHIST_REQ__::', '__HL_DEVHIST_CAP__::', '__HLSYNC1__', '__CALL_OFFER__', '__PAYMENT__', '__POLL__::', '__MEETING__::', '__ZK_AGREEMENT__::', '__SYSTEM__', '__HL_HIST_'];
const ODD = [null, true, -1, 0, 1e308, NaN, '', ' ', '__proto__', 'constructor', 'javascript:alert(1)', '\u202Egnp.exe', '\u0000', '😀'.repeat(50), '<img src=x onerror=alert(1)>', [], {}, [[[[[]]]]], { length: 1e9 }, '9'.repeat(400), '-0x1', '2026-13-45T99:99:99Z', { toString: 'no' }];
const FIELDS = ['type', 'v', 'version', 'id', 'to', 'from', 'amount', 'asset', 'token', 'txHash', 'chainId', 'contract', 'gift', 'giftId', 'note', 'title', 'blocks', 'question', 'options', 'votes', 'url', 'contentDigest', 'salt', 'nonce', 'secret', 'scheme', 'filename', 'files', 'expires', 'at', 'ts', 'n', 'i', 'total', 'data', 'ops', 'key', 'value', 'wraps', 'epk', 'start', 'end', 'zone', 'toJSON'];
const object = (): Record<string, unknown> => { const o: Record<string, unknown> = { type: pick(TYPES) }; for (let i = rnd(12); i > 0; i--) o[pick(FIELDS)] = rnd(6) ? pick(ODD) : object(); return o; };
function message(): string {
  let s = pick(PREFIXES) + JSON.stringify(object());
  if (!rnd(4)) s = s.slice(0, rnd(s.length + 1));                                     // cut short
  if (!rnd(4)) { const i = rnd(s.length + 1); s = s.slice(0, i) + pick(['"', '}', '\\', '\u0000', ',,', '[[', '::']) + s.slice(i); } // broken
  if (!rnd(6)) s = pick(['\n ', '\ufeff', '\t']) + s;
  return s;
}
const run = (f: (s: any) => unknown, s: unknown): string | null => { try { f(s); return null; } catch (e) { return `${(e as Error)?.name}: ${(e as Error)?.message} <- ${String(typeof s === 'string' ? s : JSON.stringify(s)).slice(0, 160)}`; } };

describe.each(Object.keys(DECODERS))('%s', (name) => {
  const f = DECODERS[name];
  it('never throws on forged or broken messages', () => {
    const bad = new Set<string>();
    for (let i = 0; i < 4000; i++) { const e = run(f, message()); if (e) bad.add(e); }
    if (!TEXT_ONLY.has(name)) for (const o of [...ODD, undefined, 5n, Symbol.iterator, object()]) { const e = run(f, o); if (e) bad.add(e); }
    expect([...bad].slice(0, 5)).toEqual([]);
  });
  it('answers in time on what is made to be slow', () => {
    const n = 100_000, slow: string[] = [];
    const heavy: Record<string, string> = {
      stars: '*'.repeat(n), underscores: '_'.repeat(n), brackets: '['.repeat(n), links: '[a]('.repeat(n / 4), pairs: '**a'.repeat(n / 3), ticks: '`'.repeat(n), dollars: '$a'.repeat(n / 2), spaces: `${' '.repeat(n)}x`,
      braces: '{'.repeat(n), quotes: '{"type":"' + '\\"'.repeat(n / 2), deep: `{"type":"hl.payment","a":${'['.repeat(5000)}${']'.repeat(5000)}}`, digits: `{"type":"hl.payment","amount":"${'9'.repeat(n)}"}`, colons: ':'.repeat(n), nl: '\n'.repeat(n), urls: 'https://'.repeat(n / 8),
      replies: '__REPLY____::'.repeat(80_000), wrappers: '__BURN_1__::__THREAD____::__FORWARD__x__::'.repeat(25_000), unclosed: '__REPLY__'.repeat(n / 9),
    };
    for (const [k, s] of Object.entries(heavy)) for (const p of ['', '__ARTICLE__::', '__HL_DEVHIST_CAP__::']) {
      // The fastest of three: a busy machine makes one reading slow, a decoder that takes too long is slow in all of them.
      let ms = Infinity, e: string | null = null;
      for (let k = 0; k < 3 && ms > 250; k++) { const t = performance.now(); e = run(f, p + s); ms = Math.min(ms, performance.now() - t); }
      if (e) slow.push(`${k}: ${e.slice(0, 120)}`); else if (ms > 250) slow.push(`${k}${p && ` with ${p}`}: ${Math.round(ms)} ms`);
    }
    expect(slow).toEqual([]);
  });
});

describe('the wrappers of a message (AT-011)', () => {
  it.each([
    ['hello', 'hello', false],
    ['__REPLY__id__SNIPPET__what you said__::yes', 'yes', false],
    ['__BURN_60__::gone soon', 'gone soon', true],
    ['__THREAD____::__REPLY__7__::__BURN_60__::deep', 'deep', true],
    ['__FORWARD__0xabc__::a__::b', 'a__::b', false],
    ['__REPLY__never closed', '__REPLY__never closed', false],
    ['__POLL__1__::q', '__POLL__1__::q', false],
  ])('%s', (content, text, burn) => { expect(unwrapMessage(content)).toEqual({ text, burn }); });
  it('the preview uses it, and takes nothing apart by itself', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8'), from = chat.indexOf('const messageLabel = (content: string)'), body = chat.slice(from, chat.indexOf('export const parseMessageText'));
    expect(body).toContain('unwrapMessage(content)');
    expect(body).not.toMatch(/while\s*\(|\.split\('__::'\)/);
  });
});

describe('links a contact writes', () => {
  it('open only web, mail and phone addresses', () => {
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)', '\u0001javascript:alert(1)', 'data:text/html,<script>', 'vbscript:x', 'file:///etc/passwd', 'blob:https://x/y', '//evil.example', 'intent://x#Intent;end']) {
      const href = safeHref(bad);
      expect(href === null || /^(https?:\/\/|mailto:|tel:)/.test(href), `${JSON.stringify(bad)} -> ${href}`).toBe(true);
    }
  });
});
