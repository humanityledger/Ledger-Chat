/**
 * lib/transparency/check.ts (browser): what this device accepts as the answer to «who is @name?».
 *
 * Pure: no network and no storage. It returns the account only when every link holds:
 *   signature → log → everything this device saw before is still there → last epoch → map → this name's value.
 */
import { epochLeaf, holderCommitment, HEX64, nameIndex, nextValue, validHead, type Head } from './format';
import { verifyConsistency, verifyInclusion } from './log';
import { readMap } from './map';
import { MAX_STEPS, type NameProof } from './proof';

/** How old a signed answer may be. Generous: a phone's clock may be wrong, and TLS needs it about right anyway. */
export const MAX_AGE_MS = 48 * 3_600_000;

export interface Seen { size: number; root: string }
export interface Known { version: number; value: string; address: string | null }
export type Why = 'missing' | 'signature' | 'old' | 'rewritten' | 'proof' | 'name';
export type Checked =
  | { ok: false; why: Why }
  | {
      ok: true;
      address: string | null;
      head: Pick<Head, 'size' | 'root'>;
      known: Known | null;
      /** This device knew this name as somebody else's. */
      moved: boolean;
      /**
       * Only when `me` has the name: changes since the last look that were not shown to be `me` or nobody. Too many
       * to list (MAX_STEPS) all count, so a server cannot hide one among them.
       */
      strangers: number;
    };

const no = (why: Why): Checked => ({ ok: false, why });

export async function checkName(input: unknown, ask: { username: string; publicKey: string; now: number; seen?: Seen | null; known?: Known | null; me?: string | null }): Promise<Checked> {
  const p = input as NameProof | null | undefined;
  if (!p || typeof p !== 'object' || p.v !== 1) return no('missing');
  if (!validHead(p.head, ask.publicKey)) return no('signature');
  const { size, root, signedAt } = p.head;
  if (Math.abs(ask.now - signedAt) > MAX_AGE_MS) return no('old');
  if (ask.seen && !verifyConsistency(ask.seen.size, ask.seen.root, size, root, p.consistency)) return no('rewritten');

  const e = p.epoch;
  if (!e || e.seq !== size - 1 || !HEX64.test(e.mapRoot) || !Number.isSafeInteger(e.at) || !verifyInclusion(epochLeaf(e), e.seq, size, p.inclusion, root)) return no('proof');
  const value = readMap(e.mapRoot, await nameIndex(ask.username), p.map);
  if (value === undefined) return no('proof');

  const c = p.current;
  if (value === null) return c === null && !ask.known ? { ok: true, address: null, head: { size, root }, known: null, moved: false, strangers: 0 } : no('name');
  if (!c || !Number.isSafeInteger(c.version) || c.version < 1 || !HEX64.test(c.previous)) return no('name');
  let holder: string;
  try { holder = holderCommitment(c.address, c.opening); } catch { return no('name'); }
  if (nextValue(c.previous, c.version, holder) !== value) return no('name');

  const known = ask.known ?? null;
  // The same version with other contents, or a version that went back: the past of this name was rewritten.
  if (known && (c.version < known.version || (c.version === known.version && known.value !== value))) return no('rewritten');
  let strangers = 0;
  const mine = !!ask.me && c.address === ask.me;
  if (mine && known && c.version - known.version > MAX_STEPS) strangers = c.version - known.version;
  else if (mine && known && c.version > known.version) {
    if (!Array.isArray(p.steps) || p.steps.length !== c.version - known.version) return no('name');
    let v = known.value;
    for (const [i, s] of p.steps.entries()) {
      if (!s || s.version !== known.version + 1 + i || !HEX64.test(s.holder)) return no('name');
      if (s.who === 'other') strangers++;
      else {
        try { if (holderCommitment(s.who === 'you' ? ask.me! : null, s.opening ?? '') !== s.holder) return no('name'); } catch { return no('name'); }
      }
      v = nextValue(v, s.version, s.holder);
    }
    if (v !== value) return no('name');
  }
  return { ok: true, address: c.address, head: { size, root }, known: { version: c.version, value, address: c.address }, moved: !!known?.address && known.address !== c.address, strangers };
}
