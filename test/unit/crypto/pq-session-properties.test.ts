/**
 * The post-quantum conversation as a state machine (lib/crypto/pq-envelope/session.ts): random orders of
 * turning on, writing, losing what was sent, delivering twice or late, reloading, a full disk and time
 * going by, over two people with two devices each. fast-check prints the seed and the shortest run that fails.
 *
 * What must hold in every run:
 *   · a text is read as its author wrote it, or not at all;
 *   · one key never seals two messages (epoch, device and index are never repeated);
 *   · nothing that arrives makes open() throw;
 *   · when everything that left has arrived, whoever a message was sealed for reads it.
 * One thing is taken for granted: a phone that is in use for a week receives what is waiting for it. One that
 * is off all that time is not in use, and reads it when it comes back.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createXWing } from '@/lib/crypto/pq-envelope/xwing';
import { encapsulateInternal, keygenInternal, mlKem768 } from '@/lib/crypto/ml-kem/ml-kem-768';
import { parseEnvelope } from '@/lib/crypto/pq-envelope/envelope';
import {
  MAX_SESSIONS,
  PREKEY_MAX_AHEAD_MS,
  PREKEY_TTL_MS,
  PREKEY_TYPE,
  SESSION_TYPE,
  PqConversation,
  StaleStateError,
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
const ROSTER: Record<string, string[]> = { [A]: [inst('a1'), inst('a2')], [B]: [inst('b1'), inst('b2')] };
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64');

class MemStore implements PqStore {
  state: string | null = null;
  plain = new Map<string, string>();
  failNextSave = false;
  failNextPlain = false;
  async load() { return this.state ? (JSON.parse(this.state) as PqState) : null; }
  async save(_c: string, s: PqState) {
    if (this.failNextSave) { this.failNextSave = false; throw new Error('disk full'); }
    if ((this.state ? (JSON.parse(this.state) as PqState).rev : 0) !== s.rev - 1) throw new StaleStateError();
    this.state = JSON.stringify(s);
  }
  async getPlain(_c: string, id: string) { return this.plain.get(id) ?? null; }
  async putPlain(_c: string, id: string, t: string) {
    if (this.failNextPlain) { this.failNextPlain = false; throw new Error('disk full'); }
    this.plain.set(id, t);
  }
  async dropPlain(_c: string, id: string) { this.plain.delete(id); }
}

interface Posted { id: string; content: string; senderInboxId: string }
class Phone {
  store = new MemStore();
  conv: PqConversation;
  constructor(readonly inbox: string, readonly installation: string, private readonly clock: { t: number }, private readonly roster = ROSTER) { this.conv = this.make(); }
  private make() {
    return new PqConversation(CONV, {
      xwing, store: this.store, selfInboxId: this.inbox, selfInstallationId: this.installation,
      members: async () => Object.keys(this.roster), installationsOf: async (i) => this.roster[i] ?? [], now: () => this.clock.t,
    });
  }
  reload() { this.conv = this.make(); }
}

const newWorld = () => {
  const clock = { t: Date.UTC(2026, 11, 26) };
  return { clock, phones: Object.entries(ROSTER).flatMap(([inbox, ids]) => ids.map((i) => new Phone(inbox, i, clock))), log: [] as Posted[] };
};

type Step =
  | { do: 'on' | 'reload' | 'full' | 'full-text'; who: number }
  | { do: 'say'; who: number; lost: 'nothing' | 'before' | 'after' }
  | { do: 'read'; who: number; from: number; many: number }
  | { do: 'wait'; hours: number };

const who = fc.integer({ min: 0, max: 3 });
const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 2, arbitrary: fc.record({ do: fc.constant('on' as const), who }) },
  { weight: 6, arbitrary: fc.record({ do: fc.constant('say' as const), who, lost: fc.constantFrom('nothing' as const, 'nothing' as const, 'nothing' as const, 'before' as const, 'after' as const) }) },
  { weight: 6, arbitrary: fc.record({ do: fc.constant('read' as const), who, from: fc.nat(40), many: fc.integer({ min: 1, max: 12 }) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constantFrom('reload' as const, 'full' as const, 'full-text' as const), who }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('wait' as const), hours: fc.integer({ min: 1, max: 200 }) }) },
);

describe('any order of events', () => {
  it('reads what was written, never twice with one key, and catches up when everything arrives', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 10, maxLength: 60 }), async (steps) => {
        const w = newWorld();
        const said = new Map<string, { text: string; inbox: string; readers: string[] }>();
        const used = new Set<string>();
        let n = 0;
        const put = (p: Phone, content: string) => { const id = `m${++n}`; w.log.push({ id, content, senderInboxId: p.inbox }); return id; };
        const read = async (p: Phone, m: Posted) => {
          const r = await p.conv.open(m);
          if (r.kind === 'text') {
            expect(said.get(m.id)?.text).toBe(r.text);
            expect(said.get(m.id)?.inbox).toBe(m.senderInboxId);
          }
          return r;
        };
        // Everyone on to begin with, so that most runs get past the greeting; what follows is random.
        for (const p of w.phones) put(p, (await p.conv.prekey())!);
        for (const m of [...w.log]) for (const p of w.phones) await read(p, m);
        for (const p of w.phones) for (const m of w.log) if (m.senderInboxId === p.inbox) await p.conv.posted(m.content);

        const inUse = new Set<Phone>();
        for (const s of steps) {
          if (s.do === 'wait') {
            for (const p of inUse) { p.store.failNextSave = p.store.failNextPlain = false; p.reload(); for (const m of w.log) await read(p, m); }
            inUse.clear();
            w.clock.t += s.hours * 3600_000;
            continue;
          }
          const p = w.phones[s.who];
          inUse.add(p);
          if (s.do === 'reload') p.reload();
          else if (s.do === 'full') p.store.failNextSave = true;
          else if (s.do === 'full-text') p.store.failNextPlain = true;
          else if (s.do === 'read') { for (const m of w.log.slice(s.from, s.from + s.many)) await read(p, m).catch((e) => { if (!/disk full/.test(String(e))) throw e; p.reload(); }); }
          else if (s.do === 'on') { const k = await p.conv.prekey().catch(() => { p.reload(); return null; }); if (k) { put(p, k); await p.conv.posted(k).catch(() => p.reload()); } }
          else {
            // What lib/xmtp/client.ts does: the prekey and the session first, each one told once it left.
            const text = `t${n}·${s.who}`;
            try {
              for (const next of [() => p.conv.prekey(), () => p.conv.maybeStartSession()]) {
                const pre = await next();
                if (!pre) continue;
                if (s.lost === 'before') throw new Error('network cut');
                put(p, pre);
                if (s.lost === 'after') throw new Error('network cut');
                await p.conv.posted(pre);
              }
              if (!(await p.conv.active())) continue;
              const env = await p.conv.seal(text);
              const e = parseEnvelope(env)!;
              const slot = `${e.epoch}:${e.from}:${e.i}`;
              expect(used.has(slot)).toBe(false);
              used.add(slot);
              const st = JSON.parse(p.store.state!) as PqState;
              said.set(put(p, env), { text, inbox: p.inbox, readers: st.sessions[`${e.epoch}:${p.inbox}:${p.installation}:${e.check}`].covers });
            } catch (e) {
              if (!/network cut|disk full/.test(String(e))) throw e;
              p.reload();
            }
          }
        }

        // Everything that left arrives, in order, on every device.
        for (const p of w.phones) {
          p.store.failNextSave = p.store.failNextPlain = false;
          p.reload();
          const seen = new Map<string, string>();
          for (let round = 0; round < 2; round++) for (const m of w.log) { const r = await read(p, m); seen.set(m.id, r.kind === 'text' ? r.text : `${r.kind}:${'reason' in r ? r.reason : ''}`); }
          for (const [id, m] of said) if (m.readers.includes(p.installation)) expect([id, seen.get(id)]).toEqual([id, m.text]);
        }
      }),
      { numRuns: Number(process.env.PQ_RUNS ?? 25) },
    );
  }, 600_000);
});

describe('what one of the two can do to the other', () => {
  /** Two phones, one for each person, with the layer on in both. */
  async function pair() {
    const clock = { t: Date.UTC(2026, 11, 26) };
    const roster: Record<string, string[]> = { [A]: [inst('a1')], [B]: [inst('b1')] };
    const [ana, bea] = [new Phone(A, inst('a1'), clock, roster), new Phone(B, inst('b1'), clock, roster)];
    let n = 0;
    const from = (p: Phone, content: string): Posted => ({ id: `x${++n}`, content, senderInboxId: p.inbox });
    const [pa, pb] = [from(ana, (await ana.conv.prekey())!), from(bea, (await bea.conv.prekey())!)];
    for (const p of [ana, bea]) for (const m of [pa, pb]) { await p.conv.open(m); await p.conv.posted(m.content); }
    return { clock, roster, ana, bea, from };
  }
  const state = (p: Phone) => JSON.parse(p.store.state!) as PqState;

  it('a prekey that no key can be made with is not taken, so it cannot stop the messages', async () => {
    const { ana, bea, from, clock } = await pair();
    const good = state(ana).prekeys[`${B}|${inst('b1')}`];
    const pk = Buffer.from(good.pk, 'base64');
    const lowOrder = Buffer.concat([pk.subarray(0, 1184), Buffer.alloc(32)]);
    const notReduced = Buffer.concat([Buffer.alloc(3, 0xff), pk.subarray(3)]);
    for (const bad of [lowOrder, notReduced]) {
      const m = JSON.stringify({ type: PREKEY_TYPE, version: 1, from: inst('b1'), pk: b64(bad), expires: good.expires + 1 });
      expect(parsePrekey(m)).not.toBeNull();
      expect(await ana.conv.open(from(bea, m))).toEqual({ kind: 'control' });
      expect(state(ana).prekeys[`${B}|${inst('b1')}`]).toEqual(good);
    }
    // Nor one that would never be renewed.
    const forever = JSON.stringify({ type: PREKEY_TYPE, version: 1, from: inst('b1'), pk: good.pk, expires: clock.t + PREKEY_MAX_AHEAD_MS + 1 });
    await ana.conv.open(from(bea, forever));
    expect(state(ana).prekeys[`${B}|${inst('b1')}`]).toEqual(good);
    expect(await ana.conv.maybeStartSession()).not.toBeNull();
  });

  it('a session that did not leave is given again until it does, and it is the same one', async () => {
    const { ana, bea, from } = await pair();
    // The prekeys too: these two left, so they are not given again.
    expect(await ana.conv.prekey()).toBeNull();
    const cut = new Phone(A, inst('a1'), { t: Date.UTC(2026, 11, 26) });
    const lost = await cut.conv.prekey();
    cut.reload();
    expect(await cut.conv.prekey()).toBe(lost);
    const first = await ana.conv.maybeStartSession();
    ana.reload();
    expect(await ana.conv.maybeStartSession()).toBe(first);
    await ana.conv.posted(first!);
    expect(await ana.conv.maybeStartSession()).toBeNull();
    await bea.conv.open(from(ana, first!));
    expect(await bea.conv.open(from(ana, await ana.conv.seal('hola')))).toMatchObject({ kind: 'text', text: 'hola' });
  });

  it('what I wrote, sent back by the other person, is not shown as something they said', async () => {
    const { ana, bea, from } = await pair();
    await ana.conv.maybeStartSession();
    const env = await ana.conv.seal('te debo 100');
    expect((await ana.conv.open(from(bea, env))).kind).toBe('unavailable');
    expect(await ana.conv.open(from(ana, env))).toMatchObject({ kind: 'text', text: 'te debo 100' });
  });

  it('sessions without end do not fill the device, and mine survives them', async () => {
    const { ana, bea, from, clock } = await pair();
    await ana.conv.maybeStartSession();
    const { epoch: mine, check } = state(ana).send!;
    const store = new MemStore();
    // The other person makes a new one each time (their state is put back, so that they always need one).
    for (let i = 0; i < MAX_SESSIONS + 20; i++) {
      store.state = bea.store.state;
      const p = new Phone(B, inst('b1'), { t: Date.UTC(2026, 11, 26) }, { [A]: [inst('a1')], [B]: [inst('b1')] });
      p.store = store;
      p.reload();
      clock.t += 1000;
      await ana.conv.open(from(bea, (await p.conv.maybeStartSession())!));
    }
    const s = state(ana);
    expect(Object.keys(s.sessions).length).toBeLessThanOrEqual(MAX_SESSIONS);
    expect(Object.keys(s.recv).length).toBeLessThanOrEqual(MAX_SESSIONS);
    expect(s.sessions[`${mine}:${A}:${inst('a1')}:${check}`]).toBeDefined();
    await expect(ana.conv.seal('sigo')).resolves.toContain('hl.pq');
  }, 60_000);

  it('whoever copies the device later cannot open what was already read', async () => {
    const { ana, bea, from } = await pair();
    const ses = from(ana, (await ana.conv.maybeStartSession())!);
    const env = from(ana, await ana.conv.seal('leído'));
    await bea.conv.open(ses);
    expect(await bea.conv.open(env)).toMatchObject({ text: 'leído' });
    // The state without the texts, once the seed that opened the session is gone (OLD_SEED_DAYS).
    const thief = new Phone(B, inst('b1'), { t: Date.UTC(2026, 11, 26) }, { [A]: [inst('a1')], [B]: [inst('b1')] });
    thief.store.state = JSON.stringify({ ...state(bea), own: null, oldSeeds: [] } satisfies PqState);
    thief.reload();
    expect(await thief.conv.open(env)).toEqual({ kind: 'unavailable', reason: 'replay' });
  });

  it('a device that is gone does not keep the secret of what comes next, and one whose list is unknown is not left out', async () => {
    const { ana, bea, roster, from } = await pair();
    roster[B].push(inst('b2'));
    const lost = new Phone(B, inst('b2'), { t: Date.UTC(2026, 11, 26) }, roster);
    await ana.conv.open(from(lost, (await lost.conv.prekey())!));
    await ana.conv.maybeStartSession();
    expect(state(ana).sessions[`${state(ana).send!.epoch}:${A}:${inst('a1')}:${state(ana).send!.check}`].covers).toEqual([inst('b1'), inst('b2')]);
    await ana.conv.posted(JSON.stringify({}));
    const before = state(ana).send!.epoch;
    const list = roster[B];
    // No answer about the other person: nothing new is made, and what is in use goes on.
    roster[B] = [];
    await ana.conv.maybeStartSession();
    expect(state(ana).send!.epoch).toBe(before);
    expect((await ana.conv.status()).state).toBe('active');
    // The phone is revoked.
    roster[B] = list.filter((i) => i !== inst('b2'));
    const next = parseSession(await ana.conv.maybeStartSession())!;
    expect(next.epoch).not.toBe(before);
    expect(next.wraps.map((x) => x.to)).toEqual([inst('b1')]);
    void bea;
  });

  it('a chat whose people are not all known does not start without them', async () => {
    const { ana, roster, from } = await pair();
    roster[A].push(inst('a2'));
    const mine = new Phone(A, inst('a2'), { t: Date.UTC(2026, 11, 26) }, roster);
    await ana.conv.open(from(mine, (await mine.conv.prekey())!));
    roster[B] = [];
    expect(await ana.conv.maybeStartSession()).toBeNull();
    expect(await ana.conv.active()).toBe(false);
    expect(await ana.conv.status()).toMatchObject({ state: 'waiting' });
  });

  it('a phone that comes back after weeks reads what was waiting, even if it writes first', async () => {
    const { ana, bea, from, clock } = await pair();
    const waiting = [from(ana, (await ana.conv.maybeStartSession())!), from(ana, await ana.conv.seal('¿estás?'))];
    clock.t += PREKEY_TTL_MS - 3600_000;
    // Her key is about to end, so it is replaced; the old one is still what those two were sealed to.
    await bea.conv.prekey();
    clock.t += 40 * 24 * 3600_000;
    bea.reload();
    await bea.conv.prekey();
    await bea.conv.open(waiting[0]);
    expect(await bea.conv.open(waiting[1])).toMatchObject({ kind: 'text', text: '¿estás?' });
    // In use for two weeks: by then it has read everything, and the old key goes.
    for (let day = 0; day < 15; day++) { clock.t += 12 * 3600_000; await bea.conv.status(); clock.t += 12 * 3600_000; await bea.conv.prekey(); }
    expect(state(bea).oldSeeds.every((o) => o.expires > clock.t - 15 * 24 * 3600_000)).toBe(true);
  });

  it('replaced, not only expired: a key changed while the phone was in use is kept for what is on its way', async () => {
    const { ana, bea, from, clock } = await pair();
    clock.t += PREKEY_TTL_MS - 3600_000;
    const ses = from(ana, (await ana.conv.maybeStartSession())!);
    // On every day, and hears of the message eight days after its key ended.
    for (let half = 0; half < 15; half++) { clock.t += 12 * 3600_000; await bea.conv.status(); }
    await bea.conv.prekey();
    await bea.conv.open(ses);
    expect(await bea.conv.open(from(ana, await ana.conv.seal('tarde')))).toMatchObject({ text: 'tarde' });
  });

  it('a cut between keeping the text and keeping the key loses nothing', async () => {
    const { ana, bea, from } = await pair();
    const ses = from(ana, (await ana.conv.maybeStartSession())!);
    const env = from(ana, await ana.conv.seal('no me pierdas'));
    await bea.conv.open(ses);
    bea.store.failNextPlain = true;
    await expect(bea.conv.open(env)).rejects.toThrow('disk full');
    bea.reload();
    bea.store.failNextSave = true;
    await expect(bea.conv.open(env)).rejects.toThrow('disk full');
    bea.reload();
    expect(await bea.conv.open(env)).toMatchObject({ kind: 'text', text: 'no me pierdas' });
  });

  it('a message deleted here does not come back, not even as one that cannot be opened', async () => {
    const { ana, bea, from } = await pair();
    await bea.conv.open(from(ana, (await ana.conv.maybeStartSession())!));
    const env = from(ana, await ana.conv.seal('bórrame'));
    await bea.conv.open(env);
    await bea.store.putPlain(CONV, env.id, ''); // what forgetPqTexts leaves (lib/chat/pq-store.ts)
    expect(await bea.conv.open(env)).toEqual({ kind: 'control' });
  });

  it('the end of a long chat is read first, and the beginning weeks later', async () => {
    const { ana, bea, from, clock } = await pair();
    const ses = from(ana, (await ana.conv.maybeStartSession())!);
    const [first, last] = [from(ana, await ana.conv.seal('primero')), from(ana, await ana.conv.seal('último'))];
    await bea.conv.open(ses);
    expect(await bea.conv.open(last)).toMatchObject({ text: 'último' });
    clock.t += 60 * 24 * 3600_000;
    expect(await bea.conv.open(first)).toMatchObject({ text: 'primero' });
  });

});

describe('what comes in is hostile until it is read', () => {
  const id = fc.stringMatching(/^[A-Za-z0-9_-]{8,40}$/);
  const bytes = (n: number) => fc.uint8Array({ minLength: n, maxLength: n }).map(b64);
  const prekey = fc.record({ type: fc.constant(PREKEY_TYPE), version: fc.constant(1), from: id, pk: bytes(1216), expires: fc.integer({ min: 1, max: 2 ** 48 }) });
  const wrap = fc.record({ to: id, ct: bytes(1120), box: bytes(48) });
  const session = fc.record({ type: fc.constant(SESSION_TYPE), version: fc.constant(2), from: id, epoch: fc.integer({ min: 1, max: 2 ** 48 }), check: bytes(32), wraps: fc.uniqueArray(wrap, { minLength: 1, maxLength: 4, selector: (w) => w.to.toLowerCase().replace(/^0x/, '') }) });

  it('reads back exactly what was written', () => {
    fc.assert(fc.property(prekey, (p) => { expect(parsePrekey(JSON.stringify(p))).toEqual(p); }), { numRuns: 60 });
    fc.assert(fc.property(session, (m) => { expect(parseSession(JSON.stringify(m))).toEqual(m); }), { numRuns: 60 });
  });

  it('takes nothing with a field more, less, or of another kind, and never throws', () => {
    const junk = fc.oneof(fc.jsonValue(), fc.constantFrom<unknown>(-1, 0, 1.5, 2 ** 60, '', 'AAAA', null, [], {}, [null]));
    const spoiled = <T extends object>(what: fc.Arbitrary<T>, parse: (c: unknown) => unknown) =>
      fc.assert(
        fc.property(what, fc.nat(), junk, fc.constantFrom('change', 'drop', 'add'), (m, at, value, how) => {
          const keys = Object.keys(m).filter((k) => k !== 'type');
          const k = keys[at % keys.length];
          const o: Record<string, unknown> = { ...m };
          if (how === 'drop') delete o[k];
          else if (how === 'add') o[`x${k}`] = value;
          else o[k] = value;
          const read = parse(JSON.stringify(o));
          // Only a value that is itself good for that field may pass.
          if (read !== null) { expect(how).toBe('change'); expect(read).toEqual(o); }
        }),
        { numRuns: 300 },
      );
    spoiled(prekey, parsePrekey);
    spoiled(session, parseSession);
  });

  it('any text at all: nothing throws, and nothing of the layer is shown', async () => {
    const clock = { t: Date.UTC(2026, 11, 26) };
    const p = new Phone(A, inst('a1'), clock);
    const lead = fc.constantFrom('', '{"type":"hl.pq"', '{"type":"hl.pq_prekey"', '{"type":"hl.pq_session"', ' {"type":"hl.pq","version":1,');
    await fc.assert(
      fc.asyncProperty(lead, fc.string({ maxLength: 200 }), fc.uuid(), async (a, b, mid) => {
        const r = await p.conv.open({ id: mid, content: a + b, senderInboxId: B });
        if (a) expect(['control', 'unavailable']).toContain(r.kind);
      }),
      { numRuns: 300 },
    );
  });
});
