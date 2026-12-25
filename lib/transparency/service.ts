/**
 * lib/transparency/service.ts (server): the log of names (docs/security/NAME_TRANSPARENCY.md).
 *
 * The rule: the answer to «who is @name?» is in the log before anybody gets it. Nothing is written when a
 * name is saved; a lookup compares the table of usernames with the last entry of that name and, when they
 * differ, adds the entry first and answers from it. So a change made straight in the database is logged too,
 * the first time it is used, and saving a username cannot fail because of this file.
 *
 * The state (tree, map, last value of each name) lives in memory and is rebuilt from the rows, so several
 * instances agree. Writing is one at a time (Store.locked).
 */
import { randomBytes, scrypt } from 'node:crypto';
import { epochLeaf, holderCommitment, INDEX_COST, INDEX_SALT, nextValue, NO_VALUE, signHead, type Epoch } from './format';
import { MerkleLog } from './log';
import { EMPTY_MAP_ROOT, NameMap } from './map';
import { MAX_STEPS, type NameProof, type Step } from './proof';

/** One row of the log. The first (seq 0) is about no name: it says that the map starts empty. */
export interface Row extends Epoch { nameIndex: string; version: number; holder: string }
/** What opens a row. Erased when the account is deleted: the row stays, and says nothing about anybody. */
export interface Opening { version: number; holder: string; address: string | null; opening: string | null }

export interface Reader {
  /** Rows with seq ≥ from, in order. */
  rows(from: number): Promise<Row[]>;
  /** Versions of one name, in order, from one on. */
  openings(index: string, fromVersion: number): Promise<Opening[]>;
  /** The account that has this username now. */
  holderOf(username: string): Promise<string | null>;
}
export interface Store extends Reader {
  /** Runs alone among all the instances, in one transaction. */
  locked<T>(work: (tx: Reader & { add(row: Row, open: { address: string | null; opening: string }): Promise<void> }) => Promise<T>): Promise<T>;
}

/** nameIndex of ./format with Node's own scrypt, off the main thread. A test keeps the two equal. */
export const serverNameIndex = (username: string): Promise<string> => new Promise((ok, fail) => {
  scrypt(username, INDEX_SALT, 32, { N: INDEX_COST.N, r: INDEX_COST.r, p: INDEX_COST.p, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? fail(e) : ok(key.toString('hex'))));
});

class Moved extends Error {}
/** Rows added without a pause while the log loads. */
const BATCH = 500;

interface Last { version: number; value: string; previous: string }

export class NameTransparency {
  private log = new MerkleLog();
  private map = NameMap.empty;
  private last = new Map<string, Last>();
  private epoch: Epoch | null = null;

  constructor(private readonly store: Store, private readonly secretKey: string, private readonly now: () => number = Date.now) {}

  /** `check`: compare the root too. Loading many rows, once per batch: a wrong row changes every root after it. */
  private apply(r: Row, check = true): void {
    if (r.seq !== this.log.size) throw new Error(`Names log: entry ${r.seq} found where ${this.log.size} was expected.`);
    if (r.seq > 0) {
      const before = this.last.get(r.nameIndex);
      if (r.version !== (before?.version ?? 0) + 1) throw new Error(`Names log: entry ${r.seq} skips a version.`);
      const previous = before?.value ?? NO_VALUE;
      const value = nextValue(previous, r.version, r.holder);
      const map = this.map.set(r.nameIndex, value);
      // A row edited in the database does not become true: the log stops and says so.
      if (check && map.root !== r.mapRoot) throw new Error(`Names log: entry ${r.seq} does not match its root.`);
      this.map = map;
      this.last.set(r.nameIndex, { version: r.version, value, previous });
    } else if (r.mapRoot !== EMPTY_MAP_ROOT) throw new Error('Names log: it does not start empty.');
    this.epoch = { seq: r.seq, mapRoot: r.mapRoot, at: r.at };
    this.log.append(epochLeaf(this.epoch));
  }

  private async catchUp(from: Reader): Promise<void> {
    const rows = await from.rows(this.log.size);
    for (let i = 0; i < rows.length; i += BATCH) {
      // The rest of the server goes on while a long log loads, after a start.
      if (i) await new Promise((r) => setImmediate(r));
      const batch = rows.slice(i, i + BATCH);
      // Two requests may read the same rows at once: the ones already here are skipped.
      for (const r of batch) if (r.seq >= this.log.size) this.apply(r, r === batch[batch.length - 1]);
    }
  }

  private async lastOpening(from: Reader, index: string): Promise<Opening | null> {
    const l = this.last.get(index);
    return l ? (await from.openings(index, l.version)).find((o) => o.version === l.version) ?? { version: l.version, holder: '', address: null, opening: null } : null;
  }

  /** Is there something to write before answering? A new holder, or a last entry that no longer opens. */
  private static differs(open: Opening | null, holder: string | null): boolean {
    return open ? open.opening === null || open.address !== holder : holder !== null;
  }

  async prove(username: string, viewer: string, asked: { from?: number; since?: number } = {}): Promise<NameProof> {
    const index = await serverNameIndex(username);
    for (let i = 0; ; i++) {
      try { return await this.once(index, username, viewer, asked); } catch (e) { if (!(e instanceof Moved) || i === 2) throw e; }
    }
  }

  private async once(index: string, username: string, viewer: string, asked: { from?: number; since?: number }): Promise<NameProof> {
    await this.catchUp(this.store);
    let open = await this.lastOpening(this.store, index);
    if (this.log.size === 0 || NameTransparency.differs(open, await this.store.holderOf(username))) {
      const rows = await this.store.locked(async (tx) => {
        await this.catchUp(tx);
        const added: Row[] = [];
        if (this.log.size === 0) {
          const first: Row = { seq: 0, nameIndex: NO_VALUE, version: 0, holder: NO_VALUE, mapRoot: EMPTY_MAP_ROOT, at: this.now() };
          await tx.add(first, { address: null, opening: NO_VALUE });
          added.push(first);
        }
        const holder = await tx.holderOf(username);
        if (NameTransparency.differs(await this.lastOpening(tx, index), holder)) {
          const before = this.last.get(index);
          const opening = randomBytes(32).toString('hex');
          const version = (before?.version ?? 0) + 1;
          const commitment = holderCommitment(holder, opening);
          const mapRoot = this.map.set(index, nextValue(before?.value ?? NO_VALUE, version, commitment)).root;
          const row: Row = { seq: this.log.size + added.length, nameIndex: index, version, holder: commitment, mapRoot, at: this.now() };
          await tx.add(row, { address: holder, opening });
          added.push(row);
        }
        return added;
      });
      // Only what was committed enters the tree: a transaction that fails leaves it as it was.
      for (const r of rows) if (r.seq >= this.log.size) this.apply(r);
      open = await this.lastOpening(this.store, index);
    }

    // From here on nothing waits: one state for the whole proof.
    const size = this.log.size;
    const l = this.last.get(index);
    const from = asked.from !== undefined && Number.isSafeInteger(asked.from) && asked.from > 0 && asked.from <= size ? asked.from : 0;
    if (l && (!open || open.version !== l.version || open.opening === null)) throw new Moved('Names log: the name changed while it was being read.');
    const steps = l && open!.address === viewer && asked.since !== undefined ? { since: asked.since, to: l.version } : null;
    const proof: NameProof = {
      v: 1,
      head: signHead({ size, root: this.log.root(), signedAt: this.now() }, this.secretKey),
      epoch: this.epoch!,
      inclusion: this.log.inclusion(size - 1),
      consistency: from ? this.log.consistency(from) : [],
      map: this.map.prove(index),
      current: l ? { version: l.version, previous: l.previous, address: open!.address, opening: open!.opening! } : null,
    };
    if (steps && Number.isSafeInteger(steps.since) && steps.since > 0 && steps.since < steps.to && steps.to - steps.since <= MAX_STEPS) {
      proof.steps = await this.steps(index, steps.since, steps.to, viewer);
    }
    return proof;
  }

  /** The log of size `to` starts with the one of size `from`. null when there never were such sizes. */
  async consistency(from: number, to: number): Promise<string[] | null> {
    await this.catchUp(this.store);
    return from > 0 && from <= to && to <= this.log.size ? this.log.consistency(from, to) : null;
  }

  private async steps(index: string, since: number, to: number, viewer: string): Promise<Step[]> {
    return (await this.store.openings(index, since + 1)).filter((o) => o.version <= to).map((o) =>
      o.opening && (o.address === viewer || o.address === null)
        ? { version: o.version, holder: o.holder, who: o.address ? 'you' : 'nobody', opening: o.opening }
        : { version: o.version, holder: o.holder, who: 'other' });
  }
}
