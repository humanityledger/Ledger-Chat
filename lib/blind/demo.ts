/** The hall of /lab: both servers and eight phones inside the page, and the game of playing at being a server. */
import { sha256 } from '@noble/hashes/sha2';
import { BlindClient, type BlindEvent, type LeadDoor } from './client';
import { makeKeys, openKey } from './dpf';
import { Hall } from './hall';
import { BOXES_PER_PERSON } from './params';

export const DEMO_BITS = 8;
const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const upTo = (n: number) => Math.floor(Math.random() * n);
export const inList = (list: Uint8Array, box: number): boolean => ((list[box >> 3] >> (box & 7)) & 1) === 1;

export interface Glass {
  round: number;
  /** What each server received this round from the first person, for the box of the conversation: the list, opened. */
  one: Uint8Array;
  two: Uint8Array;
  /** Bytes each person sent this round to both servers together. */
  sent: number[];
}

/** Eight people; the first two talk. */
export class DemoRoom {
  private readonly halls = [new Hall(DEMO_BITS), new Hall(DEMO_BITS)];
  private readonly people: BlindClient[] = [];
  private readonly last: [Uint8Array[], Uint8Array[]] = [[], []];
  private sent: number[] = [];
  private round = 0;
  /** The box of the second person, where the first one reads. */
  box = 0;

  constructor(private readonly tell: (who: 0 | 1, e: BlindEvent) => void) {}

  private door(server: 0 | 1, who: number): LeadDoor {
    const hall = this.halls[server];
    return {
      join: async (hash) => hall.join(hash),
      read: async (round, keys) => {
        this.last[server][who] = keys[0].slice();
        this.sent[who] += keys.reduce((n, k) => n + k.length, 0);
        return hall.read(round, keys);
      },
      write: async (round, first, word, envelopes) => { this.sent[who] += word.length + envelopes.length; hall.write(round, first, word, envelopes); },
    };
  }

  async open(people = 8): Promise<void> {
    // Boxes nobody uses, so the two who talk are not always the first ones.
    for (let i = upTo(20); i > 0; i--) this.halls[0].join(sha256(rnd(32)));
    for (let i = 0; i < people; i++) {
      const p = new BlindClient(DEMO_BITS, this.door(0, i), this.door(1, i), i < 2 ? (e) => this.tell(i as 0 | 1, e) : undefined);
      await p.join();
      this.people.push(p);
    }
    const secret = rnd(32);
    const [a, b] = this.people;
    a.talk(0, secret, 'a', b.boxes[0], 1);
    b.talk(0, secret, 'b', a.boxes[0], 1);
    this.box = b.boxes[0];
  }

  say(who: 0 | 1, text: string): number { return this.people[who].say(0, text); }

  async turn(): Promise<Glass> {
    const closed = this.halls[0].close();
    if (closed) this.halls[1].accept(closed);
    this.round++;
    this.halls[0].begin(this.round);
    this.sent = this.people.map(() => 0);
    for (const p of this.people) await p.step(this.round);
    return { round: this.round, one: openKey(DEMO_BITS, this.last[0][0]), two: openKey(DEMO_BITS, this.last[1][0]), sent: this.sent };
  }
}

export const SUSPECTS = 5;
/** Somebody reads the box of one of five people. The player is one of the two servers and sees one list per round. */
export class ServerGame {
  readonly boxes: number[] = [];
  private readonly truth = upTo(SUSPECTS);
  readonly counts: number[] = new Array(SUSPECTS).fill(0);
  rounds = 0;
  one: Uint8Array = new Uint8Array(2 ** DEMO_BITS / 8);
  two: Uint8Array = new Uint8Array(2 ** DEMO_BITS / 8);

  constructor() {
    while (this.boxes.length < SUSPECTS) { const b = upTo(2 ** DEMO_BITS / BOXES_PER_PERSON) * BOXES_PER_PERSON; if (!this.boxes.includes(b)) this.boxes.push(b); }
    this.next();
  }

  next(): void {
    const [a, b] = makeKeys(DEMO_BITS, this.boxes[this.truth]);
    this.one = openKey(DEMO_BITS, a);
    this.two = openKey(DEMO_BITS, b);
    this.rounds++;
    this.boxes.forEach((x, i) => { if (inList(this.one, x)) this.counts[i]++; });
  }

  guess(i: number): boolean { return i === this.truth; }
  get answer(): number { return this.truth; }
  /** The best counter: whoever is in the most lists, or in the fewest (either would give it away). */
  best(): number {
    const far = this.counts.map((n) => Math.abs(n - this.rounds / 2));
    const top = Math.max(...far), those = far.flatMap((x, i) => (x === top ? [i] : []));
    return those[upTo(those.length)];
  }
}

/** `games` whole games of `rounds` lists each, played by the counter. How many it gets right. */
export function autoplay(games: number, rounds = 20): number {
  let right = 0;
  for (let g = 0; g < games; g++) { const game = new ServerGame(); for (let r = 1; r < rounds; r++) game.next(); if (game.guess(game.best())) right++; }
  return right;
}
