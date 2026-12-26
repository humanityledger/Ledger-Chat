/**
 * F1: post-quantum conversations (lib/crypto/pq-envelope/session.ts) between two inboxes with several
 * installations each, over a simulated MLS bus that authenticates only the sending inbox.
 */
import { describe, expect, it } from 'vitest';
import { createXWing } from '@/lib/crypto/pq-envelope/xwing';
import { encapsulateInternal, keygenInternal, mlKem768 } from '@/lib/crypto/ml-kem/ml-kem-768';
import { SendingChain } from '@/lib/crypto/pq-envelope/envelope';
import {
  PREKEY_TTL_MS,
  SESSION_TTL_MS,
  PqConversation,
  StaleStateError,
  emptyState,
  isPqMessage,
  parsePrekey,
  parseSession,
  type PqState,
  type PqStore,
} from '@/lib/crypto/pq-envelope/session';

const xwing = createXWing({ keygenInternal, encapsulateInternal, decapsulate: mlKem768.decapsulate });
const CONV = 'dm-conversation-0001';
const inst = (c: string) => c.repeat(64).slice(0, 64);
const A = 'inbox-a-00000000';
const B = 'inbox-b-00000000';
const a1 = inst('a1');
const a2 = inst('a2');
const b1 = inst('b1');
const b2 = inst('b2');

class MemStore implements PqStore {
  state: PqState | null = null;
  plain = new Map<string, string>();
  failNextSave = false;
  async load() {
    return this.state ? (JSON.parse(JSON.stringify(this.state)) as PqState) : null;
  }
  async save(_c: string, s: PqState) {
    if (this.failNextSave) {
      this.failNextSave = false;
      throw new Error('disk full');
    }
    if ((this.state?.rev ?? 0) !== s.rev - 1) throw new StaleStateError();
    this.state = JSON.parse(JSON.stringify(s));
  }
  async getPlain(_c: string, id: string) {
    return this.plain.get(id) ?? null;
  }
  async putPlain(_c: string, id: string, t: string) {
    this.plain.set(id, t);
  }
}

interface World {
  roster: Record<string, string[]>;
  clock: { t: number };
  log: Array<{ id: string; content: string; senderInboxId: string }>;
}

function newWorld(roster: Record<string, string[]>): World {
  return { roster, clock: { t: Date.UTC(2026, 11, 17) }, log: [] };
}

function device(w: World, inbox: string, installation: string, store = new MemStore()) {
  const conv = new PqConversation(CONV, {
    xwing,
    store,
    selfInboxId: inbox,
    selfInstallationId: installation,
    members: async () => Object.keys(w.roster),
    installationsOf: async (i) => w.roster[i] ?? [],
    now: () => w.clock.t,
  });
  return { inbox, installation, store, conv };
}
type Device = ReturnType<typeof device>;

let seq = 0;
function post(w: World, from: Device, content: string) {
  const id = `m${++seq}`;
  w.log.push({ id, content, senderInboxId: from.inbox });
  return id;
}

/** Every device reads every message (MLS delivers to all installations, the sender's included). */
async function sync(devices: Device[], w: World) {
  const out = new Map<string, Array<Awaited<ReturnType<PqConversation['open']>>>>();
  for (const d of devices) {
    const seen: Array<Awaited<ReturnType<PqConversation['open']>>> = [];
    for (const m of w.log) seen.push(await d.conv.open(m));
    out.set(d.installation, seen);
  }
  return out;
}

async function enableAll(devices: Device[], w: World) {
  for (const d of devices) {
    const p = await d.conv.prekey();
    if (p) post(w, d, p);
  }
  await sync(devices, w);
}

async function send(d: Device, w: World, text: string) {
  const ses = await d.conv.maybeStartSession();
  if (ses) post(w, d, ses);
  const env = await d.conv.seal(text);
  const id = post(w, d, env);
  await d.conv.rememberSent(id, text);
  return id;
}

const texts = (r: Array<{ kind: string; text?: string }>) => r.filter((x) => x.kind === 'text').map((x) => x.text);

describe('two people, three devices', () => {
  it('starts only when every installation has a prekey, then everyone reads everything', async () => {
    const w = newWorld({ [A]: [a1, a2], [B]: [b1] });
    const [d1, d2, e1] = [device(w, A, a1), device(w, A, a2), device(w, B, b1)];
    expect(await d1.conv.status()).toEqual({ state: 'off' });

    for (const d of [d1, e1]) post(w, d, (await d.conv.prekey())!);
    await sync([d1, d2, e1], w);
    expect(await d1.conv.status()).toEqual({ state: 'waiting', missing: 1 });
    expect(await d1.conv.maybeStartSession()).toBeNull();

    post(w, d2, (await d2.conv.prekey())!);
    await sync([d1, d2, e1], w);
    await send(d1, w, 'hola desde el teléfono');
    await sync([d1, d2, e1], w);
    await send(e1, w, 'respuesta');
    await send(d2, w, 'desde el portátil');
    const seen = await sync([d1, d2, e1], w);

    for (const d of [d1, d2, e1]) {
      expect(texts(seen.get(d.installation)!)).toEqual(['hola desde el teléfono', 'respuesta', 'desde el portátil']);
      expect((await d.conv.status()).state).toBe('active');
    }
    // Nothing of the layer is ever shown as text.
    for (const r of seen.values()) expect(r.every((x) => x.kind === 'text' || x.kind === 'control')).toBe(true);
  });

  it('reads history again after a reload, own messages included', async () => {
    const w = newWorld({ [A]: [a1], [B]: [b1] });
    const d1 = device(w, A, a1);
    const e1 = device(w, B, b1);
    await enableAll([d1, e1], w);
    await send(d1, w, 'uno');
    await sync([d1, e1], w);
    await send(e1, w, 'dos');
    await sync([d1, e1], w);

    const d1b = device(w, A, a1, d1.store);
    const e1b = device(w, B, b1, e1.store);
    const seen = await sync([d1b, e1b], w);
    expect(texts(seen.get(a1)!)).toEqual(['uno', 'dos']);
    expect(texts(seen.get(b1)!)).toEqual(['uno', 'dos']);
    await send(e1b, w, 'tres');
    expect(texts((await sync([d1b], w)).get(a1)!)).toEqual(['uno', 'dos', 'tres']);
  });
});

describe('attacks and failures', () => {
  async function pair() {
    const w = newWorld({ [A]: [a1, a2], [B]: [b1] });
    const ds = [device(w, A, a1), device(w, A, a2), device(w, B, b1)];
    await enableAll(ds, w);
    return { w, d1: ds[0], d2: ds[1], e1: ds[2] };
  }

  it('a member cannot speak as the other member’s device, though both hold the key', async () => {
    const { w, d1, d2, e1 } = await pair();
    await send(d1, w, 'real');
    await sync([d1, d2, e1], w);
    // What e1 holds of d1's session is the chain itself: the most a member could forge with.
    const { epoch, check } = d1.store.state!.send!;
    const link = e1.store.state!.recv[`${epoch}:${A}:${a1}:${check}`];
    const forge = (as: string) => SendingChain.restore({ ck: link.ck, index: link.next }, as, { conversation: CONV, epoch, check }).encrypt(new TextEncoder().encode('falso'));
    expect(await d2.conv.open({ id: `forged-${++seq}`, content: await forge(a1), senderInboxId: B })).toEqual({ kind: 'unavailable', reason: 'wrong-sender' });
    // Nor write on somebody else's session with their own name.
    expect(await d2.conv.open({ id: `forged-${++seq}`, content: await forge(b1), senderInboxId: B })).toEqual({ kind: 'unavailable', reason: 'wrong-sender' });
    expect(await d2.conv.open(w.log.at(-1)!)).toMatchObject({ kind: 'text', text: 'real' });
    // A prekey claiming another inbox's installation is ignored too.
    const before = { ...d1.store.state!.prekeys[`${A}|${a2}`] };
    expect(before.pk).toBeDefined();
    const fake = JSON.parse((await device(w, B, a2, new MemStore()).conv.prekey())!);
    fake.expires = before.expires + 1;
    await d1.conv.open({ id: `fp-${++seq}`, content: JSON.stringify(fake), senderInboxId: B });
    expect(d1.store.state!.prekeys[`${A}|${a2}`]).toEqual(before);
  });

  it('refuses replays, tampering and envelopes for unknown sessions', async () => {
    const { w, d1, d2, e1 } = await pair();
    const id = await send(d1, w, 'una vez');
    await sync([d1, d2, e1], w);
    const env = w.log.find((m) => m.id === id)!.content;
    expect(await e1.conv.open({ id: 'other-id-1', content: env, senderInboxId: A })).toEqual({ kind: 'unavailable', reason: 'replay' });

    const id2 = await send(d1, w, 'dos');
    const e2 = JSON.parse(w.log.find((m) => m.id === id2)!.content);
    const ct = atob(e2.ct);
    e2.ct = btoa(ct.slice(0, -1) + String.fromCharCode(ct.charCodeAt(ct.length - 1) ^ 1));
    expect(await e1.conv.open({ id: 'tampered', content: JSON.stringify(e2), senderInboxId: A })).toEqual({ kind: 'unavailable', reason: 'auth' });
    // The untampered one still opens after the failed attempt (no state changed).
    expect(await e1.conv.open(w.log.find((m) => m.id === id2)!)).toMatchObject({ kind: 'text', text: 'dos' });

    const e3 = JSON.parse(w.log.find((m) => m.id === id2)!.content);
    e3.epoch = 12345;
    expect(await e1.conv.open({ id: 'unknown', content: JSON.stringify(e3), senderInboxId: A })).toEqual({ kind: 'unavailable', reason: 'no-session' });
  });

  it('a session whose wrap was altered gives no key', async () => {
    const w = newWorld({ [A]: [a1], [B]: [b1] });
    const d1 = device(w, A, a1);
    const e1 = device(w, B, b1);
    await enableAll([d1, e1], w);
    const ses = JSON.parse((await d1.conv.maybeStartSession())!);
    const box = atob(ses.wraps[0].box);
    ses.wraps[0].box = btoa(String.fromCharCode(box.charCodeAt(0) ^ 1) + box.slice(1));
    await e1.conv.open({ id: 'bad-session', content: JSON.stringify(ses), senderInboxId: A });
    expect(Object.keys(e1.store.state!.sessions)).toEqual([]);
  });

  it('never sends an index twice when saving fails', async () => {
    const w = newWorld({ [A]: [a1], [B]: [b1] });
    const d1 = device(w, A, a1);
    const e1 = device(w, B, b1);
    await enableAll([d1, e1], w);
    post(w, d1, (await d1.conv.maybeStartSession())!);
    await d1.conv.seal('primero');
    d1.store.failNextSave = true;
    await expect(d1.conv.seal('no se envía')).rejects.toThrow('disk full');
    const next = JSON.parse(await d1.conv.seal('segundo'));
    expect(next.i).toBe(2);
  });

  it('a device that has not announced the layer blocks it (no raw envelope reaches an old app)', async () => {
    const w = newWorld({ [A]: [a1], [B]: [b1, b2] });
    const d1 = device(w, A, a1);
    const e1 = device(w, B, b1);
    await enableAll([d1, e1], w);
    expect(await d1.conv.maybeStartSession()).toBeNull();
    await expect(d1.conv.seal('x')).rejects.toThrow();
    expect(await d1.conv.status()).toEqual({ state: 'waiting', missing: 1 });
  });

  it('a new device joins: a new session covers it; it cannot read what came before', async () => {
    const w = newWorld({ [A]: [a1], [B]: [b1] });
    const d1 = device(w, A, a1);
    const e1 = device(w, B, b1);
    await enableAll([d1, e1], w);
    await send(d1, w, 'antes');
    await sync([d1, e1], w);

    w.roster[B] = [b1, b2];
    const e2 = device(w, B, b2);
    expect((await d1.conv.status()).state).toBe('waiting');
    post(w, e2, (await e2.conv.prekey())!);
    await sync([d1, e1, e2], w);
    await send(d1, w, 'después');
    const seen = await sync([d1, e1, e2], w);
    expect(texts(seen.get(b1)!)).toEqual(['antes', 'después']);
    expect(texts(seen.get(b2)!)).toEqual(['después']);
    expect(seen.get(b2)!.some((r) => r.kind === 'unavailable' && r.reason === 'no-session')).toBe(true);
  });

  it('rotates prekeys and sessions after a week', async () => {
    const w = newWorld({ [A]: [a1], [B]: [b1] });
    const d1 = device(w, A, a1);
    const e1 = device(w, B, b1);
    await enableAll([d1, e1], w);
    await send(d1, w, 'semana 1');
    const first = d1.store.state!.send!.epoch;
    w.clock.t += PREKEY_TTL_MS - 3600_000;
    await enableAll([d1, e1], w);
    w.clock.t += SESSION_TTL_MS - 2 * 3600_000;
    await send(d1, w, 'semana 2');
    expect(d1.store.state!.send!.epoch).not.toBe(first);
    expect(texts((await sync([e1], w)).get(b1)!)).toEqual(['semana 1', 'semana 2']);
  });

  it('warns about a plain message once the peer has used the layer', async () => {
    const w = newWorld({ [A]: [a1], [B]: [b1] });
    const d1 = device(w, A, a1);
    const e1 = device(w, B, b1);
    expect(await d1.conv.open({ id: 'p0', content: 'hola', senderInboxId: B })).toEqual({ kind: 'plain', text: 'hola', warn: false });
    await enableAll([d1, e1], w);
    expect(await d1.conv.open({ id: 'p1', content: 'sin capa', senderInboxId: B })).toEqual({ kind: 'plain', text: 'sin capa', warn: true });
    expect(await d1.conv.open({ id: 'p2', content: 'mío', senderInboxId: A })).toEqual({ kind: 'plain', text: 'mío', warn: false });
  });
});

describe('wire formats', () => {
  it('recognises the three types and nothing else', () => {
    expect(isPqMessage('{"type":"hl.pq","version":1}')).toBe(true);
    expect(isPqMessage('{"type":"hl.pq_prekey"}')).toBe(true);
    expect(isPqMessage('{"type":"hl.pq_session"}')).toBe(true);
    expect(isPqMessage('{"type":"hl.payment"}')).toBe(false);
    expect(isPqMessage('hola')).toBe(false);
    expect(isPqMessage(42)).toBe(false);
  });

  it('refuses extra keys, prototype keys, wrong sizes and duplicates', async () => {
    const d = device(newWorld({ [A]: [a1] }), A, a1);
    const p = JSON.parse((await d.conv.prekey())!);
    expect(parsePrekey(JSON.stringify(p))).not.toBeNull();
    expect(parsePrekey(JSON.stringify({ ...p, extra: 1 }))).toBeNull();
    expect(parsePrekey(JSON.stringify(p).replace('"expires"', '"__proto__":{},"expires"'))).toBeNull();
    expect(parsePrekey(JSON.stringify({ ...p, pk: btoa('short') }))).toBeNull();
    const ct = btoa(String.fromCharCode(...new Uint8Array(1120)));
    const box = btoa(String.fromCharCode(...new Uint8Array(48)));
    const ok = { type: 'hl.pq_session', version: 2, from: a1, epoch: 7, check: btoa('c'.repeat(32)), wraps: [{ to: b1, ct, box }] };
    expect(parseSession(JSON.stringify(ok))).not.toBeNull();
    expect(parseSession(JSON.stringify({ ...ok, wraps: [ok.wraps[0], ok.wraps[0]] }))).toBeNull();
    expect(parseSession(JSON.stringify({ ...ok, wraps: [] }))).toBeNull();
    expect(parseSession(JSON.stringify({ ...ok, epoch: 0 }))).toBeNull();
    expect(emptyState().enabled).toBe(false);
  });
});
