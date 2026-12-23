/**
 * A phone in the hall. On every round it does the same, talking or not: seals all of its boxes, asks for as many, one list to
 * each server, and sends it all at once BEFORE looking at anything that arrives, so when it sends says nothing about what it
 * received. A place with no conversation holds a decoy that does the same work. Sizes, order and number never change.
 */
import { sha256 } from '@noble/hashes/sha2';
import { BOX, BOXES_PER_PERSON } from './params';
import { makeKeys } from './dpf';
import { Talk } from './talk';

export interface Door { read(round: number, keys: Uint8Array[]): Promise<{ digest: Uint8Array; answers: Uint8Array[] }> }
export interface LeadDoor extends Door {
  join(wordHash: Uint8Array): Promise<number[]>;
  write(round: number, first: number, word: Uint8Array, envelopes: Uint8Array): Promise<void>;
}

export type BlindEvent =
  | { type: 'text'; talk: number; text: string }
  | { type: 'confirmed'; talk: number; id: number }
  | { type: 'here'; talk: number; here: boolean }
  /** The two servers did not read from the same hall: one of them is wrong or lying. The phone stops. */
  | { type: 'differs' };

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
/** 0 to 2^bits - 1, all equally likely. */
const anyBox = (bits: number) => { const r = random(4); return new DataView(r.buffer).getUint32(0) >>> (32 - bits); };
const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

export class BlindClient {
  private readonly word = random(32);
  private readonly talks: ({ talk: Talk; box: number; here: boolean } | null)[] = new Array(BOXES_PER_PERSON).fill(null);
  /** A conversation with nobody, for each place that has none. */
  private readonly decoys: (Talk | null)[] = new Array(BOXES_PER_PERSON).fill(null);
  boxes: number[] = [];
  stopped = false;

  constructor(
    private readonly bits: number,
    private readonly lead: LeadDoor,
    private readonly second: Door,
    private readonly tell: (e: BlindEvent) => void = () => {},
    /** Rounds between sealing and reading: 1 on one machine, 2 across a network. */
    private readonly behind = 1,
  ) {}

  async join(): Promise<void> { this.boxes = await this.lead.join(sha256(this.word)); }

  /** Starts a conversation in place `i`. `theirs` is the other person's box for it. */
  talk(i: number, secret: Uint8Array, side: 'a' | 'b', theirs: number, firstRound: number): void {
    if (i < 0 || i >= BOXES_PER_PERSON || this.talks[i]) throw new RangeError('that place is taken');
    this.talks[i] = { talk: new Talk(secret, side, firstRound), box: theirs, here: false };
  }

  say(i: number, text: string): number { return this.talks[i]?.talk.say(text) ?? 0; }

  /** The whole of a round. */
  async step(round: number): Promise<void> {
    if (this.stopped) return;
    const from = round - this.behind;
    const envelopes = new Uint8Array(BOX * BOXES_PER_PERSON);
    const pairs = this.talks.map((t, i) => {
      const talk = t?.talk ?? (this.decoys[i] ??= new Talk(random(32), 'a', from));
      envelopes.set(talk.seal(round), i * BOX);
      const any = anyBox(this.bits);
      return makeKeys(this.bits, t?.box ?? any);
    });
    const [one, two] = await Promise.all([
      this.lead.read(from, pairs.map((p) => p[0])).catch(() => null),
      this.second.read(from, pairs.map((p) => p[1])).catch(() => null),
      this.lead.write(round, this.boxes[0], this.word, envelopes).catch(() => undefined),
    ]);
    if (!one || !two) return;
    if (!equal(one.digest, two.digest)) { this.stopped = true; this.tell({ type: 'differs' }); return; }
    this.talks.forEach((t, i) => {
      if (!t) return;
      let got: ReturnType<Talk['open']> = null;
      try { got = t.talk.open(from, one.answers[i].map((x, k) => x ^ two.answers[i][k])); } catch { return; /* a round before the first one */ }
      if (!!got !== t.here) { t.here = !!got; this.tell({ type: 'here', talk: i, here: t.here }); }
      got?.confirmed.forEach((id) => this.tell({ type: 'confirmed', talk: i, id }));
      got?.texts.forEach((text) => this.tell({ type: 'text', talk: i, text }));
    });
  }
}
