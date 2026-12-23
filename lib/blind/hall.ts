/**
 * One of the two servers, without a network: the boxes of a round, who may write each, and the blind reading.
 *
 * The first server (the lead) receives the envelopes, closes the round and hands the closed hall to the second, so both read
 * from the same one. A hall has a digest; readers compare the two and refuse to go on if they differ.
 */
import { sha256 } from '@noble/hashes/sha2';
import { BOX, BOXES_PER_PERSON, IDLE_ROUNDS, KEEP_ROUNDS, checkBits } from './params';
import { keyLength, openKey } from './dpf';

export class HallError extends Error {
  constructor(readonly code: 'full' | 'not_yours' | 'late' | 'bad_size' | 'no_round' | 'differs', message: string = code) { super(message); }
}

export interface ClosedHall { round: number; boxes: Uint8Array; digest: Uint8Array }

export function digestOf(round: number, boxes: Uint8Array): Uint8Array {
  const head = new Uint8Array(8);
  new DataView(head.buffer).setBigUint64(0, BigInt(round));
  return sha256.create().update(head).update(boxes).digest();
}

const same = (a: Uint8Array, b: Uint8Array) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };

export class Hall {
  readonly size: number;
  /** One entry per set of BOXES_PER_PERSON boxes: the hash of its word and the last round it was used. */
  private readonly owners: ({ hash: Uint8Array; seen: number } | null)[];
  private open: { round: number; boxes: Uint8Array } | null = null;
  private readonly closed = new Map<number, ClosedHall>();
  private round = 0;

  constructor(readonly bits: number) {
    this.size = 2 ** checkBits(bits);
    this.owners = new Array(this.size / BOXES_PER_PERSON).fill(null);
  }

  /** A set of boxes for a newcomer, who keeps the word that opens them. Here only its hash stays. */
  join(wordHash: Uint8Array): number[] {
    if (wordHash.length !== 32) throw new HallError('bad_size');
    const set = this.owners.indexOf(null);
    if (set < 0) throw new HallError('full');
    this.owners[set] = { hash: wordHash.slice(), seen: this.round };
    return Array.from({ length: BOXES_PER_PERSON }, (_, i) => set * BOXES_PER_PERSON + i);
  }

  /** All the boxes of one person at once, on every round. Fewer is refused: it would say something. */
  write(round: number, first: number, word: Uint8Array, envelopes: Uint8Array): void {
    if (envelopes.length !== BOX * BOXES_PER_PERSON) throw new HallError('bad_size');
    if (!Number.isInteger(first) || first < 0 || first % BOXES_PER_PERSON !== 0 || first >= this.size) throw new HallError('not_yours');
    const owner = this.owners[first / BOXES_PER_PERSON];
    if (!owner || !same(owner.hash, sha256(word))) throw new HallError('not_yours');
    if (!this.open || this.open.round !== round) throw new HallError('late');
    owner.seen = round;
    this.open.boxes.set(envelopes, first * BOX);
  }

  /** Starts a round. What nobody writes stays at zero, which opens as nothing. */
  begin(round: number): void {
    this.round = round;
    this.owners.forEach((o, i) => { if (o && o.seen < round - IDLE_ROUNDS) this.owners[i] = null; });
    this.open = { round, boxes: new Uint8Array(this.size * BOX) };
  }

  get people(): number { return this.owners.filter(Boolean).length; }

  /** Closes the round that was open, for reading. */
  close(): ClosedHall | null {
    if (!this.open) return null;
    const { round, boxes } = this.open;
    this.open = null;
    const hall = { round, boxes, digest: digestOf(round, boxes) };
    this.keep(hall);
    return hall;
  }

  /** The second server takes the hall the first one closed, after checking it is the one its digest names. */
  accept(hall: ClosedHall): void {
    if (hall.boxes.length !== this.size * BOX) throw new HallError('bad_size');
    if (!same(digestOf(hall.round, hall.boxes), hall.digest)) throw new HallError('differs');
    const had = this.closed.get(hall.round);
    if (had && !same(had.digest, hall.digest)) throw new HallError('differs');
    // A copy of its own: what arrives from the network can start at any byte, and the mix reads four at a time.
    this.keep({ round: hall.round, boxes: hall.boxes.slice(), digest: hall.digest.slice() });
  }

  private keep(hall: ClosedHall) {
    this.closed.set(hall.round, hall);
    for (const r of this.closed.keys()) if (r <= hall.round - KEEP_ROUNDS) this.closed.delete(r);
  }

  get latest(): number | null { return this.closed.size ? Math.max(...this.closed.keys()) : null; }

  /** One answer per key: the mix (xor) of every box in the list that key stands for. */
  read(round: number, keys: Uint8Array[]): { digest: Uint8Array; answers: Uint8Array[] } {
    if (keys.length !== BOXES_PER_PERSON || keys.some((k) => k.length !== keyLength(this.bits))) throw new HallError('bad_size');
    const hall = this.closed.get(round);
    if (!hall) throw new HallError('no_round');
    return { digest: hall.digest, answers: keys.map((k) => mixBoxes(hall.boxes, openKey(this.bits, k))) };
  }
}

export function mixBoxes(boxes: Uint8Array, list: Uint8Array): Uint8Array {
  const words = BOX / 4;
  const from = new Uint32Array(boxes.buffer, boxes.byteOffset, boxes.length / 4);
  const out = new Uint32Array(words);
  for (let i = 0; i < list.length * 8; i++) {
    // Every box is touched, in the list or not: the time does not depend on the list.
    const mask = -((list[i >> 3] >> (i & 7)) & 1);
    const at = i * words;
    for (let w = 0; w < words; w++) out[w] ^= from[at + w] & mask;
  }
  return new Uint8Array(out.buffer);
}
