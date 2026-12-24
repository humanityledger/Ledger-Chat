/** Several people, each with their phones, talking through a network that only carries messages (docs/design/SAME_PERSON.md). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT, exportJWK, generateKeyPair, type JWK } from 'jose';
import { ed25519 } from '@noble/curves/ed25519';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { KNOWN_FOR_MS, SIGNAL, WAIT_MS, pack, signedText } from '@/lib/same-person/core';
import { answerFor, approvedIn, checkPeer, confirmPeer, hear, lastStatus, linkPassport, myDevices, noteApproved, samePersonOn, setCurrent, shareWith, usePassportChecker } from '@/lib/same-person/service';
import { checkDocument } from '@/lib/same-person/document-check';
import { signStatement, signTicket, ticketIsOf } from '@/lib/same-person/document';

const DAY = 86_400_000;
class Net {
  now = 1_800_000_000_000;
  inboxes = new Map<string, { ids: Map<string, number> }>();
  chats = new Map<string, { id: string; who: [string, string]; said: { senderInboxId: string; content: string; sentAtNs: bigint }[] }>();
  chat(a: string, b: string) {
    const id = [a, b].sort().join('~');
    if (!this.chats.has(id)) this.chats.set(id, { id, who: [a, b], said: [] });
    return this.chats.get(id)!;
  }
}
class Phone {
  readonly key = ed25519.utils.randomPrivateKey();
  readonly id = bytesToHex(ed25519.getPublicKey(this.key));
  readonly disk = new Map<string, string>();
  readonly client: any;
  /** What arrived while the application was closed. */
  constructor(readonly net: Net, readonly inbox: string, readonly address: string) {
    if (!net.inboxes.has(inbox)) net.inboxes.set(inbox, { ids: new Map() });
    net.inboxes.get(inbox)!.ids.set(this.id, net.now);
    const dm = (c: ReturnType<Net['chat']>) => ({
      id: c.id, sync: async () => {},
      send: async (content: string) => { if (net.inboxes.get(inbox)!.ids.has(this.id)) c.said.push({ senderInboxId: inbox, content, sentAtNs: BigInt(net.now) * 1_000_000n }); },
      messages: async ({ limit, sentAfterNs = 0n }: { limit: bigint; sentAfterNs?: bigint }) => c.said.filter((m) => m.sentAtNs > sentAfterNs).slice(-Number(limit)).reverse(),
    });
    this.client = {
      inboxId: inbox, installationId: this.id,
      signWithInstallationKey: async (t: string) => ed25519.sign(utf8ToBytes(t), this.key),
      verifySignedWithPublicKey: async (t: string, s: Uint8Array, k: Uint8Array) => { try { return ed25519.verify(s, utf8ToBytes(t), k); } catch { return false; } },
      preferences: { inboxState: async () => ({ installations: [...net.inboxes.get(inbox)!.ids].map(([id, at]) => ({ id, clientTimestampNs: BigInt(at) * 1_000_000n })) }) },
      conversations: {
        getDmByInboxId: async (o: string) => (net.chats.has([inbox, o].sort().join('~')) ? dm(net.chat(inbox, o)) : undefined),
        listDms: async () => [...net.chats.values()].filter((c) => c.who.includes(inbox)).map(dm),
      },
      revokeInstallations: vi.fn(async (ids: Uint8Array[]) => { for (const i of ids) net.inboxes.get(inbox)!.ids.delete(bytesToHex(i)); }),
    };
  }
  /** Everything runs as on this phone: its own disk. */
  async do<T>(f: (c: any) => Promise<T>): Promise<T> {
    vi.setSystemTime(this.net.now);
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => this.disk.get(k) ?? null, setItem: (k: string, v: string) => { this.disk.set(k, v); } }, dispatchEvent: () => true });
    return f(this.client);
  }
  open(o: { inbox: string; address: string; name?: string }) {
    return this.do(async (c) => {
      await shareWith(c, this.address, o.inbox);
      return checkPeer(c, this.address, o.address, { inboxId: o.inbox, ids: [...this.net.inboxes.get(o.inbox)!.ids.keys()] }, (a) => NAMES[a] ?? a, null, this.net.now);
    });
  }
  say(o: { inbox: string }, text: string) { return this.do(async (c) => (await c.conversations.getDmByInboxId(o.inbox)).send(text)); }
  /** Delivers to this phone the hidden messages of all of its chats. */
  listen() { return this.do(async (c) => { for (const chat of this.net.chats.values()) if (chat.who.includes(this.inbox)) for (const m of [...chat.said]) await hear(c, this.address, m.senderInboxId, m.content); }); }
  mine() { return this.do((c) => myDevices(c, this.address, this.net.now)); }
}
const person = (n: number) => ({ inbox: String(n).repeat(64), address: '0x' + String(n).repeat(40) });
const ANA = person(1), BRUNO = person(2), CARLA = person(3), DARIO = person(4);
const NAMES: Record<string, string> = { [ANA.address]: 'Ana', [BRUNO.address]: 'Bruno', [CARLA.address]: 'Carla', [DARIO.address]: 'Darío' };

let net: Net, ana: Phone, bruno: Phone, carla: Phone, dario: Phone;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  net = new Net();
  ana = new Phone(net, ANA.inbox, ANA.address); bruno = new Phone(net, BRUNO.inbox, BRUNO.address); carla = new Phone(net, CARLA.inbox, CARLA.address); dario = new Phone(net, DARIO.inbox, DARIO.address);
  for (const [a, b] of [[ANA, BRUNO], [ANA, CARLA], [ANA, DARIO], [DARIO, BRUNO], [DARIO, CARLA]]) net.chat(a.inbox, b.inbox);
  for (const [p, q] of [[ana, BRUNO], [ana, CARLA], [ana, DARIO], [bruno, ANA], [carla, ANA], [dario, ANA], [dario, BRUNO], [dario, CARLA]] as const) { await p.say(q, 'hola'); }
  for (const p of [ana, bruno, carla, dario]) await p.mine();
  for (const [p, q] of [[bruno, ANA], [carla, ANA], [dario, ANA], [dario, BRUNO], [dario, CARLA]] as const) expect(await p.open(q)).toMatchObject({ state: 'same' });
  net.now += KNOWN_FOR_MS + DAY;
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const hidden = () => [...net.chats.values()].flatMap((c) => c.said.filter((m) => m.content.startsWith(SIGNAL)));

describe('Ana buys a phone and keeps the old one', () => {
  it('the old one asks; with a yes, every contact sees the same person, and a no is not needed', async () => {
    const next = new Phone(net, ANA.inbox, ANA.address);
    expect(await bruno.open(ANA)).toMatchObject({ state: 'unconfirmed' });
    expect((await next.mine()).self).toMatchObject({ by: null, contacts: 0, others: 1 });
    const { asks } = await ana.mine();
    expect(asks.map((a) => a.id)).toEqual([next.id]);
    await ana.do((c) => answerFor(c, ANA.address, next.id, true));
    expect((await ana.mine()).asks).toEqual([]);
    expect(await bruno.open(ANA)).toMatchObject({ state: 'same', last: { how: 'device' } });
    expect(await dario.open(ANA)).toMatchObject({ state: 'same', last: { how: 'device' } });
    await next.listen();
    expect((await next.mine()).self).toMatchObject({ by: 'device' });
    // One hidden message per chat, and not again when a chat is opened.
    expect(hidden()).toHaveLength(3);
    await ana.open(BRUNO); await ana.open(BRUNO);
    expect(hidden()).toHaveLength(3);
  });

  it('several things asking at once say it once per chat', async () => {
    const next = new Phone(net, ANA.inbox, ANA.address);
    await ana.mine();
    await ana.do((c) => answerFor(c, ANA.address, next.id, true));
    expect(hidden()).toHaveLength(3);
    // Bruno's chat has not been told yet, and is opened and redrawn a few times while the yes goes out.
    const all = JSON.parse(ana.disk.get('hl.same-person.v1')!); all[ANA.address].mine.sent = {}; ana.disk.set('hl.same-person.v1', JSON.stringify(all));
    await ana.do((c) => Promise.all(Array.from({ length: 5 }, () => shareWith(c, ANA.address, BRUNO.inbox))));
    expect(hidden()).toHaveLength(4);
  });

  it('a third phone, approved from the second, is followed too, and a second old device does not ask again', async () => {
    const tablet = new Phone(net, ANA.inbox, ANA.address);
    expect((await ana.mine()).asks).toHaveLength(1);
    await ana.do((c) => answerFor(c, ANA.address, tablet.id, true));
    await tablet.mine();
    const next = new Phone(net, ANA.inbox, ANA.address);
    await tablet.do((c) => answerFor(c, ANA.address, next.id, true));
    expect(await bruno.open(ANA)).toMatchObject({ state: 'same' });
    expect((await ana.mine()).asks).toEqual([]);
  });

  it('a computer she let in from the phone, signing with Face ID, needs no second question', async () => {
    const pc = new Phone(net, ANA.inbox, ANA.address);
    const text = `XMTP : Authenticate to inbox\n\nInbox ID: ${ANA.inbox}\nCurrent time: 2026-12-23T19:31:48Z\n\n- Grant messaging access to app\n (ID: ${pc.id})\n\nFor more info: https://xmtp.org/signatures`;
    expect(approvedIn(text)).toEqual([pc.id]);
    expect(approvedIn(text.replace('XMTP', 'Other'))).toEqual([]);
    await ana.do(async () => noteApproved(ANA.address, text));
    expect((await ana.mine()).asks).toEqual([]);
    expect(await bruno.open(ANA)).toMatchObject({ state: 'same', last: { how: 'device' } });
  });
});

describe('Ana loses everything', () => {
  it('Bruno and Carla check it is her, and after the wait Darío, who knows both, sees who said it', async () => {
    net.inboxes.get(ANA.inbox)!.ids.clear();
    const next = new Phone(net, ANA.inbox, ANA.address);
    new Phone(net, ANA.inbox, ANA.address); // a second new device, so that she has another
    await next.mine();
    for (const p of [bruno, carla]) {
      expect(await p.open(ANA)).toMatchObject({ state: 'unconfirmed' });
      expect(await p.do((c) => confirmPeer(c, p.address, ANA.address))).toMatchObject({ state: 'same', last: { how: 'me' } });
    }
    await next.listen();
    expect((await next.mine()).self).toMatchObject({ by: 'contacts', contacts: 2 });
    const seen = await dario.open(ANA);
    expect(seen).toMatchObject({ state: 'waiting', by: ['Bruno', 'Carla'], until: net.now + WAIT_MS });
    net.now += WAIT_MS;
    expect(await dario.open(ANA)).toMatchObject({ state: 'same', last: { how: 'contacts', by: ['Bruno', 'Carla'] } });
    // What Darío received does not name them: he recognised them.
    const got = net.chat(ANA.inbox, DARIO.inbox).said.filter((m) => m.content.startsWith(SIGNAL)).map((m) => m.content).join();
    expect(got).toContain('closed');
    expect(got).not.toContain(BRUNO.inbox);
    expect(got).not.toContain(bruno.id);
  });

  it('what they said while her application was closed is read when it opens', async () => {
    net.inboxes.get(ANA.inbox)!.ids.clear();
    const next = new Phone(net, ANA.inbox, ANA.address);
    new Phone(net, ANA.inbox, ANA.address);
    await next.mine();
    for (const p of [bruno, carla]) { await p.open(ANA); await p.do((c) => confirmPeer(c, p.address, ANA.address)); }
    expect((await next.mine()).self).toMatchObject({ by: 'contacts', contacts: 2 });
    await new Promise((go) => setImmediate(go));
    await next.open(DARIO);
    expect(await dario.open(ANA)).toMatchObject({ state: 'waiting', by: ['Bruno', 'Carla'] });
  });

  it('confirming in silence tells nobody', async () => {
    net.inboxes.get(ANA.inbox)!.ids.clear();
    new Phone(net, ANA.inbox, ANA.address);
    await bruno.open(ANA);
    await bruno.do((c) => confirmPeer(c, BRUNO.address, ANA.address, false));
    expect(hidden()).toEqual([]);
  });
});

describe('a thief with the key of Ana’s wallet', () => {
  it('adds a phone: everybody is warned, the thief’s own yes is worth nothing, and Ana throws it out', async () => {
    const bad = new Phone(net, ANA.inbox, ANA.address);
    await bad.do((c) => answerFor(c, ANA.address, bad.id, true));
    expect(await bruno.open(ANA)).toMatchObject({ state: 'unconfirmed' });
    expect(await bruno.do(async () => lastStatus(BRUNO.address, ANA.address)?.state)).toBe('unconfirmed'); // what stops a payment
    await ana.do((c) => answerFor(c, ANA.address, bad.id, false));
    expect(ana.client.revokeInstallations).toHaveBeenCalledOnce();
    expect(await bruno.open(ANA)).toMatchObject({ state: 'same' });
  });

  it('if she cannot remove it, her contacts are told all the same, and two friends deceived do not change it', async () => {
    const bad = new Phone(net, ANA.inbox, ANA.address);
    ana.client.revokeInstallations.mockRejectedValueOnce(new Error('rejected'));
    await expect(ana.do((c) => answerFor(c, ANA.address, bad.id, false))).rejects.toThrow();
    for (const p of [bruno, carla]) { await p.open(ANA); expect(await p.open(ANA)).toMatchObject({ state: 'denied' }); await p.do((c) => confirmPeer(c, p.address, ANA.address)); }
    await bad.listen();
    net.now += WAIT_MS * 3;
    expect(await dario.open(ANA)).toMatchObject({ state: 'denied' });
  });

  it('two accounts of the thief that Darío has never written to do not count as friends', async () => {
    const [e, f] = [person(5), person(6)], pe = new Phone(net, e.inbox, e.address), pf = new Phone(net, f.inbox, f.address);
    for (const x of [e, f]) { net.chat(x.inbox, DARIO.inbox); net.chat(x.inbox, ANA.inbox); }
    for (const p of [pe, pf]) await p.say(DARIO, 'hola, soy nuevo');
    for (const x of [e, f]) await dario.open(x);
    net.now += KNOWN_FOR_MS * 2;
    net.inboxes.get(ANA.inbox)!.ids.clear();
    const bad = new Phone(net, ANA.inbox, ANA.address);
    await bad.mine();
    for (const p of [pe, pf]) { p.disk.clear(); await p.do(async (c) => { await checkPeer(c, p.address, ANA.address, { inboxId: ANA.inbox, ids: [ana.id] }, String, null, net.now); await checkPeer(c, p.address, ANA.address, { inboxId: ANA.inbox, ids: [bad.id] }, String, null, net.now); await confirmPeer(c, p.address, ANA.address); }); }
    await bad.listen();
    await dario.open(ANA);
    net.now += WAIT_MS;
    expect(await dario.open(ANA)).toMatchObject({ state: 'unconfirmed' });
  });

  it('one friend cannot pass for two: what a contact says counts only from their own chat', async () => {
    new Phone(net, ANA.inbox, ANA.address);
    const next = new Phone(net, ANA.inbox, ANA.address);
    await next.mine();
    const word = { k: 'contact' as const, inbox: ANA.inbox, id: next.id, from: CARLA.inbox, by: bruno.id, at: net.now };
    await bruno.say(ANA, pack([{ ...word, sig: bytesToHex(ed25519.sign(utf8ToBytes(signedText(word)), bruno.key)) }]));
    await bruno.open(ANA);
    await bruno.do((c) => confirmPeer(c, BRUNO.address, ANA.address));
    await next.listen();
    expect((await next.mine()).self).toMatchObject({ by: null, contacts: 1 });
  });

  it('nobody can speak for someone else’s devices by writing in another chat', async () => {
    const next = new Phone(net, ANA.inbox, ANA.address);
    await bruno.open(ANA); // sees it
    // Bruno repeats to Ana, as if it were hers, a sentence of his own.
    await bruno.do((c) => answerFor(c, BRUNO.address, next.id, true));
    await ana.listen();
    expect((await ana.mine()).asks.map((a) => a.id)).toEqual([next.id]);
    expect(await dario.open(ANA)).toMatchObject({ state: 'unconfirmed' });
  });
});

describe('the same passport, checked on each contact’s phone', () => {
  /** What ZKPassport's verifier would say of each stored proof: the inbox and device it binds, and the document. */
  const proofs = new Map<string, { inbox: string; id: string; doc: string }>();
  let n = 0;
  const prove = (p: Phone, doc: string, bindsTo = p.id) => p.do(async (c) => {
    setCurrent(c, p.address);
    await linkPassport({ v: 1, domain: 'ledgerchat.org', proofs: [], queryResult: {} }, async () => {
      const contentDigest = (++n).toString(16).padStart(64, '0');
      proofs.set(contentDigest, { inbox: p.inbox, id: bindsTo, doc });
      return { url: `/api/chat/attachments/${'f'.repeat(32)}`, contentDigest, secret: 'b'.repeat(64), salt: 'c'.repeat(64), nonce: 'd'.repeat(24), contentLength: 9000 };
    });
  });
  const checks: string[] = [];
  beforeEach(() => {
    proofs.clear(); checks.length = 0;
    usePassportChecker(async (s) => { checks.push(s.att.contentDigest); const p = proofs.get(s.att.contentDigest); return p && p.inbox === s.inbox && p.id === s.id ? p.doc : null; });
  });

  it('Ana links her passport, loses her phone, proves it again on the new one: everybody sees her at once', async () => {
    await prove(ana, 'doc-ana');
    for (const p of [bruno, carla]) { await p.listen(); expect(await p.open(ANA)).toMatchObject({ state: 'same' }); }
    // Darío had the application closed: he will only read his copy of the chat, later.
    expect(checks).toEqual([]); // nothing is downloaded while nothing is in doubt
    net.inboxes.get(ANA.inbox)!.ids.clear();
    const next = new Phone(net, ANA.inbox, ANA.address), laptop = new Phone(net, ANA.inbox, ANA.address);
    await next.mine();
    await prove(next, 'doc-ana');
    expect((await next.mine()).self).toMatchObject({ by: 'passport' });
    // And the laptop, from the new phone: once the phone is recognised, what it says counts.
    await next.do((c) => answerFor(c, ANA.address, laptop.id, true));
    for (const p of [bruno, carla, dario]) expect(await p.open(ANA)).toMatchObject({ state: 'same', last: { how: 'passport' } });
    // Even Darío, who never had the app open while Ana linked it: it was in his copy of the chat.
    expect(checks.length).toBe(6); // each contact: the new proof and the old one, once
  });

  it('a thief with her account and another passport is not her; with her old proof, it does not bind his device', async () => {
    await prove(ana, 'doc-ana');
    await bruno.open(ANA);
    net.inboxes.get(ANA.inbox)!.ids.clear();
    const bad = new Phone(net, ANA.inbox, ANA.address);
    await bad.mine();
    await prove(bad, 'doc-thief');
    expect(await bruno.open(ANA)).toMatchObject({ state: 'unconfirmed', otherDoc: true });
    // Ana's own proof, repeated as if it spoke for the thief's device: the proof binds her old phone.
    const real = [...proofs.entries()].find(([, v]) => v.doc === 'doc-ana')![0];
    await bad.say(BRUNO, pack([{ k: 'passport', inbox: ANA.inbox, id: bad.id, att: { url: `/api/chat/attachments/${'f'.repeat(32)}`, contentDigest: real, secret: 'b'.repeat(64), salt: 'c'.repeat(64), nonce: 'd'.repeat(24), contentLength: 9000 } }]));
    expect(await bruno.open(ANA)).toMatchObject({ state: 'unconfirmed' });
  });

  it('a proof sent by someone else, about Ana, is not remembered', async () => {
    await dario.say(BRUNO, pack([{ k: 'passport', inbox: ANA.inbox, id: ana.id, att: { url: `/api/chat/attachments/${'f'.repeat(32)}`, contentDigest: '9'.repeat(64), secret: 'b'.repeat(64), salt: 'c'.repeat(64), nonce: 'd'.repeat(24), contentLength: 9000 } }]));
    await bruno.listen();
    await bruno.open(ANA); await bruno.open(DARIO);
    const kept = JSON.parse(bruno.disk.get('hl.same-person.v1') ?? '{}');
    expect(kept[BRUNO.address]?.people?.[ANA.address]?.anchors ?? []).toEqual([]);
    expect(kept[BRUNO.address]?.people?.[DARIO.address]?.anchors ?? []).toEqual([]);
  });
});

describe('the document', () => {
  it('speaks for one account, one device and one server, and for a time', async () => {
    const a = await generateKeyPair('ES256', { extractable: true }), b = await generateKeyPair('ES256', { extractable: true });
    const priv = { ...(await exportJWK(a.privateKey)), kid: 'k1' } as JWK & { kid: string };
    const set = { keys: [{ ...(await exportJWK(a.publicKey)), kid: 'k1', alg: 'ES256' }] }, dev = 'a'.repeat(64);
    const token = await signStatement(ANA.address, dev, { privateJwk: priv });
    expect(await checkDocument(token, dev, ANA.address, set)).toBe(true);
    expect(await checkDocument(token, 'b'.repeat(64), ANA.address, set)).toBe(false);
    expect(await checkDocument(token, dev, BRUNO.address, set)).toBe(false);
    expect(await checkDocument(token, dev, ANA.address, set, Date.now() + 60 * DAY)).toBe(false);
    expect(await checkDocument(token, dev, ANA.address, { keys: [{ ...(await exportJWK(b.publicKey)), kid: 'k1', alg: 'ES256' }] })).toBe(false);
    // The credential of our XMTP backend, signed with the same key, is not a statement about anybody.
    const other = await new SignJWT({ device: dev, how: 'document' }).setProtectedHeader({ alg: 'ES256', kid: 'k1' }).setIssuer('https://ledgerchat.org').setAudience('xmtp-backend').setSubject(ANA.address).setIssuedAt().setExpirationTime('10m').sign(a.privateKey);
    expect(await checkDocument(other, dev, ANA.address, set)).toBe(false);
  });
  it('the ticket is of one account, and lasts half an hour', async () => {
    vi.stubEnv('JWT_SECRET', 'x'.repeat(40));
    const t = await signTicket(ANA.address);
    expect(await ticketIsOf(t, ANA.address)).toBe(true);
    expect(await ticketIsOf(t, BRUNO.address)).toBe(false);
    expect(await ticketIsOf(t, ANA.address, Date.now() + 31 * 60_000)).toBe(false);
    expect(await ticketIsOf('x', ANA.address)).toBe(false);
    vi.unstubAllEnvs();
  });
});

describe('the switch', () => {
  it('is on, and goes off with one word', () => { expect([undefined, '', 'on', 'off', '0', 'false'].map((v) => samePersonOn(v))).toEqual([true, true, true, false, false, false]); });
});
