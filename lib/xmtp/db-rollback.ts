/**
 * lib/xmtp/db-rollback.ts — undoes a change to the message database that was cut in half (25 Dec 2026).
 *
 * What happened. The XMTP engine keeps the messages in SQLite. Before SQLite changes a page of the database it
 * copies the old one to a second file, the rollback journal, so that a change cut in half (the phone closes the
 * app, the battery ends) can be undone the next time. The layer that gives the engine its files in a browser
 * always answers that somebody else is writing (`xCheckReservedLock` in sahpool.rs: sqlite-wasm-rs 0.4.7 in browser
 * SDK 5.2.0, sqlite-wasm-vfs 0.2.0 in 8.0.0, corrected in 0.3.1), so SQLite leaves the journal alone and reads the
 * database half changed. Mostly it says "database disk image is malformed" and does not open again, with all the
 * messages still there. Sometimes it opens, and then the next thing it writes throws away the old pages for good. Proved with the engine this app ships: scripts/xmtp/cut-writes.mjs.
 *
 * What this does, before the engine starts and while nobody else can open the files: what SQLite would have done
 * (https://sqlite.org/fileformat2.html#the_rollback_journal), and nothing when it does not recognise what it sees. The old pages go back first and reach the disk; only then does the journal go. Cut in half
 * itself, it starts again the next time with the same result. test/unit/xmtp/db-rollback.test.ts compares it,
 * byte by byte, with SQLite's own recovery.
 */

/** What a worker gets from `createSyncAccessHandle()`. */
export interface SyncHandle {
  read(into: Uint8Array, options: { at: number }): number;
  write(from: Uint8Array, options: { at: number }): number;
  truncate(size: number): void;
  getSize(): number;
  flush(): void;
}

/**
 * 'undone': a change was half written and the old pages are back.
 * 'unused': the change was cut before it reached the database; only the leftover journal goes.
 * 'left': something this does not recognise. Nothing was touched.
 * 'failed': the device refused a write (no space, for one). The old pages are still in the journal, and only there:
 * the engine must not start until a later try finishes, because it would throw them away.
 */
export type Rollback = 'undone' | 'unused' | 'left' | 'failed';

const MAGIC = [0xd9, 0xd5, 0x05, 0xf9, 0x20, 0xa1, 0x63, 0xd7];
const isMagic = (b: Uint8Array): boolean => MAGIC.every((v, i) => b[i] === v);
const isPowerOfTwo = (n: number): boolean => n > 0 && (n & (n - 1)) === 0;
/** SQLite never keeps data in the page that holds the byte it locks. */
const LOCK_BYTE = 0x40000000;

/** The part of a pool file after its own header, as if it were the whole file. */
function within(h: SyncHandle, base: number) {
  return {
    size: () => Math.max(0, h.getSize() - base),
    /** Null when the file ends before. */
    read(at: number, length: number): Uint8Array | null {
      const b = new Uint8Array(length);
      return h.read(b, { at: base + at }) === length ? b : null;
    },
    write(at: number, b: Uint8Array): void {
      if (h.write(b, { at: base + at }) !== b.length) throw new Error('The message database could not be written.');
    },
    truncate: (size: number) => h.truncate(base + size),
  };
}
const u32 = (b: Uint8Array, at: number): number => new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(at);

/**
 * Puts back the pages that `journal` kept of `db`. Neither file is closed, and the journal is not removed: that is
 * for the caller, once this has returned. `base`: where the content starts in each file.
 */
export function undoCutChange(db: SyncHandle, journal: SyncHandle, base = 0): Rollback {
  // Browsers of before 2023 answered these with a promise. The engine does not work there, and this must not guess.
  if (typeof journal.getSize() !== 'number' || typeof db.getSize() !== 'number') return 'left';
  const j = within(journal, base), d = within(db, base);
  const size = j.size();
  // SQLite writes the first bytes of the journal last, just before it touches the database.
  const first = j.read(0, 1);
  if (!first || first[0] === 0) return 'unused';
  const start = j.read(0, 28);
  if (!start || !isMagic(start)) return 'left';
  const pages = u32(start, 16), sector = u32(start, 20), page = u32(start, 24);
  if (!isPowerOfTwo(sector) || sector < 32 || sector > 65536 || !isPowerOfTwo(page) || page < 512 || page > 65536) return 'left';
  // SQLite undoes nothing with a journal shorter than its own header, nor in a database with nothing in it.
  if (size < sector || d.size() === 0) return 'unused';
  // A change to several databases at once names a third file at the end. The engine never makes one.
  const end = size >= 16 ? j.read(size - 8, 8) : null;
  if (end && isMagic(end)) return 'left';
  // Only a VACUUM asked to do so changes the size of the pages, and the engine never asks: another size means that
  // this journal is not of this file.
  const head = d.read(0, 20);
  if (head && String.fromCharCode(...head.subarray(0, 15)) === 'SQLite format 3') {
    const own = (head[16] << 8) | head[17];
    if ((own === 1 ? 65536 : own) !== page) return 'left';
  }

  // The database as long as it was before the change.
  const before = d.size(), wanted = pages * page;
  if (before > wanted) d.truncate(wanted);
  else if (before + page <= wanted) d.write(wanted - page, new Uint8Array(page));

  const lockPage = LOCK_BYTE / page + 1;
  let at = 0;
  for (;;) {
    const header = at + sector <= size ? j.read(at, 28) : null;
    if (!header || !isMagic(header)) break;
    const nonce = u32(header, 12);
    // 0xffffffff means "as many as there are": the loop ends with the last whole one.
    const count = u32(header, 8);
    at += sector;
    for (let i = 0; i < count; i++) {
      const record = j.read(at, page + 8);
      if (!record) return finish(db);
      at += page + 8;
      const number = u32(record, 0), old = record.subarray(4, 4 + page);
      if (number === 0 || number === lockPage) return finish(db);
      if (number > pages) continue;
      let sum = nonce;
      for (let k = page - 200; k > 0; k -= 200) sum = (sum + old[k]) >>> 0;
      // The last pages of the journal may not have been written whole; then the database was not touched yet either.
      if (sum !== u32(record, 4 + page)) return finish(db);
      d.write((number - 1) * page, old);
    }
    at = Math.ceil(at / sector) * sector;
  }
  return finish(db);
}
function finish(db: SyncHandle): Rollback { db.flush(); return 'undone'; }

/** How the engine's file pool keeps a file: its name in the first 512 bytes, and the content from here on. */
export const POOL_CONTENT_AT = 4096;
const NAME_BYTES = 512;

function poolName(h: SyncHandle): string {
  const b = new Uint8Array(NAME_BYTES);
  if (h.read(b, { at: 0 }) < NAME_BYTES) return '';
  const end = b.indexOf(0);
  return end > 0 ? new TextDecoder().decode(b.subarray(0, end)) : '';
}

/** Is there anything to undo? Quick, and reads only the names. */
export const hasCutChanges = (handles: readonly SyncHandle[]): boolean => handles.some((h) => poolName(h).endsWith('-journal'));

/**
 * Every journal left in the pool, undone and given back to the pool as an empty file, as the engine does when it
 * deletes one. `handles` must be all the files of the pool, open and held by the caller alone.
 */
export function undoCutChanges(handles: readonly SyncHandle[]): Rollback[] {
  const byName = new Map(handles.map((h) => [poolName(h), h] as const));
  const out: Rollback[] = [];
  for (const [name, journal] of byName) {
    if (!name.endsWith('-journal')) continue;
    const db = byName.get(name.slice(0, -'-journal'.length));
    // Nothing is guessed about a journal whose database is not here.
    let result: Rollback = 'left';
    try {
      if (db) result = undoCutChange(db, journal, POOL_CONTENT_AT);
      if (result !== 'left') {
        within(journal, 0).write(0, new Uint8Array(POOL_CONTENT_AT));
        journal.truncate(POOL_CONTENT_AT);
        journal.flush();
      }
    } catch { result = 'failed'; } // the others still get their turn
    out.push(result);
  }
  return out;
}
