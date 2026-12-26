/** What a linked computer can ask the phone to sign (lib/link/known-asks.ts): three things, word for word, and nothing else. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WALLET_TYPED_DATA, WALLET_TYPED_DATA_ALPHA } from '@/lib/aztec/wallet/keys';
import { firstInboxOf, knownAsk } from '@/lib/link/known-asks';

const ME = '0xe8a8ad542701ed838e3f1da098be20b0f3153fa1', A = 'a'.repeat(64), B = 'b'.repeat(64);
// As @xmtp/browser-sdk 5.2.0 writes them: taken on 26 Dec 2026 from the real one, with scripts/xmtp/lab.
const INBOX = '37eb7972f5edc97c88057549913ae2c060a561b23c14ed9f9f2e739d1fef3e72', OTHER = '9'.repeat(64);
const frame = (acts: string, inbox = INBOX) => `XMTP : Authenticate to inbox\n\nInbox ID: ${inbox}\nCurrent time: 2026-12-26T10:29:22Z\n\n${acts}\n\nFor more info: https://xmtp.org/signatures`;
const grant = (id = A) => `- Grant messaging access to app\n  (ID: ${id})`, create = (who = ME) => `- Create inbox\n  (Owner: ${who})`, revoke = (id: string) => `- Revoke messaging access from app\n  (ID: ${id})`;
const here = { owner: ME, wallet: WALLET_TYPED_DATA_ALPHA };
const chat = (message: unknown, kind = 'xmtp', more = {}) => knownAsk({ kind, message }, { ...here, ...more });
const wallet = (typedData: unknown, kind = 'aztec') => knownAsk({ kind, typedData }, here);

describe('what is known', () => {
  it('the computer joins the chats, also when it is the first device of the account', () => {
    expect(chat(frame(grant()))).toEqual({ what: 'chats' });
    expect(chat(frame(`${create()}\n${grant()}`))).toEqual({ what: 'chats' });
    expect(chat(frame(`${create(ME.toUpperCase().replace('0X', '0x'))}\n${grant()}`))).toEqual({ what: 'chats' });
  });
  it('other devices leave the chats, and it says how many', () => {
    expect(chat(frame(revoke(A)))).toEqual({ what: 'remove', devices: 1, thisPhone: false });
    expect(chat(frame([A, B, A].map(revoke).join('\n')))).toEqual({ what: 'remove', devices: 2, thisPhone: false }); // each one is counted once
  });
  it('and whether this phone is one of them', () => {
    expect(chat(frame([A, B].map(revoke).join('\n')), 'xmtp', { inbox: INBOX, device: B.toUpperCase() })).toEqual({ what: 'remove', devices: 2, thisPhone: true });
    expect(chat(frame(revoke(A)), 'xmtp', { inbox: INBOX, device: B })).toMatchObject({ thisPhone: false });
  });
  it('the private wallet of this network, and what is signed is the text of this phone', () => {
    const came = JSON.parse(JSON.stringify(WALLET_TYPED_DATA_ALPHA)) as object;
    const r = wallet(came);
    expect(r).toEqual({ what: 'wallet', typedData: WALLET_TYPED_DATA_ALPHA });
    expect((r as { typedData: unknown }).typedData).toBe(WALLET_TYPED_DATA_ALPHA);
    expect(wallet(Object.fromEntries(Object.entries(came).reverse()))).not.toBeNull(); // the order of the keys says nothing
  });
});

describe('and nothing else', () => {
  it('another text, more than one thing at a time, or a word more or less', () => {
    const good = frame(grant());
    const others = [
      '', 'Hello', good + ' ', ' ' + good, good + '\n' + good, 'x\n' + good, good.replace('XMTP', 'Other'), good.replace('\n\nFor more info', '\nplease\n\nFor more info'),
      frame(''), frame(create()), frame(`${grant(A)}\n${grant(B)}`), frame(`${grant()}\n${create()}`), frame(`${grant()}\n${revoke(B)}`), frame(`${revoke(B)}\n${grant()}`), frame(`${revoke(B)}\n`),
      frame(`${create('0x' + '1'.repeat(40))}\n${grant()}`), frame(grant('a'.repeat(63))), frame(grant('a'.repeat(65))), frame(grant('g'.repeat(64))),
      frame(`- Link address to inbox\n  (Address: ${ME})`), frame(`${grant()}\n- Link address to inbox\n  (Address: ${ME})`), frame(`- Unlink address from inbox\n  (Address: ${ME})`), frame(`- Change inbox recovery address\n  (Address: ${ME})`),
      good.replace('https://xmtp.org', 'https://xmtp-org'), good.replace('2026-12-26T10:29:22Z', 'now'), good.replace(/\n/g, '\r\n'), 'a'.repeat(1_000_000),
    ];
    for (const text of others) expect(chat(text), JSON.stringify(text.slice(0, 90))).toBeNull();
    for (const odd of [undefined, null, 7, {}, [good], new TextEncoder().encode(good)]) expect(chat(odd)).toBeNull();
  });
  it('another inbox than the one of this phone, or a new one that is not the first of the account', () => {
    expect(firstInboxOf(ME.toUpperCase().replace('0X', '0x'))).toBe(INBOX); // as the network names it: the text above came from the real SDK
    for (const acts of [grant(), revoke(A)]) {
      expect(chat(frame(acts, OTHER))).not.toBeNull(); // the chat of the phone is not open: it cannot tell
      expect(chat(frame(acts, OTHER), 'xmtp', { inbox: INBOX })).toBeNull();
      expect(chat(frame(acts), 'xmtp', { inbox: INBOX.toUpperCase() })).not.toBeNull();
    }
    expect(chat(frame(`${create()}\n${grant()}`, OTHER))).toBeNull();
  });
  it('another structure, another network, or one of the two under the name of the other', () => {
    expect(wallet(WALLET_TYPED_DATA)).toBeNull();
    const t = WALLET_TYPED_DATA_ALPHA;
    for (const other of [
      undefined, null, {}, [], 'x', { ...t, extra: 1 }, { ...t, primaryType: 'Other' }, { ...t, domain: { ...t.domain, version: '2' } }, { ...t, domain: { ...t.domain, chainId: 1 } },
      { ...t, message: { ...t.message, network: 'x' } }, { ...t, types: { ...t.types, Other: [] } }, { domain: t.domain, types: t.types, message: t.message },
    ]) expect(wallet(other)).toBeNull();
    expect(wallet(t, 'xmtp')).toBeNull();
    expect(chat(frame(grant()), 'aztec')).toBeNull();
    expect(chat(frame(grant()), 'other')).toBeNull();
    for (const p of [null, undefined, 'x', 1, [], {}]) expect(knownAsk(p, here)).toBeNull();
    let deep: object = {}; for (let i = 0; i < 20_000; i++) deep = { deep };
    expect(wallet(deep)).toBeNull();
  });
  it('is written with what every browser of the chat knows', () => {
    // It is in the first code of the chat: Safari before 16.4 has no look-behind, and one here would leave it without any chat at all.
    expect(readFileSync('lib/link/known-asks.ts', 'utf8')).not.toMatch(/\(\?<[!=]/);
  });
  it('a very long list does not hold the phone up', () => {
    const from = performance.now();
    expect(chat(frame(Array.from({ length: 200 }, () => revoke(A)).join('\n') + 'x'))).toBeNull();
    expect(chat('XMTP : Authenticate to inbox\n\n' + '- Revoke messaging access from app\n'.repeat(500))).toBeNull();
    expect(performance.now() - from).toBeLessThan(200);
  });
});
