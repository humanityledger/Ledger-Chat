/**
 * What a second reading of the post-quantum layer did to it on 26 Dec 2026, kept as tests (lib/crypto/pq-envelope/session.ts,
 * docs/ADR/011-una-sesion-un-aparato.md). "Ana" is this person; "Bea" is the other one, who can post anything.
 */
import { createCipheriv } from 'node:crypto';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { describe, expect, it } from 'vitest';
import { createXWing } from '@/lib/crypto/pq-envelope/xwing';
import { encapsulateInternal, keygenInternal, mlKem768 } from '@/lib/crypto/ml-kem/ml-kem-768';
import { MAX_SESSIONS, MAX_SKIPPED, PqConversation, StaleStateError, parseSession, type PqState, type PqStore } from '@/lib/crypto/pq-envelope/session';

const xwing = createXWing({ keygenInternal, encapsulateInternal, decapsulate: mlKem768.decapsulate });
const CONV = 'dm-conversation-0001';
const inst = (c: string) => c.repeat(64).slice(0, 64);
const A = 'inbox-a-00000000', B = 'inbox-b-00000000', DAY = 86_400_000;

class Mem implements PqStore {
  state: string | null = null;
  plain = new Map<string, string>();
  async load() { return this.state ? (JSON.parse(this.state) as PqState) : null; }
  async save(_c: string, s: PqState) { if ((this.state ? JSON.parse(this.state).rev : 0) !== s.rev - 1) throw new StaleStateError(); this.state = JSON.stringify(s); }
  async getPlain(_c: string, id: string) { return this.plain.get(id) ?? null; }
  async putPlain(_c: string, id: string, t: string) { this.plain.set(id, t); }
  async dropPlain(_c: string, id: string) { this.plain.delete(id); }
}
const make = (inbox: string, i: string, clock: { t: number }, roster: Record<string, string[]>, store = new Mem()) => ({
  inbox, i, store,
  conv: new PqConversation(CONV, { xwing, store, selfInboxId: inbox, selfInstallationId: i, members: async () => Object.keys(roster), installationsOf: async (x) => roster[x] ?? [], now: () => clock.t }),
  st: () => JSON.parse(store.state!) as PqState,
});
let n = 0;
const from = (p: { inbox: string }, content: string) => ({ id: `x${++n}`, content, senderInboxId: p.inbox });
/** Everybody with the layer on, and every prekey read. */
async function world(...ids: Array<[string, string]>) {
  const clock = { t: Date.UTC(2026, 11, 26) };
  const roster: Record<string, string[]> = { [A]: [], [B]: [] };
  for (const [inbox, i] of ids) roster[inbox].push(inst(i));
  const all = ids.map(([inbox, i]) => make(inbox, inst(i), clock, roster));
  const pre = [];
  for (const p of all) { const k = (await p.conv.prekey())!; await p.conv.posted(k); pre.push(from(p, k)); }
  for (const p of all) for (const m of pre) await p.conv.open(m);
  return { clock, roster, all };
}
const start = async (p: Awaited<ReturnType<typeof world>>['all'][number]) => { const s = (await p.conv.maybeStartSession())!; await p.conv.posted(s); return from(p, s); };

describe('the other person cannot come between my own devices', () => {
  it('by taking the name of the session of my laptop first', async () => {
    const { all: [phone, laptop, bea] } = await world([A, 'a1'], [A, 'a2'], [B, 'b1']);
    const mine = await start(laptop), hers = await start(bea);
    const copied = JSON.parse(hers.content); copied.epoch = JSON.parse(mine.content).epoch;
    await phone.conv.open(from(bea, JSON.stringify(copied)));
    await phone.conv.open(mine);
    expect(await phone.conv.open(from(laptop, await laptop.conv.seal('del portátil')))).toMatchObject({ kind: 'text', text: 'del portátil' });
  });

  it('nor by sending my own session and messages again as hers', async () => {
    const { all: [phone, laptop, bea] } = await world([A, 'a1'], [A, 'a2'], [B, 'b1']);
    const mine = await start(laptop), env = await laptop.conv.seal('te debo 100');
    await phone.conv.open({ ...mine, id: 'again', senderInboxId: bea.inbox });
    expect((await phone.conv.open(from(bea, env))).kind).toBe('unavailable');
    await phone.conv.open(mine);
    expect(await phone.conv.open(from(laptop, env))).toMatchObject({ kind: 'text', text: 'te debo 100' });
  });

  it('nor with sessions without end: each person has a share', async () => {
    const { all: [phone, laptop, bea], clock, roster } = await world([A, 'a1'], [A, 'a2'], [B, 'b1']);
    await phone.conv.open(await start(laptop));
    const state = bea.store.state;
    for (let i = 0; i < MAX_SESSIONS + 5; i++) {
      const again = make(B, inst('b1'), clock, roster); again.store.state = state; clock.t += 1000;
      await phone.conv.open(from(bea, (await again.conv.maybeStartSession())!));
    }
    expect(Object.keys(phone.st().sessions).filter((k) => k.includes(`:${B}:`)).length).toBeLessThanOrEqual(MAX_SESSIONS);
    expect(await phone.conv.open(from(laptop, await laptop.conv.seal('sigo aquí')))).toMatchObject({ kind: 'text' });
  }, 60_000);

  it('nor with prekeys without end', async () => {
    const { all: [ana, bea] } = await world([A, 'a1'], [B, 'b1']);
    const good = Object.values(ana.st().prekeys)[0];
    for (let i = 0; i < 60; i++) await ana.conv.open(from(bea, JSON.stringify({ type: 'hl.pq_prekey', version: 1, from: `invented-${1000 + i}`, pk: good.pk, expires: good.expires - 1 - i })));
    expect(Object.keys(ana.st().prekeys).length).toBeLessThanOrEqual(32);
    expect(await ana.conv.maybeStartSession()).not.toBeNull();
  });

  it('nor by showing something different to each: a session has one secret for all', async () => {
    const { all: [phone, laptop, bea] } = await world([A, 'a1'], [A, 'a2'], [B, 'b1']);
    // As session.ts does it, with another secret for the laptop.
    const lp = (x: string) => { const b = Buffer.from(x, 'utf8'); const l = Buffer.alloc(4); l.writeUInt32BE(b.length); return Buffer.concat([l, b]); };
    const epoch = 777, secrets = [1, 2].map((b) => new Uint8Array(32).fill(b));
    const wraps = [phone, laptop].map((p, j) => {
      const { cipherText, sharedSecret } = xwing.encapsulate(Buffer.from(p.st().own!.pk, 'base64'));
      const ad = Buffer.concat([lp('hl.pq.wrap.v2'), lp(CONV), lp(B), lp(bea.i), lp(p.i), lp(String(epoch))]);
      const k = hkdf(sha256, sharedSecret, sha256(Buffer.from(CONV)), ad, 44);
      const c = createCipheriv('aes-256-gcm', k.slice(0, 32), k.slice(32)); c.setAAD(ad);
      return { to: p.i, ct: Buffer.from(cipherText).toString('base64'), box: Buffer.concat([c.update(secrets[j]), c.final(), c.getAuthTag()]).toString('base64') };
    });
    const check = Buffer.from(hkdf(sha256, secrets[0], undefined, Buffer.from('hl.pq.check'), 32)).toString('base64');
    const ses = JSON.stringify({ type: 'hl.pq_session', version: 2, from: bea.i, epoch, check, wraps });
    expect(parseSession(ses)).not.toBeNull();
    for (const p of [phone, laptop]) await p.conv.open(from(bea, ses));
    const has = (p: typeof phone) => Object.keys(p.st().sessions).some((k) => k.startsWith('777:'));
    expect([has(phone), has(laptop)]).toEqual([true, false]);
  });

  it('nor with one session for each under the same name: the message says which secret it is under', async () => {
    const { all: [phone, laptop, bea], clock, roster } = await world([A, 'a1'], [A, 'a2'], [B, 'b1']);
    // Two sessions of Bea, each for one of my devices, and the number of the first copied on the second.
    const only = async (to: string) => { const p = make(B, inst('b1'), clock, { [A]: [to], [B]: [inst('b1')] }); p.store.state = bea.store.state; return { p, ses: (await p.conv.maybeStartSession())! }; };
    const [one, two] = [await only(phone.i), await only(laptop.i)];
    await phone.conv.open(from(bea, one.ses));
    await laptop.conv.open(from(bea, two.ses));
    const env = from(bea, await one.p.conv.seal('SÍ'));
    expect(await phone.conv.open(env)).toMatchObject({ text: 'SÍ' });
    const { epoch } = JSON.parse(two.ses);
    for (const content of [env.content, JSON.stringify({ ...JSON.parse(env.content), epoch })]) expect((await laptop.conv.open({ ...env, id: `l${content.length}${epoch}`, content })).kind).toBe('unavailable');
    // The names of the sessions differ by the secret, so neither takes the place of the other.
    expect(Object.keys(phone.st().recv).concat(Object.keys(laptop.st().recv)).every((k) => k.split(':').length === 4 && k.split(':')[3].length === 44)).toBe(true);
  });

  it('nor fill the device with gaps', async () => {
    const { all: [ana, bea], clock, roster } = await world([A, 'a1'], [B, 'b1']);
    const state = bea.store.state;
    let last = '';
    for (let i = 0; i < 6; i++) {
      const p = make(B, inst('b1'), clock, roster); p.store.state = state; clock.t += 1000;
      await ana.conv.open(from(bea, (await p.conv.maybeStartSession())!));
      for (let j = 0; j < 999; j++) last = await p.conv.seal('x');
      last = await p.conv.seal(`final ${i}`);
      expect(await ana.conv.open(from(bea, last))).toMatchObject({ text: `final ${i}` });
    }
    const kept = Object.values(ana.st().recv).reduce((k, r) => k + r.skipped.length, 0);
    expect(kept).toBeLessThanOrEqual(MAX_SKIPPED);
    expect(ana.store.state!.length).toBeLessThan(600_000);
  }, 120_000);
});

describe('a message without the layer', () => {
  it('is marked from the first time they used it, whatever they send later', async () => {
    const { all: [ana, bea] } = await world([A, 'a1'], [B, 'b1']);
    const [, laptop] = (await world([A, 'a1'], [B, 'b2'])).all;
    const t0 = Date.UTC(2026, 11, 26);
    await ana.conv.open({ ...from(laptop, (await laptop.conv.maybeStartSession())!), sentAt: t0 });
    const plain = (sentAt: number) => ana.conv.open({ ...from(bea, 'en claro'), sentAt });
    await ana.conv.open({ ...(await start(bea)), sentAt: t0 - 1000 });
    await ana.conv.open({ ...(from(bea, await bea.conv.seal('más tarde'))), sentAt: t0 + 5000 });
    expect(await plain(t0 + 2000)).toMatchObject({ warn: true });
    expect(await plain(t0 - 2000)).toMatchObject({ warn: false });
  });
});

describe('nothing that was delivered is lost', () => {
  it('what a phone wrote before it was revoked is read', async () => {
    const { all: [ana, old], roster } = await world([A, 'a1'], [B, 'b1']);
    const ses = await start(old), env = from(old, await old.conv.seal('antes de cambiar de móvil'));
    roster[B] = [inst('b9')];
    await ana.conv.open(ses);
    expect(await ana.conv.open(env)).toMatchObject({ kind: 'text', text: 'antes de cambiar de móvil' });
  });

  it('a session that comes while the network does not say who has which device is kept', async () => {
    const { all: [ana, bea], roster } = await world([A, 'a1'], [B, 'b1']);
    const ses = await start(bea);
    roster[A] = roster[B] = [];
    await ana.conv.open(ses);
    expect(await ana.conv.open(from(bea, await bea.conv.seal('hola')))).toMatchObject({ kind: 'text' });
  });

  it('this browser is another device after starting its messages again: it says so at once, and reads what is new and what was old', async () => {
    const { all: [ana, bea], roster, clock } = await world([A, 'a1'], [B, 'b1']);
    const before = await start(bea), old = from(bea, await bea.conv.seal('de antes'));
    roster[A] = [inst('a7')];
    const again = make(A, inst('a7'), clock, roster, ana.store);
    const pk = await again.conv.prekey();
    expect(JSON.parse(pk!)).toMatchObject({ type: 'hl.pq_prekey', from: inst('a7') });
    await again.conv.open(before);
    expect(await again.conv.open(old)).toMatchObject({ text: 'de antes' });
    await bea.conv.open(from(again, pk!));
    const next = (await bea.conv.maybeStartSession())!;
    await again.conv.open(from(bea, next));
    expect(await again.conv.open(from(bea, await bea.conv.seal('de ahora')))).toMatchObject({ text: 'de ahora' });
    // And it seals on a session of its own, not on the one of the device it was.
    expect(parseSession(await again.conv.maybeStartSession())!.from).toBe(inst('a7'));
  });

  it('somebody who has been off for a month is still written to, and reads it', async () => {
    const { all: [ana, bea], clock } = await world([A, 'a1'], [B, 'b1']);
    clock.t += 30 * DAY;
    const ses = from(ana, (await ana.conv.maybeStartSession())!);
    const env = from(ana, await ana.conv.seal('¿todo bien?'));
    await bea.conv.prekey();
    await bea.conv.open(ses);
    expect(await bea.conv.open(env)).toMatchObject({ text: '¿todo bien?' });
  });
});

describe('keys change when they must', () => {
  it('a revoked phone does not open what comes next, also while the new one has said nothing', async () => {
    const { all: [ana, lost], roster } = await world([A, 'a1'], [B, 'b1']);
    const ses = await start(ana);
    await lost.conv.open(ses);
    roster[A].push(inst('a2'));
    const second = make(A, inst('a2'), { t: Date.UTC(2026, 11, 26) }, roster);
    await ana.conv.open(from(second, (await second.conv.prekey())!));
    roster[B] = [inst('b2')]; // it has not turned the layer on
    const next = await ana.conv.maybeStartSession();
    expect(parseSession(next)!.wraps.map((w) => w.to)).toEqual([inst('a2')]);
    await lost.conv.open(from(ana, next!));
    expect((await lost.conv.open(from(ana, await ana.conv.seal('después')))).kind).toBe('unavailable');
  });

  it('every week, although the other person only reads', async () => {
    const { all: [ana, bea], clock } = await world([A, 'a1'], [B, 'b1']);
    await bea.conv.open(await start(ana));
    const used = new Set([ana.st().send!.epoch]);
    for (let d = 0; d < 30; d++) {
      clock.t += DAY;
      for (const pre of [await ana.conv.prekey(), await ana.conv.maybeStartSession()]) if (pre) { await ana.conv.posted(pre); await bea.conv.open(from(ana, pre)); }
      expect(await bea.conv.open(from(ana, await ana.conv.seal(`día ${d}`)))).toMatchObject({ text: `día ${d}` });
      used.add(ana.st().send!.epoch);
    }
    expect(used.size).toBeGreaterThanOrEqual(4);
  });

  it('two pages of one browser never seal with the same key', async () => {
    const { all: [ana], clock, roster } = await world([A, 'a1'], [B, 'b1']);
    await start(ana);
    const other = make(A, inst('a1'), clock, roster, ana.store);
    await other.conv.status();
    const slots: string[] = [];
    for (let i = 0; i < 6; i++) for (const e of await Promise.all([ana.conv.seal(`uno ${i}`), other.conv.seal(`dos ${i}`)])) { const { epoch, i: at } = JSON.parse(e); slots.push(`${epoch}:${at}`); }
    expect(new Set(slots).size).toBe(slots.length);
  });

  it('turned off and on again, it does not go on with the chain of before', async () => {
    const { all: [ana] } = await world([A, 'a1'], [B, 'b1']);
    await start(ana);
    const before = ana.st().send!.epoch;
    await ana.conv.disable();
    await expect(ana.conv.seal('x')).rejects.toThrow('no active session');
    await ana.conv.prekey();
    await start(ana);
    expect(ana.st().send!.epoch).not.toBe(before);
    // Off is off: turned on again, it is the first time again, and does not hold messages back.
    expect(await ana.conv.mustSeal()).toBe(true);
    await ana.conv.disable();
    await ana.conv.prekey();
    expect(await ana.conv.mustSeal()).toBe(false);
  });

  it('a cut after keeping the text: the key goes the next time the message is seen', async () => {
    const { all: [ana, bea] } = await world([A, 'a1'], [B, 'b1']);
    const ses = await start(ana), env = from(ana, await ana.conv.seal('hola'));
    await bea.conv.open(ses);
    const before = bea.store.state;
    await bea.conv.open(env);
    bea.store.state = before; // the text is kept, the chain is not
    const again = make(B, inst('b1'), { t: Date.UTC(2026, 11, 26) }, { [A]: [inst('a1')], [B]: [inst('b1')] }, bea.store);
    expect(await again.conv.open(env)).toMatchObject({ text: 'hola' });
    expect(Object.values(again.st().recv)[0].next).toBe(1);
  });

  it('a copy of the device opens again what it read only while the seed is kept: two weeks for who writes each day, and never past the network', async () => {
    const { all: [ana, bea], clock, roster } = await world([A, 'a1'], [B, 'b1']);
    const ses = await start(ana), env = from(ana, await ana.conv.seal('leído y borrado'));
    await bea.conv.open(ses); await bea.conv.open(env);
    const copy = async () => { const thief = make(B, inst('b1'), clock, roster); thief.store.state = JSON.stringify({ ...bea.st(), sessions: {}, recv: {} }); await thief.conv.open(ses); return (await thief.conv.open(env)).kind; };
    expect(await copy()).toBe('text');
    for (let half = 0; half < 32; half++) { clock.t += DAY / 2; await bea.conv.prekey(); }
    expect(await copy()).toBe('unavailable');
    // Every other day: seven days of use after the key changed.
    const slow = await world([A, 'a1'], [B, 'b1']);
    const seed = slow.all[1].st().own!.seed;
    const has = () => JSON.stringify(slow.all[1].st()).includes(seed);
    for (let d = 0; d < 24; d += 2) { slow.clock.t += 2 * DAY; await slow.all[1].conv.prekey(); }
    expect(has()).toBe(false);
    // Off for four months: nothing that it opens can arrive any more, however few days it has been used.
    const away = await world([A, 'a1'], [B, 'b1']);
    const old = away.all[1].st().own!.seed;
    away.clock.t += 6.5 * DAY; await away.all[1].conv.prekey();
    away.clock.t += 120 * DAY; await away.all[1].conv.status();
    expect(JSON.stringify(away.all[1].st().oldSeeds)).not.toContain(old);
  });
});
