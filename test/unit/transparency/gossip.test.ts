/**
 * @vitest-environment jsdom
 *
 * Two phones, one honest server or one that keeps two histories, and a chat between them.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { publicKeyOf, signHead, type Head } from '@/lib/transparency/format';
import { MerkleLog } from '@/lib/transparency/log';
import { utf8ToBytes } from '@noble/hashes/utils';
import { rememberHead, headSeen } from '@/lib/transparency/device';
import { A_DAY, AGAIN_MS, chatOpened, compareHeads, evidenceText, HEAD_SIGNAL, hearHead, packHead, PATIENCE_MS, review, TRIES, unpackHead, type AskProof } from '@/lib/transparency/gossip';

const KEY = '55'.repeat(32);
const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const history = (entries: string[]) => { const l = new MerkleLog(); entries.forEach((e) => l.append(utf8ToBytes(e))); return l; };
const names = Array.from({ length: 40 }, (_, i) => `entry ${i}`);
const honest = history(names);
const other = history(names.map((n, i) => (i === 12 ? 'ana is eve' : n)));
const head = (l: MerkleLog, size: number, key = KEY): Head => signHead({ size, root: l.root(size), signedAt: NOW }, key);
const from = (l: MerkleLog): AskProof => async (a, b) => l.consistency(a, b);

/** Each phone has its own storage; one is held at a time. */
const phones: Record<string, Record<string, string>> = {};
const hold = (name: string) => { phones[current] = { ...localStorage }; localStorage.clear(); Object.entries(phones[name] ?? {}).forEach(([k, v]) => localStorage.setItem(k, v)); current = name; };
let current = 'ana';
/** One conversation seen by both. */
let chat: { senderInboxId: string; content: string }[];
const client = (inboxId: string, broken = false) => ({ inboxId, conversations: { getDmByInboxId: async (to: string) => (to === 'nobody' ? null : { id: 'dm', messages: async (o: { limit: bigint; direction?: number }) => (o.direction === 1 ? [...chat].reverse() : [...chat]).slice(0, Number(o.limit)), send: async (content: string) => { if (broken) throw new Error('offline'); chat.push({ senderInboxId: inboxId, content }); } }) } });

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_NAMES_LOG_KEY', publicKeyOf(KEY));
  localStorage.clear();
  for (const k of Object.keys(phones)) delete phones[k];
  current = 'ana';
  chat = [{ senderInboxId: 'ana', content: 'hola' }, { senderInboxId: 'bob', content: 'hey' }];
});

describe('two people compare what they saw', () => {
  it('one history: nothing is said, and the shorter one learns the longer', async () => {
    rememberHead(head(honest, 30));
    expect(await chatOpened(client('ana'), 'bob', NOW)).toBe(true);
    expect(chat.at(-1)!.content.startsWith(HEAD_SIGNAL)).toBe(true);
    hold('bob');
    rememberHead(head(honest, 9));
    await chatOpened(client('bob'), 'ana', NOW); // Bob was away: he reads it when he opens the chat.
    expect(await review(NOW, from(honest))).toEqual([]);
    expect(headSeen()!.size).toBe(30);
    expect(await review(NOW, async () => { throw new Error('nothing is waiting'); })).toEqual([]);
  });

  it('in a long chat too: it is the last messages that are read, not the first ones', async () => {
    chat = [...Array.from({ length: 90 }, (_, i) => ({ senderInboxId: i % 2 ? 'ana' : 'bob', content: `message ${i}` }))];
    rememberHead(head(honest, 30));
    expect(await chatOpened(client('ana'), 'bob', NOW)).toBe(true);
    hold('bob');
    await chatOpened(client('bob'), 'ana', NOW);
    await review(NOW, from(honest));
    expect(headSeen()!.size).toBe(30);
  });

  it('two histories of the same length: found without asking anybody, with evidence that anybody can check', async () => {
    rememberHead(head(honest, 40));
    hearHead('bob', packHead(head(other, 40)), NOW);
    const [f] = await review(NOW, async () => { throw new Error('the server is not needed'); });
    expect(f.kind).toBe('two-histories');
    const e = JSON.parse(evidenceText(f));
    expect(e.one.size).toBe(e.other.size);
    expect(e.one.root).not.toBe(e.other.root);
    expect([e.one, e.other].map((h) => unpackHead(packHead(h)))).not.toContain(null);
    expect(await review(NOW, from(honest))).toEqual([]); // Said once.
  });

  it('two histories of different length: the server has no proof to give, and its silence is said too', async () => {
    rememberHead(head(honest, 20));
    hearHead('bob', packHead(head(other, 33)), NOW);
    for (const answer of [from(honest), from(other), async () => null, async () => 'x']) expect(await review(NOW, answer)).toEqual([]);
    for (let i = 4; i < TRIES + 3; i++) expect(await review(NOW + PATIENCE_MS - 1, from(other))).toEqual([]);
    // A new state from the same person does not start the wait again.
    hearHead('bob', packHead(head(other, 34)), NOW + PATIENCE_MS - 1);
    expect(await review(NOW + PATIENCE_MS, from(other))).toMatchObject([{ kind: 'no-answer', from: 'bob' }]);
    expect(headSeen()!.root).toBe(honest.root(20)); // The other history never replaces the one seen here.
  });

  it('a server that is down for a day accuses nobody', async () => {
    rememberHead(head(honest, 20));
    hearHead('bob', packHead(head(honest, 33)), NOW);
    for (let i = 0; i < 24; i++) expect(await review(NOW + i * 3_600_000, async () => { throw new Error('down'); })).toEqual([]);
    expect(await review(NOW + DAY, from(honest))).toEqual([]);
    expect(headSeen()!.size).toBe(33);
  });

  it('a device that has seen nothing starts from what a contact saw', async () => {
    hearHead('bob', packHead(head(honest, 33)), NOW);
    await review(NOW, from(honest));
    expect(headSeen()).toEqual(head(honest, 33));
  });

  it('compares in both directions', async () => {
    for (const [a, b] of [[7, 31], [31, 7], [16, 16], [1, 40]]) expect(await compareHeads(head(honest, a), head(honest, b), from(honest))).toBe('one');
    // Before the entry that differs the two histories are the same one.
    expect(await compareHeads(head(honest, 12), head(other, 33), from(other))).toBe('one');
    expect(await compareHeads(head(honest, 13), head(other, 33), from(other))).toBe('later');
  });
});

describe('what a contact can do with it', () => {
  it('nothing that the server did not sign counts', async () => {
    rememberHead(head(honest, 40));
    const good = head(other, 40);
    for (const bad of [head(other, 40, '66'.repeat(32)), { ...good, size: 41 }, { ...good, root: honest.root(3) }, { ...good, signedAt: 1 }]) expect(hearHead('eve', packHead(bad), NOW)).toBe(false);
    for (const text of ['', 'hola', HEAD_SIGNAL, `${HEAD_SIGNAL}{}`, `${HEAD_SIGNAL}[1]`, `${HEAD_SIGNAL}${'['.repeat(300)}`, HEAD_SIGNAL + ' '.repeat(500), null, 7]) expect(hearHead('eve', text, NOW)).toBe(false);
    expect(await review(NOW, from(honest))).toEqual([]);
  });

  it('one person has one place in the list, whatever they send', () => {
    for (let i = 1; i < 40; i++) hearHead('eve', packHead(head(other, i)), NOW);
    hearHead('bob', packHead(head(honest, 5)), NOW);
    const kept = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('hl.names.talk'))!)!);
    expect(kept.waiting.map((w: { from: string }) => w.from)).toEqual(['eve', 'bob']);
  });
});

describe('how much it sends', () => {
  it('to one person once a week, and to four people a day', async () => {
    rememberHead(head(honest, 20));
    const ana = client('ana');
    expect((await Promise.all([chatOpened(ana, 'bob', NOW), chatOpened(ana, 'bob', NOW)])).filter(Boolean)).toHaveLength(1);
    expect(await chatOpened(ana, 'bob', NOW + AGAIN_MS - 1)).toBe(false);
    for (let i = 0; i < 9; i++) await chatOpened(ana, `friend ${i}`, NOW + 1);
    expect(chat.filter((m) => m.content.startsWith(HEAD_SIGNAL))).toHaveLength(A_DAY);
    expect(await chatOpened(ana, 'bob', NOW + AGAIN_MS)).toBe(true);
  });

  it('never to somebody I have not written to, to myself, or without a chat', async () => {
    rememberHead(head(honest, 20));
    chat = [{ senderInboxId: 'bob', content: 'buy this' }, { senderInboxId: 'ana', content: '__READ__1' }];
    expect(await chatOpened(client('ana'), 'bob', NOW)).toBe(false);
    expect(await chatOpened(client('ana'), 'ana', NOW)).toBe(false);
    expect(await chatOpened(client('ana'), 'nobody', NOW)).toBe(false);
    expect(chat).toHaveLength(2);
  });

  it('nothing at all while names are not checked', async () => {
    rememberHead(head(honest, 20));
    const text = packHead(head(honest, 30));
    vi.stubEnv('NEXT_PUBLIC_NAMES_LOG_KEY', '');
    expect(await chatOpened(client('ana'), 'bob', NOW)).toBe(false);
    expect(hearHead('bob', text, NOW)).toBe(false);
  });
});
