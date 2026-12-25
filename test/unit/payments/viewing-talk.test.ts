/**
 * G7 v3 inside a chat (25 Dec 2026): two devices, the real arithmetic, and a chat between them.
 * Every rule here is one that somebody could use to be paid with keys that are not theirs, or to learn whose an address is.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { G, IVSK_POP_LIFE_MS, IVSK_POP_TTL_MS, answerChallenge, makeChallenge, mul, popContext } from '@/lib/aztec/ivsk-challenge';
import {
  BINDING_SCHEME_V2, VIEWING_MISSING, bindingStatement, memoryPeerBindingStore, parseAnnouncement, recordPeerAnnouncement, repinPeerAztecAddress,
  valueBindingContext, verifiedAnnouncementFor, verifiedPeerBinding, type BindingCrypto,
} from '@/lib/aztec/peer-binding';
import { AGAIN_MS, JUST_SHARED_MS, PER_MINUTE, viewingTalk, type TalkWallet } from '@/lib/payments/viewing-talk';
import { ANSWER_SIGNAL, ASK_SIGNAL } from '@/lib/payments/viewing-signals';
import { sendDirectPrivatePayment } from '@/lib/payments/direct-private';
import { payBlocker, saysBlocker } from '@/lib/payments/address-share';

const h = (s: string) => '0x' + createHash('sha256').update(s).digest('hex');
const hex = (v: bigint) => v.toString(16).padStart(64, '0');
const crypto: BindingCrypto = {
  async messageField(s) { return h(s); },
  async verify(m, pk, sig) { return sig === h(m + pk.x) + h(m + pk.y).slice(2); },
  async accountAddress({ signingPublicKey, salt, publicKeys }) { return h(signingPublicKey.x + signingPublicKey.y + salt + publicKeys); },
};
const NET = 'aztec:1:679261766';
let clock = 1_800_000_000_000;

/** A person: their keys, one device, and what that device was told. */
function person(inbox: string, ivsk: bigint, opts: { announcesKeysOf?: bigint } = {}) {
  const pk = { x: h(inbox + 'x'), y: h(inbox + 'y') };
  const salt = h(inbox + 'salt');
  const pub = mul(opts.announcesKeysOf ?? ivsk, G)!;
  const publicKeys = '0x' + hex(pub.x) + hex(pub.y);
  const address = h(pk.x + pk.y + salt + publicKeys);
  const listeners = new Set<() => void>();
  const me = {
    inbox, address, open: true, net: NET as string | undefined, clockAhead: 0,
    store: memoryPeerBindingStore(),
    changed: [] as string[], answers: 0,
    async announceTo(peer: string, network = NET) {
      const m = await crypto.messageField(bindingStatement(address, inbox, peer, network));
      return verifiedAnnouncementFor(address, {
        scheme: BINDING_SCHEME_V2, network, signingPublicKey: pk, salt, publicKeys, signerInboxId: inbox, recipientInboxId: peer,
        signature: h(m + pk.x) + h(m + pk.y).slice(2),
      });
    },
    async learns(from: string, body: string) {
      return recordPeerAnnouncement(me.store, { senderInboxId: from, peerInboxId: from, body, selfInboxId: inbox }, crypto, { network: NET });
    },
    binding: (peer: string) => verifiedPeerBinding(me.store, peer, inbox, crypto, valueBindingContext(me.net, 'mainnet')),
    openWallet() { me.open = true; for (const f of [...listeners]) f(); },
    wallet: {
      address: () => (me.open ? address : null),
      net: () => valueBindingContext(me.net, 'mainnet'),
      answer: async (ch, a, b) => { me.answers++; return answerChallenge(ch, ivsk, popContext(address, a, b, me.net!), clock + me.clockAhead); },
      watch: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    } as TalkWallet,
    listeners,
    device: (store = me.store) => viewingTalk({
      store, crypto: async () => crypto, wallet: async () => me.wallet, now: () => clock + me.clockAhead, changed: (p) => { me.changed.push(p); },
      ivpk: async (k) => ({ x: BigInt('0x' + k.slice(2, 66)), y: BigInt('0x' + k.slice(66, 130)) }),
    }),
  };
  return me;
}
type Person = ReturnType<typeof person>;

/** The chat of two people. What is sent waits in `log` until `deliver`, as on a network. */
function chat(a: string, b: string) {
  const log: { senderInboxId: string; content: string }[] = [];
  const client = (me: string) => ({
    inboxId: me,
    conversations: {
      getDmByInboxId: async (peer: string) => ((me === a ? b : a) !== peer ? undefined : {
        id: 'dm', send: async (content: string) => { log.push({ senderInboxId: me, content }); },
        // As XMTP: a limit without a direction gives the oldest ones.
        messages: async (o: { limit: bigint; direction?: number }) => (o.direction === 1 ? [...log].reverse() : [...log]).slice(0, Number(o.limit)),
      }),
    },
  });
  return { log, a: client(a), b: client(b) };
}

const ANA = 'ana01'; const BOB = 'bob02'; const EVE = 'eve03';
let ana: Person; let bob: Person;
beforeEach(async () => {
  vi.stubEnv('NEXT_PUBLIC_G7_IVSK_POP', 'on');
  clock = 1_800_000_000_000;
  ana = person(ANA, 1111n); bob = person(BOB, 2222n);
  await ana.learns(BOB, await bob.announceTo(ANA));
});
afterEach(() => vi.unstubAllEnvs());

/** Ana asks, Bob answers, Ana checks. */
async function whole(c = chat(ANA, BOB), a = ana.device(), b = bob.device()) {
  const asked = await a.ask(c.a, BOB, true);
  const said = c.log[0] ? await b.heard(c.b, ANA, c.log[0].content) : 'nothing';
  const got = c.log[1] ? await a.heard(c.a, BOB, c.log[1].content) : 'nothing';
  return { asked, said, got, c, a, b };
}

describe('two devices', () => {
  it('the payment waits until the other device shows that it can read, and then it does not', async () => {
    expect(await ana.binding(BOB)).toEqual({ address: bob.address, verified: false, viewing: false, reason: VIEWING_MISSING });
    const r = await whole();
    expect([r.asked, r.said, r.got]).toEqual(['asked', 'answered', 'shown']);
    expect(await ana.binding(BOB)).toEqual({ address: bob.address, verified: true, viewing: true });
    expect(ana.changed).toEqual([BOB]);
    expect(await r.a.ask(r.c.a, BOB, true)).toBe('shown');
    expect(r.c.log).toHaveLength(2);
  });

  it('both messages are hidden, and the answer says nothing but the question it is for and a hash', async () => {
    const { c } = await whole();
    expect(c.log.every((m) => m.content.startsWith('__SIGNAL_'))).toBe(true);
    const [nonce, answer, ...rest] = JSON.parse(c.log[1].content.slice(ANSWER_SIGNAL.length));
    expect([nonce, answer].every((v) => /^0x[0-9a-f]{64}$/.test(v)) && rest.length === 0).toBe(true);
  });

  it('somebody who announces the keys of another person is never paid', async () => {
    const thief = person(BOB, 666n, { announcesKeysOf: 2222n });
    ana = person(ANA, 1111n);
    expect(await ana.learns(BOB, await thief.announceTo(ANA))).toMatchObject({ status: 'pinned', verified: true }); // v2 cannot see it
    const r = await whole(chat(ANA, BOB), ana.device(), thief.device());
    expect([r.said, r.got]).toEqual(['answered', 'refused']);
    expect((await ana.binding(BOB)).verified).toBe(false);
  });

  it('clocks that do not agree still understand each other, up to five minutes each way', async () => {
    for (const ahead of [-(IVSK_POP_LIFE_MS - 1_000), IVSK_POP_LIFE_MS - 1_000]) {
      ana = person(ANA, 1111n); bob = person(BOB, 2222n); bob.clockAhead = ahead;
      await ana.learns(BOB, await bob.announceTo(ANA));
      expect((await whole()).got).toBe('shown');
    }
  });
});

describe('who gets an answer', () => {
  it('nobody learns whose an address is by asking: the question needs the announcement made for them', async () => {
    const c = chat(EVE, BOB);
    const context = popContext(bob.address, BOB, EVE, NET);
    const forAna = parseAnnouncement(await bob.announceTo(ANA));
    const forged = JSON.parse(JSON.stringify(forAna)); forged.proof.recipientInboxId = EVE;
    for (const ann of [forAna, forged]) {
      const { challenge } = makeChallenge(context, clock);
      expect(await bob.device().heard(c.b, EVE, ASK_SIGNAL + JSON.stringify({ ch: challenge, ann }))).toBe('ignored');
    }
    expect(bob.answers).toBe(0);
    expect(c.log).toHaveLength(0);
  });

  it('a question about another address of this person, or for another network, gets nothing', async () => {
    const c = chat(ANA, BOB); await ana.device().ask(c.a, BOB, true);
    const other = person(BOB, 3333n); // the same chat, another account open
    expect(other.address === bob.address).toBe(false);
    expect(await other.device().heard(c.b, ANA, c.log[0].content)).toBe('ignored');
    expect(other.answers).toBe(0);
    bob.net = 'aztec:1:1';
    expect(await bob.device().heard(c.b, ANA, c.log[0].content)).toBe('ignored');
    expect(c.log).toHaveLength(1);
  });

  it('a wallet that is closed keeps the question and answers when it opens, if it is still in time', async () => {
    bob.open = false;
    const r = await whole();
    expect(r.said).toBe('held');
    bob.openWallet();
    await vi.waitFor(() => expect(r.c.log).toHaveLength(2));
    expect(await r.a.heard(r.c.a, BOB, r.c.log[1].content)).toBe('shown');
    expect(bob.listeners.size).toBe(0);

    ana = person(ANA, 1111n); await ana.learns(BOB, await bob.announceTo(ANA)); bob.open = false;
    const late = await whole();
    clock += IVSK_POP_LIFE_MS + 1;
    bob.openWallet(); await new Promise((f) => setTimeout(f, 20));
    expect(late.c.log).toHaveLength(1);
  });

  it('one question gets one answer, and a person five a minute', async () => {
    const { c, b } = await whole();
    expect(await b.heard(c.b, ANA, c.log[0].content)).toBe('ignored');
    const ann = parseAnnouncement(await bob.announceTo(ANA));
    const said: string[] = [];
    for (let i = 0; i < PER_MINUTE + 2; i++) said.push(await b.heard(c.b, ANA, ASK_SIGNAL + JSON.stringify({ ch: makeChallenge(popContext(bob.address, BOB, ANA, NET), clock).challenge, ann })));
    expect(said.filter((s) => s === 'answered')).toHaveLength(PER_MINUTE - 1);
    clock += 60_001;
    expect(await b.heard(c.b, ANA, ASK_SIGNAL + JSON.stringify({ ch: makeChallenge(popContext(bob.address, BOB, ANA, NET), clock).challenge, ann }))).toBe('answered');
  });

  it('what is not a question is nothing: my own messages, broken ones, too long, too far ahead', async () => {
    const c = chat(ANA, BOB); await ana.device().ask(c.a, BOB, true);
    const b = bob.device(); const q = c.log[0].content;
    expect(await b.heard(c.b, BOB, q)).toBe('ignored');
    expect(await b.heard(c.b, BOB, await bob.announceTo(ANA))).toBe('ignored');
    expect(await b.heard(c.b, ANA, ASK_SIGNAL + '{')).toBe('ignored');
    expect(await b.heard(c.b, ANA, ASK_SIGNAL + '{"ch":{},"ann":{}}')).toBe('ignored');
    expect(await b.heard(c.b, ANA, q + ' '.repeat(6_000))).toBe('ignored');
    clock -= IVSK_POP_TTL_MS;
    expect(await b.heard(c.b, ANA, q)).toBe('ignored');
    expect(bob.answers).toBe(0);
  });
});

describe('what counts as an answer', () => {
  it('only the device that asked can use it, once, in time, and from the person it asked', async () => {
    const c = chat(ANA, BOB); const a = ana.device();
    await a.ask(c.a, BOB, true); await bob.device().heard(c.b, ANA, c.log[0].content);
    const said = c.log[1].content;
    expect(await ana.device(memoryPeerBindingStore()).heard(c.a, BOB, said)).toBe('ignored');
    expect(await a.heard(c.a, EVE, said)).toBe('ignored');
    clock += IVSK_POP_LIFE_MS + 1;
    expect(await a.heard(c.a, BOB, said)).toBe('refused');
    expect((await ana.binding(BOB)).viewing).toBe(false);
  });

  it('a wrong answer spends the question: nobody can try many against one', async () => {
    const c = chat(ANA, BOB); const a = ana.device();
    await a.ask(c.a, BOB, true); await bob.device().heard(c.b, ANA, c.log[0].content);
    const [nonce, good] = JSON.parse(c.log[1].content.slice(ANSWER_SIGNAL.length));
    expect(await a.heard(c.a, BOB, ANSWER_SIGNAL + JSON.stringify([nonce, h('guess')]))).toBe('refused');
    expect(await a.heard(c.a, BOB, ANSWER_SIGNAL + JSON.stringify([nonce, good]))).toBe('ignored');
  });

  it('an answer to an older question does not spend the one that is open', async () => {
    const c = chat(ANA, BOB); const a = ana.device(); const b = bob.device();
    await a.ask(c.a, BOB, true); await b.heard(c.b, ANA, c.log[0].content);
    clock += IVSK_POP_LIFE_MS + 1;
    await a.ask(c.a, BOB, true); await b.heard(c.b, ANA, c.log[2].content);
    expect(await a.heard(c.a, BOB, c.log[1].content)).toBe('ignored');
    expect(await a.heard(c.a, BOB, c.log[3].content)).toBe('shown');
  });

  it('it is for one address: with another one saved, before or after, it is asked again', async () => {
    const c = chat(ANA, BOB); const a = ana.device();
    await a.ask(c.a, BOB, true); await bob.device().heard(c.b, ANA, c.log[0].content);
    const moved = person(BOB, 4444n);
    await repinPeerAztecAddress(ana.store, BOB, moved.address); await ana.learns(BOB, await moved.announceTo(ANA));
    expect(await a.heard(c.a, BOB, c.log[1].content)).toBe('ignored');

    ana = person(ANA, 1111n); await ana.learns(BOB, await bob.announceTo(ANA)); await whole();
    expect((await ana.binding(BOB)).verified).toBe(true);
    await repinPeerAztecAddress(ana.store, BOB, moved.address); await ana.learns(BOB, await moved.announceTo(ANA));
    expect(await ana.binding(BOB)).toMatchObject({ address: moved.address, verified: false, viewing: false });
  });

  it('the v2 proof is still checked each time: the third check adds, it never replaces', async () => {
    await whole();
    const kept = JSON.parse((await ana.store.get(`proof:${BOB}`))!);
    kept.proof.signature = '0x' + '11'.repeat(64);
    await ana.store.set(`proof:${BOB}`, JSON.stringify(kept));
    expect(await ana.binding(BOB)).toMatchObject({ verified: false, reason: 'the signature does not verify' });
  });
});

describe('when it asks', () => {
  it('without a payment waiting, once a day; when they have just shared their address, at once', async () => {
    const c = chat(ANA, BOB); const a = ana.device();
    expect(await a.ask(c.a, BOB)).toBe('asked');
    expect(await a.ask(c.a, BOB, true)).toBe('waiting');
    clock += IVSK_POP_LIFE_MS + 1;
    expect(await a.ask(c.a, BOB)).toBe('later');
    expect(await ana.device().ask(c.a, BOB)).toBe('later'); // also after the page is loaded again
    expect(await a.heard(c.a, BOB, await bob.announceTo(ANA))).toBe('noted');
    expect(await a.ask(c.a, BOB)).toBe('asked');
    expect(await a.ask(c.a, BOB)).toBe('waiting');
    clock += JUST_SHARED_MS + IVSK_POP_LIFE_MS;
    expect(await a.ask(c.a, BOB)).toBe('later');
    clock += AGAIN_MS;
    expect(await a.ask(c.a, BOB)).toBe('asked');
  });

  it('when they share it again with a question open, it is asked anew: their device may have lost it', async () => {
    const c = chat(ANA, BOB); const a = ana.device();
    await a.ask(c.a, BOB, true); clock += 1_000;
    await a.heard(c.a, BOB, await bob.announceTo(ANA));
    expect(await a.ask(c.a, BOB)).toBe('asked');
    await bob.device().heard(c.b, ANA, c.log[1].content);
    expect(await a.heard(c.a, BOB, c.log[2].content)).toBe('shown');
  });

  it('two at the same moment send one question, and one that could not be sent is not counted', async () => {
    const c = chat(ANA, BOB); const a = ana.device();
    expect((await Promise.all([a.ask(c.a, BOB, true), a.ask(c.a, BOB, true)])).sort()).toEqual(['asked', 'waiting']);
    expect(c.log).toHaveLength(1);
    const none = { inboxId: ANA, conversations: { getDmByInboxId: async () => undefined } };
    const fresh = ana.device(); clock += AGAIN_MS + 1;
    expect(await fresh.ask(none, BOB)).toBe('no-chat');
    expect(await fresh.ask(c.a, BOB)).toBe('asked');
  });

  it('without a checked address there is nothing to ask', async () => {
    const c = chat(ANA, EVE);
    expect(await ana.device().ask(c.a, EVE, true)).toBe('no-proof');
    expect(await ana.device().ask(c.a, ANA, true)).toBe('no-chat');
  });

  it('a chat that opens hears what was said while it was closed, and answers each question once', async () => {
    const c = chat(ANA, BOB); const a = ana.device(); const b = bob.device();
    c.log.push(...Array.from({ length: 80 }, (_, i) => ({ senderInboxId: i % 2 ? ANA : BOB, content: `hello ${i}` })));
    await a.ask(c.a, BOB, true);
    await b.opened(c.b, ANA); await b.opened(c.b, ANA); await bob.device().opened(c.b, ANA);
    expect(c.log).toHaveLength(82);
    await a.opened(c.a, BOB);
    expect((await ana.binding(BOB)).verified).toBe(true);
  });
});

describe('off, asking, and required', () => {
  it('off, everything is as before: no question, no answer, and the same result word for word', async () => {
    const c = chat(ANA, BOB); await ana.device().ask(c.a, BOB, true);
    vi.stubEnv('NEXT_PUBLIC_G7_IVSK_POP', '');
    expect(await ana.device().ask(c.a, BOB, true)).toBe('off');
    expect(await bob.device().heard(c.b, ANA, c.log[0].content)).toBe('ignored');
    await bob.device().opened(c.b, ANA);
    expect(c.log).toHaveLength(1);
    expect(await ana.binding(BOB)).toEqual({ address: bob.address, verified: true });
  });

  it('asking only: the devices talk and no payment waits', async () => {
    vi.stubEnv('NEXT_PUBLIC_G7_IVSK_POP', 'ask');
    expect(await ana.binding(BOB)).toEqual({ address: bob.address, verified: true, viewing: false });
    expect((await whole()).got).toBe('shown');
    expect(await ana.binding(BOB)).toEqual({ address: bob.address, verified: true, viewing: true });
  });

  it('any other word is off', async () => {
    for (const w of ['true', '1', 'ON', 'yes']) { vi.stubEnv('NEXT_PUBLIC_G7_IVSK_POP', w); expect(await ana.binding(BOB)).toEqual({ address: bob.address, verified: true }); }
  });
});

describe('the payment', () => {
  const pay = (sent: string[]) => sendDirectPrivatePayment({ token: 'USDC', amount: '1', dmPeerInboxId: BOB, selfInboxId: ANA }, {
    nodeInfo: async () => ({ l1ChainId: 11155111 }), binding: (p) => ana.binding(p),
    send: async (_t, _a, to) => { sent.push(to); return { txHash: '0x' + 'ab'.repeat(32) }; },
    config: { network: 'testnet', alphaEnabled: false, agreementCaps: {} } as never, tokenOf: () => ({ address: '0x' + '1'.repeat(64), decimals: 6 }),
  });
  it('is refused by its reason before anything is proven, and goes out after the answer', async () => {
    const sent: string[] = [];
    await expect(pay(sent)).rejects.toThrow(/has not shown yet that it can read/);
    expect(sent).toEqual([]);
    await whole();
    expect((await pay(sent)).payee).toBe(bob.address);
    expect(sent).toEqual([bob.address]);
  });

  it('the form says what is missing in its own line, and how it is solved', () => {
    const base = { who: 'Bob', amount: '5', fingerprintConfirmed: true, ackNeeded: false, acked: true };
    const b = payBlocker({ ...base, payee: { address: '0x1', verified: false, viewing: false } });
    expect(b).toMatchObject({ kind: 'viewing', action: 'ask' }); expect(saysBlocker(b)).toBe(true);
    expect(payBlocker({ ...base, payee: { address: '0x1', verified: true, viewing: false } })).toBeNull();
    expect(payBlocker({ ...base, payee: { address: '0x1', verified: false } })?.kind).toBe('unverified');
  });

  it('is wired: the chat hears, the form asks, and the chat does not load the Aztec code for it', () => {
    const read = (p: string) => fs.readFileSync(p, 'utf8');
    const live = read('components/terminal/LedgerChatV2.tsx');
    expect(live).toContain("hearViewing(client, String(msg.senderInboxId ?? ''), content);");
    expect(live).toContain('viewingTalk.opened(d.inboxId);');
    expect(live).not.toMatch(/from '@\/lib\/aztec\/viewing-talk'/);
    expect(read('components/chat/ZkMoneyModal.tsx')).toContain('new CustomEvent(VIEWING_WANTED_EVENT');
    expect(read('lib/payments/viewing-signals.ts').match(/^import .*$/gm)).toEqual(["import { IVSK_POP_ENABLED } from '@/lib/aztec/ivsk-challenge';"]);
  });
});
