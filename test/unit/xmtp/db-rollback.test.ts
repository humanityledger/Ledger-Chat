/**
 * A change to the message database that was cut in half is undone exactly as SQLite undoes it (25 Dec 2026).
 * SQLite itself is the judge: the same two files are given to it and to lib/xmtp/db-rollback.ts, and what
 * is left must be the same, byte by byte. In a real browser, with the engine this app ships:
 * scripts/xmtp/cut-writes.mjs.
 */
import { afterAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { hasCutChanges, POOL_CONTENT_AT, undoCutChange, undoCutChanges, type SyncHandle } from '@/lib/xmtp/db-rollback';

// Asked for this way because the test bundler does not know the name of this module yet.
const { DatabaseSync } = (process as any).getBuiltinModule('node:sqlite');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rollback-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

/** A file in memory, with the calls of a browser's sync access handle. `cutAfter`: fails after so many writes. */
class Mem implements SyncHandle {
  b: Uint8Array; writes = 0; log: string[] = [];
  constructor(b: Uint8Array, public cutAfter = Infinity) { this.b = Uint8Array.from(b); }
  read(into: Uint8Array, { at }: { at: number }) { const part = this.b.subarray(at, at + into.length); into.set(part); return part.length; }
  write(from: Uint8Array, { at }: { at: number }) {
    if (this.writes++ >= this.cutAfter) throw new Error('cut');
    if (at + from.length > this.b.length) { const n = new Uint8Array(at + from.length); n.set(this.b); this.b = n; }
    this.b.set(from, at); this.log.push('write'); return from.length;
  }
  truncate(n: number) { const x = new Uint8Array(n); x.set(this.b.subarray(0, n)); this.b = x; this.log.push('truncate'); }
  getSize() { return this.b.length; }
  flush() { this.log.push('flush'); }
}

/** Numbers that are the same on every run. */
const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A database with committed rows, copied while a large change is being written: what a closed app leaves. */
let made = 0;
function cut(seed: number, pageSize: number) {
  const r = random(seed), file = path.join(dir, `${made++}.db3`);
  // psow=0: the journal goes in steps of 4096 bytes, as the engine writes it in a browser. Without it, of 512.
  const db = new DatabaseSync(seed % 3 ? `file:${file}?psow=0` : file);
  db.exec(`PRAGMA page_size=${pageSize}; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; PRAGMA cache_size=${4 + Math.floor(r() * 12)}; CREATE TABLE m(id INTEGER PRIMARY KEY, k TEXT, body BLOB); CREATE INDEX mk ON m(k);`);
  const put = db.prepare('INSERT INTO m(k, body) VALUES (?, ?)');
  const row = () => put.run(String(r()), Buffer.alloc(Math.floor(r() * pageSize * 3), Math.floor(r() * 256)));
  db.exec('BEGIN'); for (let i = 0; i < 80 + r() * 200; i++) row(); db.exec('COMMIT');
  const committed = db.prepare('SELECT count(*) n, total(length(body)) t FROM m').get();
  db.exec('BEGIN');
  for (let i = 0; i < 20 + r() * 150; i++) {
    const what = r();
    if (what < 0.45) row();
    else if (what < 0.75) db.prepare('UPDATE m SET k = ?, body = ? WHERE id = ?').run(String(r()), Buffer.alloc(Math.floor(r() * pageSize * 2), 7), 1 + Math.floor(r() * 200));
    else db.prepare('DELETE FROM m WHERE id = ?').run(1 + Math.floor(r() * 200));
  }
  const left = { db: fs.readFileSync(file), journal: fs.existsSync(`${file}-journal`) ? fs.readFileSync(`${file}-journal`) : Buffer.alloc(0) };
  db.exec('ROLLBACK'); db.close();
  return { ...left, committed };
}
/** What SQLite makes of the same two files. */
function bySqlite(files: { db: Uint8Array; journal: Uint8Array }) {
  const file = path.join(dir, 'judge.db3');
  fs.writeFileSync(file, files.db); fs.writeFileSync(`${file}-journal`, files.journal);
  const step = files.journal.length > 24 ? new DataView(files.journal.buffer, files.journal.byteOffset).getUint32(20) : 0;
  const db = new DatabaseSync(step === 4096 ? `file:${file}?psow=0` : file); // read as it was written
  let rows: unknown = null, ok = '';
  try { rows = db.prepare('SELECT count(*) n, total(length(body)) t FROM m').get(); ok = String(db.prepare('PRAGMA integrity_check').get().integrity_check); } catch (e) { ok = (e as Error).message; }
  db.close();
  const out = { db: new Uint8Array(fs.readFileSync(file)), journalLeft: fs.existsSync(`${file}-journal`), rows, ok };
  fs.rmSync(file, { force: true }); fs.rmSync(`${file}-journal`, { force: true });
  return out;
}
const same = (a: Uint8Array, b: Uint8Array) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

describe('a change cut in half', () => {
  it('is undone as SQLite undoes it, byte by byte, whatever was being written', () => {
    let half = 0;
    const steps = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) {
      const files = cut(seed, [512, 1024, 4096, 8192, 65536][seed % 5]);
      if (files.journal[0] === 0xd9) steps.add(files.journal.readUInt32BE(20));
      const judge = bySqlite(files);
      expect(judge.ok).toBe('ok');
      expect(judge.rows).toEqual(files.committed);
      const mine = new Mem(files.db), result = undoCutChange(mine, new Mem(files.journal));
      if (result === 'undone') half++;
      expect(same(mine.b, judge.db), `seed ${seed}: ${result}`).toBe(true);
    }
    expect(half).toBeGreaterThan(40); // the interesting case, not the empty one
    expect([...steps].sort()).toEqual([4096, 512]);
  }, 60_000);

  it('a journal whose end was not written whole gives the same as SQLite', () => {
    const r = random(99);
    let checked = 0;
    for (let seed = 200; seed < 230; seed++) {
      const files = cut(seed, 4096);
      if (files.journal[0] !== 0xd9) continue;
      // Cut at any byte, or with one byte of its last part changed.
      const short = files.journal.subarray(0, 512 + Math.floor(r() * (files.journal.length - 512)));
      const bad = Buffer.from(files.journal); bad[Math.floor(bad.length * (0.5 + r() * 0.5))] ^= 0x55;
      for (const journal of [short, bad]) {
        const mine = new Mem(files.db);
        undoCutChange(mine, new Mem(journal));
        expect(same(mine.b, bySqlite({ db: files.db, journal }).db), `seed ${seed}`).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(30);
  }, 60_000);

  it('cut again while it is being undone, it starts over and ends the same', () => {
    const files = cut(7, 4096), judge = bySqlite(files).db;
    const whole = new Mem(files.db); undoCutChange(whole, new Mem(files.journal));
    expect(whole.writes).toBeGreaterThan(5);
    for (let k = 0; k < whole.writes; k++) {
      const first = new Mem(files.db, k);
      expect(() => undoCutChange(first, new Mem(files.journal))).toThrow('cut');
      const again = new Mem(first.b);
      expect(undoCutChange(again, new Mem(files.journal))).toBe('undone');
      expect(same(again.b, judge)).toBe(true);
    }
  });
});

/**
 * Journals that SQLite seldom writes, made by hand from a real one. A page is told apart by what it holds, so a
 * record that should have been skipped, or a page put back after the place to stop, shows in the bytes.
 */
describe('the corners of the format, with SQLite as the judge', () => {
  const PAGE = 4096, files = cut(31, PAGE);
  const sector = files.journal.readUInt32BE(20), before = files.journal.readUInt32BE(16), nonce = files.journal.readUInt32BE(12);
  const at = (i: number) => sector + i * (PAGE + 8);
  const record = (number: number, fill: number, wrongSum = 0) => {
    const r = Buffer.alloc(PAGE + 8, fill); r.writeUInt32BE(number, 0);
    let sum = nonce; for (let k = PAGE - 200; k > 0; k -= 200) sum = (sum + r[4 + k]) >>> 0;
    r.writeUInt32BE((sum + wrongSum) >>> 0, PAGE + 4);
    return r;
  };
  /** The first records of the real journal, then these, with the header counting them all. */
  const journal = (extra: Buffer[], count?: number, keep = 3) => {
    const j = Buffer.concat([files.journal.subarray(0, at(keep)), ...extra]);
    j.writeUInt32BE(count ?? keep + extra.length, 8);
    return j;
  };
  const agrees = (j: Buffer, db: Uint8Array = files.db) => {
    const mine = new Mem(db);
    expect(undoCutChange(mine, new Mem(j))).toBe('undone');
    const judge = bySqlite({ db, journal: j });
    expect(judge.journalLeft).toBe(false); // SQLite did see it as a change to undo
    expect(same(mine.b, judge.db)).toBe(true);
    return mine.b;
  };
  const holds = (b: Uint8Array, number: number, fill: number) => b.subarray((number - 1) * PAGE, number * PAGE).every((x) => x === fill);

  it('a record that was not written whole ends the undoing: what follows is not put back', () => {
    const b = agrees(journal([record(5, 0x11), record(6, 0x22, 1), record(7, 0x33)]));
    expect([holds(b, 5, 0x11), holds(b, 6, 0x22), holds(b, 7, 0x33)]).toEqual([true, false, false]);
  });
  it('a page the database did not have before is skipped, and the rest goes on', () => {
    const b = agrees(journal([record(before + 3, 0x44), record(7, 0x33)]));
    expect(b.length).toBe(before * PAGE);
    expect(holds(b, 7, 0x33)).toBe(true);
  });
  it('page zero, and the page SQLite locks, end it', () => {
    for (const end of [0, 0x40000000 / PAGE + 1]) {
      const b = agrees(journal([record(5, 0x11), record(end, 0x55), record(7, 0x33)]));
      expect([holds(b, 5, 0x11), holds(b, 7, 0x33)]).toEqual([true, false]);
    }
  });
  it('without a count, every record up to the end is put back', () => {
    const b = agrees(journal([record(5, 0x11), record(7, 0x33)], 0xffffffff));
    expect([holds(b, 5, 0x11), holds(b, 7, 0x33)]).toEqual([true, true]);
  });
  it('a database that had become shorter gets its length back', () => {
    const short = files.db.subarray(0, (before - 4) * PAGE);
    expect(agrees(journal([record(7, 0x33)], undefined, 0), short).length).toBe(before * PAGE);
  });
});

describe('what it does not recognise is left alone', () => {
  const files = cut(11, 4096);
  const untouched = (journal: Uint8Array, db: Uint8Array = files.db) => { const d = new Mem(db); const r = undoCutChange(d, new Mem(journal)); expect(d.log).toEqual([]); expect(same(d.b, db)).toBe(true); return r; };
  const with32 = (at: number, v: number) => { const j = Buffer.from(files.journal); j.writeUInt32BE(v, at); return j; };

  it('another first byte, a size that is not a power of two, a page of another size', () => {
    expect(files.journal[0]).toBe(0xd9);
    expect(untouched(Buffer.concat([Buffer.from([1]), files.journal.subarray(1)]))).toBe('left');
    expect(untouched(files.journal.subarray(0, 20))).toBe('left');
    for (const [at, v] of [[20, 0], [20, 500], [20, 1 << 20], [24, 0], [24, 3000], [24, 1 << 17], [24, 8192]] as const) expect(untouched(with32(at, v)), `${at}=${v}`).toBe('left');
  });
  it('a change to several databases at once', () => {
    expect(untouched(Buffer.concat([files.journal, Buffer.alloc(8), files.journal.subarray(0, 8)]))).toBe('left');
  });
  it('a journal shorter than its own header, or a database with nothing in it: SQLite undoes nothing', () => {
    const step = files.journal.readUInt32BE(20);
    for (const [db, journal] of [[files.db, files.journal.subarray(0, step - 1)], [Buffer.alloc(0), files.journal]]) {
      expect(untouched(journal, db)).toBe('unused');
      expect(same(bySqlite({ db, journal }).db, db)).toBe(true);
    }
  });
  it('files that answer later, as in browsers of before 2023', () => {
    const later = (b: Uint8Array) => { const m = new Mem(b); m.getSize = (() => Promise.resolve(b.length)) as any; return m; };
    for (const [d, j] of [[later(files.db), new Mem(files.journal)], [new Mem(files.db), later(files.journal)]]) { expect(undoCutChange(d, j)).toBe('left'); expect(d.log).toEqual([]); }
  });
  it('a journal never put to use: the database stays as it is', () => {
    const j = Buffer.from(files.journal); j.fill(0, 0, 12);
    expect(untouched(j)).toBe('unused');
    expect(untouched(Buffer.alloc(0))).toBe('unused');
  });
});

describe("the engine's pool of files", () => {
  const pooled = (name: string, content: Uint8Array) => { const h = Buffer.alloc(POOL_CONTENT_AT); h.write(name); return new Mem(Buffer.concat([h, content])); };

  it('puts back every database that has a journal, and gives the journal back empty', () => {
    const a = cut(21, 4096), b = cut(22, 8192);
    const pool = [pooled('a.db3-journal', a.journal), pooled('', Buffer.alloc(0)), pooled('b.db3', b.db), pooled('a.db3', a.db), pooled('b.db3-journal', b.journal), pooled('quiet.db3', a.db)];
    expect(hasCutChanges(pool)).toBe(true);
    expect(undoCutChanges(pool)).toEqual(['undone', 'undone']);
    expect(hasCutChanges(pool)).toBe(false);
    expect(same(pool[3].b.subarray(POOL_CONTENT_AT), bySqlite(a).db)).toBe(true);
    expect(same(pool[2].b.subarray(POOL_CONTENT_AT), bySqlite(b).db)).toBe(true);
    for (const i of [0, 4]) { expect(pool[i].b.length).toBe(POOL_CONTENT_AT); expect(pool[i].b.every((x) => x === 0)).toBe(true); }
    expect(Buffer.from(pool[3].b.subarray(0, 5)).toString()).toBe('a.db3'); // its own name is kept
    expect(pool[5].log).toEqual([]);
    expect(undoCutChanges(pool)).toEqual([]);
  });
  it('the old pages reach the disk before the journal goes', () => {
    const a = cut(23, 4096), db = pooled('a.db3', a.db), journal = pooled('a.db3-journal', a.journal);
    const write = journal.write.bind(journal);
    journal.write = (from, at) => { expect(db.log.at(-1)).toBe('flush'); return write(from, at); };
    expect(undoCutChanges([journal, db])).toEqual(['undone']);
  });
  it('a device that refuses a write: the old pages are kept, the others get their turn, and the next start finishes', () => {
    const a = cut(25, 4096), b = cut(26, 4096);
    const files = () => [pooled('a.db3-journal', a.journal), pooled('a.db3', a.db), pooled('b.db3-journal', b.journal), pooled('b.db3', b.db)];
    const whole = files(); undoCutChanges(whole);
    for (const [i, name] of [[1, 'the database'], [0, 'the journal']] as const) {
      for (let k = 0; k < whole[i].writes; k++) {
        const pool = files(); pool[i].cutAfter = k;
        expect(undoCutChanges(pool), `${name}, write ${k}`).toEqual(['failed', 'undone']);
        if (i === 1) expect(same(pool[0].b.subarray(POOL_CONTENT_AT), a.journal)).toBe(true);
        pool[i].cutAfter = Infinity;
        expect(undoCutChanges(pool)).toEqual(['undone']);
        expect(same(pool[1].b.subarray(POOL_CONTENT_AT), bySqlite(a).db)).toBe(true);
      }
    }
  });
  it('a write that goes in only in part is a failure too', () => {
    const a = cut(27, 4096), pool = [pooled('a.db3-journal', a.journal), pooled('a.db3', a.db)];
    const write = pool[1].write.bind(pool[1]);
    pool[1].write = (from, at) => write(from.subarray(0, 100), at);
    expect(undoCutChanges(pool)).toEqual(['failed']);
    expect(hasCutChanges(pool)).toBe(true);
  });
  it('the empty journal reaches the disk as well', () => {
    const a = cut(28, 4096), pool = [pooled('a.db3-journal', a.journal), pooled('a.db3', a.db)];
    undoCutChanges(pool);
    expect(pool[0].log.at(-1)).toBe('flush');
  });
  it('a journal without its database, or one it does not recognise, stays', () => {
    const a = cut(24, 4096), alone = pooled('gone.db3-journal', a.journal), odd = pooled('a.db3-journal', Buffer.from('something else entirely, longer than a header')), db = pooled('a.db3', a.db);
    expect(undoCutChanges([alone, odd, db])).toEqual(['left', 'left']);
    for (const f of [alone, odd, db]) expect(f.log).toEqual([]);
  });
});
