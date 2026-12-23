/**
 * One conversation over boxes that are always full: an envelope per round each way, sealed with a key that is used once and
 * forgotten, and words that are sent again until the other side says it has them.
 *
 * Keys: the two people share 32 random bytes that never pass through a server (a QR code, face to face). Each direction has
 * its own chain, HKDF-SHA-256 forward only, so a phone taken today does not open the envelopes of yesterday. It does not heal
 * after being copied, as MLS does: this is a laboratory, and the envelope is not a replacement for MLS (it would carry MLS).
 */
import { gcm } from '@noble/ciphers/aes';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { utf8ToBytes } from '@noble/hashes/utils';
import { BOX } from './params';

const derive = (key: Uint8Array, label: string) => hkdf(sha256, key, undefined, utf8ToBytes(`ledger-chat blind mailboxes v1 ${label}`), 32);
/** 1,024 rounds to an epoch, so that catching up after a week away is quick. */
const EPOCH = 1024;

/** A key per round, forward only. Asking for a round that has passed is an error, never a second use. */
export class Chain {
  private epoch: number;
  private nextEpoch: Uint8Array;
  private at: number;
  private key: Uint8Array;

  constructor(root: Uint8Array, first: number) {
    this.epoch = Math.floor(first / EPOCH);
    this.nextEpoch = derive(root, 'epoch');
    this.key = derive(root, 'round');
    this.at = this.epoch * EPOCH;
    this.skipTo(first);
  }

  private skipTo(round: number) {
    while (this.epoch < Math.floor(round / EPOCH)) {
      this.key = derive(this.nextEpoch, 'round');
      this.nextEpoch = derive(this.nextEpoch, 'epoch');
      this.epoch += 1;
      this.at = this.epoch * EPOCH;
    }
    while (this.at < round) { this.key = derive(this.key, 'next'); this.at += 1; }
  }

  take(round: number): Uint8Array {
    if (round < this.at) throw new Error('that key is gone');
    this.skipTo(round);
    const now = derive(this.key, 'envelope');
    this.key = derive(this.key, 'next');
    this.at += 1;
    return now;
  }
}

const HEAD = 12;
export const WORDS = BOX - 12 - 16 - HEAD;
const MAX_PARTS = 64;
export const MAX_TEXT = WORDS * MAX_PARTS;

/** Text cut where a letter ends, never inside one. */
export function cut(text: string): Uint8Array[] {
  const all = utf8ToBytes(text);
  if (!all.length) return [];
  if (all.length > MAX_TEXT) throw new RangeError('too long');
  const parts: Uint8Array[] = [];
  for (let i = 0; i < all.length;) {
    let end = Math.min(all.length, i + WORDS);
    while (end < all.length && (all[end] & 0xc0) === 0x80) end--;
    parts.push(all.slice(i, end));
    i = end;
  }
  return parts;
}

export class Talk {
  private readonly out: Chain;
  private readonly in: Chain;
  /** Parts not yet confirmed; the first is the one on its way. */
  private readonly queue: { seq: number; more: boolean; bytes: Uint8Array; id: number }[] = [];
  private seq = 0;
  private lastId = 0;
  private got = 0;
  private partial: Uint8Array[] = [];

  constructor(secret: Uint8Array, readonly side: 'a' | 'b', firstRound: number) {
    if (secret.length !== 32) throw new RangeError('the secret has 32 bytes');
    this.out = new Chain(derive(secret, side === 'a' ? 'a to b' : 'b to a'), firstRound);
    this.in = new Chain(derive(secret, side === 'a' ? 'b to a' : 'a to b'), firstRound);
  }

  /** Puts a text in the queue. The number identifies it in `sent`. */
  say(text: string): number {
    const parts = cut(text);
    if (!parts.length) return 0;
    const id = ++this.lastId;
    parts.forEach((bytes, i) => this.queue.push({ seq: ++this.seq, more: i < parts.length - 1, bytes, id }));
    return id;
  }

  get waiting(): number { return new Set(this.queue.map((q) => q.id)).size; }

  /** The envelope of a round: always the same size, with words in it or not. */
  seal(round: number): Uint8Array {
    const inside = new Uint8Array(BOX - 12 - 16);
    const view = new DataView(inside.buffer);
    const now = this.queue[0];
    view.setUint32(0, now?.seq ?? 0);
    view.setUint32(4, this.got);
    inside[8] = now?.more ? 1 : 0;
    inside[9] = now?.bytes.length ?? 0;
    if (now) inside.set(now.bytes, HEAD);
    const nonce = crypto.getRandomValues(new Uint8Array(12));
    const box = new Uint8Array(BOX);
    box.set(nonce);
    box.set(gcm(this.out.take(round), nonce).encrypt(inside), 12);
    return box;
  }

  /** What came in the other person's box on a round. Null: it does not open, they were away. */
  open(round: number, box: Uint8Array): { texts: string[]; confirmed: number[] } | null {
    const key = this.in.take(round);
    let inside: Uint8Array;
    try { inside = gcm(key, box.subarray(0, 12)).decrypt(box.subarray(12)); } catch { return null; }
    const view = new DataView(inside.buffer, inside.byteOffset);
    const seq = view.getUint32(0);
    const ack = view.getUint32(4);
    const confirmed: number[] = [];
    while (this.queue.length && this.queue[0].seq <= ack) {
      const done = this.queue.shift()!;
      if (!done.more) confirmed.push(done.id);
    }
    const texts: string[] = [];
    if (seq === this.got + 1 && inside[9] <= WORDS) {
      this.got = seq;
      this.partial.push(inside.slice(HEAD, HEAD + inside[9]));
      if (!inside[8]) { texts.push(new TextDecoder().decode(join(this.partial))); this.partial = []; }
      else if (this.partial.length > MAX_PARTS) this.partial = [];
    }
    return { texts, confirmed };
  }
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
