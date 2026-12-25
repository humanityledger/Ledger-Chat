import { beforeEach, describe, expect, it } from 'vitest';
import { checkName, MAX_AGE_MS, type Known, type Seen } from '@/lib/transparency/check';
import { holderCommitment, nameIndex, nextValue, publicKeyOf, signHead } from '@/lib/transparency/format';
import { MAX_STEPS, type NameProof } from '@/lib/transparency/proof';
import { NameTransparency, serverNameIndex, type Opening, type Row, type Store } from '@/lib/transparency/service';

const KEY = '11'.repeat(32);
const PUBLIC = publicKeyOf(KEY);
const ANA = '0x' + 'a'.repeat(40);
const EVE = '0x' + 'e'.repeat(40);
const BOB = '0x' + 'b'.repeat(40);

/** The two tables, with one writer at a time and all or nothing, as Postgres does. */
class Memory implements Store {
  names = new Map<string, string>();
  log: (Row & Opening)[] = [];
  failNext = false;
  private turn: Promise<unknown> = Promise.resolve();
  rows = async (from: number) => this.log.slice(from).map(({ address: _a, opening: _o, ...r }) => r);
  openings = async (index: string, from: number) => this.log.filter((r) => r.nameIndex === index && r.version >= from).map(({ version, holder, address, opening }) => ({ version, holder, address, opening }));
  holderOf = async (u: string) => this.names.get(u) ?? null;
  locked = <T,>(work: Parameters<Store['locked']>[0]): Promise<T> => {
    const run = this.turn.then(async () => {
      const before = this.log.length;
      try {
        const out = await work({ rows: this.rows, openings: this.openings, holderOf: this.holderOf, add: async (row, open) => {
          if (row.seq !== this.log.length) throw new Error('duplicate key');
          this.log.push({ ...row, ...open });
        } });
        if (this.failNext) { this.failNext = false; throw new Error('the database went away'); }
        return out as T;
      } catch (e) { this.log.length = before; throw e; }
    });
    this.turn = run.catch(() => undefined);
    return run;
  };
}

let db: Memory;
let clock: number;
let server: NameTransparency;
const now = () => clock;
/** A phone: what it keeps between one look and the next. */
class Phone {
  seen: Seen | null = null;
  known = new Map<string, Known>();
  constructor(readonly me: string) {}
  ask = (from: NameTransparency, name = 'ana') => from.prove(name, this.me, { from: this.seen?.size, since: this.known.get(name)?.version });
  async look(from: NameTransparency = server, name = 'ana', change: (p: NameProof) => unknown = (p) => p) {
    const r = await checkName(change(await this.ask(from, name)), { username: name, publicKey: PUBLIC, now: clock, seen: this.seen, known: this.known.get(name), me: this.me });
    if (r.ok) { this.seen = r.head; if (r.known) this.known.set(name, r.known); }
    return r;
  }
}

beforeEach(() => {
  db = new Memory();
  clock = 1_800_000_000_000;
  server = new NameTransparency(db, KEY, now);
  db.names.set('ana', ANA);
});

describe('who is @ana', () => {
  it('answers with the account, and the answer is in the log before it is given', async () => {
    const bob = new Phone(BOB);
    expect(db.log).toHaveLength(0);
    const r = await bob.look();
    expect(r).toMatchObject({ ok: true, address: ANA, moved: false, strangers: 0 });
    expect(db.log.map((x) => [x.seq, x.version, x.address])).toEqual([[0, 0, null], [1, 1, ANA]]);
    await bob.look();
    expect(db.log).toHaveLength(2); // Looking does not write.
  });

  it('a name nobody ever had is proved absent, and is not written down', async () => {
    const bob = new Phone(BOB);
    expect(await bob.look(server, 'nadie')).toMatchObject({ ok: true, address: null, known: null });
    expect(db.log).toHaveLength(1);
  });

  it('the log never holds a name, and a proof for somebody else names no other account', async () => {
    db.names.set('luis', EVE);
    const bob = new Phone(BOB);
    await bob.look();
    await bob.look(server, 'luis');
    expect(JSON.stringify(await server.prove('ana', BOB, { from: 1, since: 1 }))).not.toContain(EVE);
    expect(JSON.stringify(db.log)).not.toMatch(/ana|luis/);
  });
});

describe('a server that lies', () => {
  it('sending one person to another account leaves a mark that the owner sees', async () => {
    const ana = new Phone(ANA);
    const bob = new Phone(BOB);
    expect(await ana.look()).toMatchObject({ ok: true, strangers: 0 });
    db.names.set('ana', EVE);
    expect(await bob.look()).toMatchObject({ ok: true, address: EVE });
    db.names.set('ana', ANA); // Put back, hoping that nobody noticed.
    expect(await ana.look()).toMatchObject({ ok: true, address: ANA, strangers: 1 });
    expect(await ana.look()).toMatchObject({ ok: true, strangers: 0 }); // Said once.
  });

  it('somebody who knew the name is told that it points to another account', async () => {
    const bob = new Phone(BOB);
    await bob.look();
    db.names.set('ana', EVE);
    expect(await bob.look()).toMatchObject({ ok: true, address: EVE, moved: true });
  });

  it('an answer that is not the logged one is refused', async () => {
    const bob = new Phone(BOB);
    const lie = (f: (p: NameProof) => void) => (p: NameProof) => { const q = structuredClone(p); f(q); return q; };
    await bob.look();
    expect(await bob.look(server, 'ana', lie((p) => { p.current!.address = EVE; }))).toEqual({ ok: false, why: 'name' });
    expect(await bob.look(server, 'ana', lie((p) => { p.current = null; }))).toEqual({ ok: false, why: 'name' });
    expect(await bob.look(server, 'ana', lie((p) => { p.map.entry = null; }))).toEqual({ ok: false, why: 'proof' });
    expect(await bob.look(server, 'ana', lie((p) => { p.epoch.mapRoot = 'f'.repeat(64); }))).toEqual({ ok: false, why: 'proof' });
    expect(await bob.look(server, 'ana', lie((p) => { p.head.size += 1; }))).toEqual({ ok: false, why: 'signature' });
    expect(await bob.look(server, 'ana', lie((p) => { p.head = signHead(p.head, '22'.repeat(32)); }))).toEqual({ ok: false, why: 'signature' });
    for (const nothing of [undefined, null, {}, 'x', { v: 2 }]) expect(await bob.look(server, 'ana', () => nothing)).toEqual({ ok: false, why: 'missing' });
  });

  it('a second log with another past is refused by whoever saw the first, even well signed', async () => {
    const bob = new Phone(BOB);
    await bob.look();
    const other = new Memory();
    other.names.set('ana', EVE);
    const fork = new NameTransparency(other, KEY, now);
    expect(await bob.look(fork)).toEqual({ ok: false, why: 'rewritten' });
    other.names.set('x1y', BOB);
    await fork.prove('x1y', BOB);
    expect(await bob.look(fork)).toEqual({ ok: false, why: 'rewritten' });
  });

  it('each memory is enough by itself: the log it saw, or the name it knew', async () => {
    const other = new Memory();
    other.names.set('ana', EVE);
    const fork = new NameTransparency(other, KEY, now);
    const sawTheLog = new Phone(BOB);
    await sawTheLog.look();
    sawTheLog.known.clear();
    expect(await sawTheLog.look(fork)).toEqual({ ok: false, why: 'rewritten' });
    const knewTheName = new Phone(BOB);
    await knewTheName.look();
    knewTheName.seen = null;
    expect(await knewTheName.look(fork)).toEqual({ ok: false, why: 'rewritten' });
  });

  it('the map has to be the one of the last entry of the signed log', async () => {
    const bob = new Phone(BOB);
    const before = await bob.ask(server);
    const other = new Memory();
    other.names.set('ana', EVE);
    const evil = await new NameTransparency(other, KEY, now).prove('ana', BOB);
    // Another map under the true head, with nothing remembered that could give it away.
    expect(await bob.look(server, 'ana', (p) => ({ ...evil, head: p.head, inclusion: p.inclusion }))).toEqual({ ok: false, why: 'proof' });
    // The entry before the last one is in the log too, with a true proof: it is still not today's answer.
    db.names.set('ana', EVE);
    const { log } = server as unknown as { log: { inclusion(i: number): string[] } };
    expect(await bob.look(server, 'ana', (p) => ({ ...before, head: p.head, inclusion: log.inclusion(1) }))).toEqual({ ok: false, why: 'proof' });
  });

  it('it cannot hide the account in the middle: the steps are a chain', async () => {
    const ana = new Phone(ANA);
    await ana.look();
    db.names.set('ana', EVE);
    await new Phone(BOB).look();
    db.names.set('ana', ANA);
    const without = (p: NameProof) => ({ ...p, steps: p.steps!.filter((s) => s.who !== 'other') });
    const renamed = (p: NameProof) => ({ ...p, steps: p.steps!.map((s) => ({ ...s, who: 'nobody', opening: s.opening ?? '0'.repeat(64) })) });
    expect(await ana.look(server, 'ana', without)).toEqual({ ok: false, why: 'name' });
    expect(await ana.look(server, 'ana', renamed)).toEqual({ ok: false, why: 'name' });
    expect(await ana.look(server, 'ana', ({ steps: _s, ...p }) => p)).toEqual({ ok: false, why: 'name' });
    const invented = (p: NameProof) => ({ ...p, steps: p.steps!.map((s) => (s.who === 'other' ? { ...s, who: 'nobody', opening: '0'.repeat(64), holder: holderCommitment(null, '0'.repeat(64)) } : s)) });
    expect(await ana.look(server, 'ana', invented)).toEqual({ ok: false, why: 'name' });
    for (const steps of ['x', 3, [], [null, null]]) expect(await ana.look(server, 'ana', (p) => ({ ...p, steps }))).toEqual({ ok: false, why: 'name' });
    expect(await ana.look()).toMatchObject({ ok: true, strangers: 1 });
  });

  it('an old answer is not an answer', async () => {
    const bob = new Phone(BOB);
    const old = await bob.ask(server);
    clock += MAX_AGE_MS + 1;
    expect(await bob.look(server, 'ana', () => old)).toEqual({ ok: false, why: 'old' });
  });
});

describe('the life of a name', () => {
  it('leaving it and taking it again is nobody else', async () => {
    const ana = new Phone(ANA);
    await ana.look();
    db.names.delete('ana');
    expect(await new Phone(BOB).look()).toMatchObject({ ok: true, address: null });
    db.names.set('ana', ANA);
    expect(await ana.look()).toMatchObject({ ok: true, address: ANA, strangers: 0, moved: false });
  });

  it('an erased account leaves hashes only, and the name can go on', async () => {
    const bob = new Phone(BOB);
    await bob.look();
    db.names.delete('ana');
    for (const r of db.log) if (r.address === ANA) { r.address = null; r.opening = null; }
    expect(JSON.stringify(db.log)).not.toContain(ANA);
    expect(await bob.look()).toMatchObject({ ok: true, address: null });
    db.names.set('ana', EVE);
    expect(await bob.look()).toMatchObject({ ok: true, address: EVE });
    expect(await new NameTransparency(db, KEY, now).prove('ana', BOB)).toMatchObject({ current: { version: 3, address: EVE } });
  });

  it('more changes than a proof can list are never passed over in silence', async () => {
    const ana = new Phone(ANA);
    await ana.look();
    for (let i = 0; i <= MAX_STEPS; i++) { db.names.set('ana', i % 2 ? ANA : EVE); await server.prove('ana', BOB); }
    db.names.set('ana', ANA);
    expect(await ana.look()).toMatchObject({ ok: true, address: ANA, strangers: MAX_STEPS + 2 });
    expect(await ana.look()).toMatchObject({ ok: true, strangers: 0 });
  });
});

describe('several servers and a database that fails', () => {
  it('two instances that write at the same time make one log', async () => {
    const a = new NameTransparency(db, KEY, now);
    const b = new NameTransparency(db, KEY, now);
    const names = Array.from({ length: 12 }, (_, i) => `name_${i}`);
    names.forEach((n, i) => db.names.set(n, '0x' + String(i).padStart(40, '0')));
    await Promise.all(names.flatMap((n) => [a.prove(n, BOB), b.prove(n, BOB)]));
    expect(db.log).toHaveLength(13);
    expect((await a.prove('ana', BOB)).head.root).toBe((await b.prove('ana', BOB)).head.root);
  });

  it('a write that fails leaves the log as it was', async () => {
    const bob = new Phone(BOB);
    await bob.look();
    db.names.set('ana', EVE);
    db.failNext = true;
    await expect(server.prove('ana', BOB)).rejects.toThrow('went away');
    expect(db.log).toHaveLength(2);
    expect(await bob.look()).toMatchObject({ ok: true, address: EVE });
    expect(db.log).toHaveLength(3);
  });

  it('a long log loads in batches while others ask, and ends the same', async () => {
    for (let i = 0; i < 1_200; i++) db.names.set(`many_${i}`, '0x' + i.toString(16).padStart(40, '0'));
    const names = [...db.names.keys()];
    const { nextValue: next, NO_VALUE } = await import('@/lib/transparency/format');
    const { EMPTY_MAP_ROOT, NameMap } = await import('@/lib/transparency/map');
    let map = NameMap.empty;
    db.log.push({ seq: 0, nameIndex: NO_VALUE, version: 0, holder: NO_VALUE, mapRoot: EMPTY_MAP_ROOT, at: 1, address: null, opening: NO_VALUE });
    names.forEach((n, i) => {
      const nameIndex = i.toString(16).padStart(8, '0').repeat(8);
      const holder = holderCommitment(db.names.get(n)!, NO_VALUE);
      map = map.set(nameIndex, next(NO_VALUE, 1, holder));
      db.log.push({ seq: i + 1, nameIndex, version: 1, holder, mapRoot: map.root, at: i, address: db.names.get(n)!, opening: NO_VALUE });
    });
    const loaded = new NameTransparency(db, KEY, now);
    const all = await Promise.all(Array.from({ length: 5 }, () => loaded.prove('nobody_has_it', BOB)));
    expect(new Set(all.map((p) => p.head.root)).size).toBe(1);
    expect(all[0].epoch).toMatchObject({ seq: 1_201, mapRoot: map.root });
    db.log[700].holder = NO_VALUE;
    await expect(new NameTransparency(db, KEY, now).prove('ana', BOB)).rejects.toThrow('does not match its root');
  });

  it('a row edited in the database stops the log instead of becoming true', async () => {
    await server.prove('ana', BOB);
    const index = await nameIndex('ana');
    const row = db.log.find((r) => r.nameIndex === index)!;
    row.address = EVE;
    row.holder = holderCommitment(EVE, row.opening!);
    await expect(new NameTransparency(db, KEY, now).prove('ana', BOB)).rejects.toThrow('does not match its root');
    // An address changed without its commitment is refused by the phone.
    row.holder = holderCommitment(ANA, row.opening!);
    db.names.set('ana', EVE);
    expect(await new Phone(BOB).look(new NameTransparency(db, KEY, now))).toEqual({ ok: false, why: 'name' });
  });

  it('the formats do not move: a change here breaks every phone that remembers', async () => {
    for (const n of ['ana', 'marina.01', 'x'.repeat(32)]) expect(await serverNameIndex(n)).toBe(await nameIndex(n));
    expect(await nameIndex('marina.01')).toMatchInlineSnapshot(`"524a1e271257bcbbbed2c2b642d94a4eb4e328b69add40ad8cc708889c5591ed"`);
    expect(holderCommitment(ANA, '00'.repeat(32))).toMatchInlineSnapshot(`"7f7c574b2a74141337b65d309c3d0319c71e95f8914050e8dbaf5581b767338f"`);
    expect(nextValue('0'.repeat(64), 1, holderCommitment(null, '00'.repeat(32)))).toMatchInlineSnapshot(`"ed65e172c09ffceb9692c1a63a56fbf7ea2912232ad799f0cbf17abad1a8c88b"`);
  });
});
