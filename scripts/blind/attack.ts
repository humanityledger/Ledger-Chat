/**
 * npm run blind:attack                 we attack our own blind mailboxes (docs/research/BLIND_MAILBOXES.md)
 *
 * The attacker holds ONE server and keeps everything it receives. The question is always the same: this person is reading the
 * box of one of two people; which one? Not knowing is 50 %. An attack that finds nothing proves little unless the same
 * attacker wins where winning is possible, so every blind result comes with cases it must win.
 *
 * What it does not prove: that no better attacker exists. The proof of the lists is in the paper they come from (Boyle, Gilboa
 * and Ishai, 2016); this looks for mistakes in our code and measures what the technique does not hide.
 */
import { pathToFileURL } from 'node:url';
import { BOX, BOXES_PER_PERSON } from '../../lib/blind/params';
import { makeKeys, openKey } from '../../lib/blind/dpf';
import { Talk } from '../../lib/blind/talk';

const inList = (list: Uint8Array, box: number) => (list[box >> 3] >> (box & 7)) & 1;
const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const upTo = (n: number) => Math.floor(Math.random() * n);

/** Right answers of `times`, and where 99 of every 100 runs of pure luck fall. */
export interface Score { right: number; times: number; share: number; luck: [number, number] }
export const score = (right: number, times: number): Score => {
  const off = (2.576 * Math.sqrt(0.25 / times));
  return { right, times, share: right / times, luck: [0.5 - off, 0.5 + off] };
};
export const isLuck = (s: Score) => s.share >= s.luck[0] && s.share <= s.luck[1];

/** What a phone sends in a round for the box it wants. The honest one is `makeKeys`; the others are mistakes to be caught. */
export type Ask = (bits: number, box: number) => [Uint8Array, Uint8Array];
export const honest: Ask = (bits, box) => { const [a, b] = makeKeys(bits, box); return [openKey(bits, a), openKey(bits, b)]; };
/** The box asked for is in the first list `extra` more often than half of the times. */
const careless = (extra: number): Ask => (bits, box) => {
  for (;;) { const [a, b] = honest(bits, box); if (inList(a, box) || Math.random() > extra * 2) return [a, b]; }
};

/** Counts, over many rounds, in how many lists each of the two suspects appears. */
export function byLists(times: number, rounds: number, bits: number, ask: Ask, side: 0 | 1): Score {
  let right = 0;
  for (let t = 0; t < times; t++) {
    const two = [upTo(2 ** bits), upTo(2 ** bits)];
    while (two[1] === two[0]) two[1] = upTo(2 ** bits);
    const truth = upTo(2);
    let lead = 0;
    for (let r = 0; r < rounds; r++) { const l = ask(bits, two[truth])[side]; lead += inList(l, two[0]) - inList(l, two[1]); }
    const said = lead === 0 ? upTo(2) : lead > 0 ? 0 : 1;
    if (said === truth) right++;
  }
  return score(right, times);
}

/** Learns, from keys it makes itself, how often each byte appears in each position for each suspect, and then judges new ones. */
export function byLearning(lessons: number, exams: number, bits: number, side: 0 | 1, leak = false): Score {
  const two = [3, 2 ** bits - 5];
  const key = (who: number) => { const k = makeKeys(bits, two[who])[side].slice(); if (leak) k[20] = (k[20] & 0xfe) | who; return k; };
  const size = key(0).length;
  const seen = [new Float64Array(size * 256).fill(1), new Float64Array(size * 256).fill(1)];
  for (let i = 0; i < lessons; i++) for (const who of [0, 1]) key(who).forEach((v, at) => { seen[who][at * 256 + v]++; });
  let right = 0;
  for (let i = 0; i < exams; i++) {
    const truth = upTo(2);
    let lean = 0;
    key(truth).forEach((v, at) => { lean += Math.log(seen[0][at * 256 + v] / seen[1][at * 256 + v]); });
    if ((lean > 0 ? 0 : 1) === truth) right++;
  }
  return score(right, exams);
}

/** Both servers put their lists together. */
export function together(times: number, bits: number): Score {
  let right = 0;
  for (let t = 0; t < times; t++) {
    const box = upTo(2 ** bits);
    const [a, b] = honest(bits, box);
    if (a.reduce((found, v, i) => (v === b[i] ? found : i * 8 + Math.log2(v ^ b[i])), -1) === box) right++;
  }
  return score(right, times);
}

/** Is this envelope a conversation or noise? By how far its bytes are from evenly spread, and by its size. */
export function talkingOrSilent(times: number): Score {
  let right = 0;
  const talk = new Talk(rnd(32), 'a', 1);
  const spread = (e: Uint8Array) => { const n = new Array(16).fill(0); e.forEach((v) => { n[v >> 4]++; n[v & 15]++; }); return n.reduce((s, x) => s + (x - e.length / 8) ** 2, 0); };
  for (let r = 1; r <= times; r++) {
    const truth = upTo(2);
    if (truth && !talk.waiting) talk.say('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    const e = truth ? talk.seal(r) : rnd(BOX);
    if (e.length !== BOX) return score(times, times);
    const usual = 30 * (BOX * 2) / 32; // the middle of the spread of pure noise
    if ((spread(e) > usual ? 1 : 0) === truth) right++;
  }
  return score(right, times);
}

/**
 * What the technique does NOT hide: when each phone is there. Two people who talk tend to open the application at the same time,
 * and a server counts coincidences. `together` is how often the second opens because the first one did. Everyone guesses the
 * person with the most coincidences; luck is 1 in people - 1.
 */
export function byPresence(people: number, days: number, opensPerDay: number, answers: number, always = false): number {
  const slots = 24 * 12; // five minutes
  const there = Array.from({ length: people }, () => new Uint8Array(days * slots));
  const open = (who: number, at: number) => { for (let i = at; i < Math.min(at + 2, there[who].length); i++) there[who][i] = 1; };
  if (always) there.forEach((t) => t.fill(1));
  else for (let who = 0; who < people; who++) for (let i = 0; i < days * opensPerDay; i++) {
    const at = upTo(days * slots);
    open(who, at);
    if (Math.random() < answers) open(who ^ 1, at); // 0 with 1, 2 with 3…
  }
  let right = 0;
  for (let who = 0; who < people; who++) {
    let best: number[] = [], most = -1;
    for (let other = 0; other < people; other++) {
      if (other === who) continue;
      let n = 0;
      for (let i = 0; i < there[who].length; i++) n += there[who][i] & there[other][i];
      if (n > most) { most = n; best = [other]; } else if (n === most) best.push(other);
    }
    if (best[upTo(best.length)] === (who ^ 1)) right++;
  }
  return right / people;
}

const pc = (x: number) => `${(x * 100).toFixed(1)} %`;
const line = (name: string, s: Score, must: 'luck' | 'win') => {
  const ok = must === 'luck' ? isLuck(s) : !isLuck(s) && s.share > 0.5;
  console.log(`${ok ? '  ok ' : 'FAIL '} ${name.padEnd(66)} ${pc(s.share).padStart(8)}  of ${s.times} (luck: ${pc(s.luck[0])} to ${pc(s.luck[1])})`);
  return ok;
};

function main(): void {
  const bits = 10, ok: boolean[] = [];
  console.log('One server, everything it receives. It must not beat luck:');
  ok.push(line('lead: counts lists, 200 rounds of the same conversation', byLists(3000, 200, bits, honest, 0), 'luck'));
  ok.push(line('second: counts lists, 200 rounds of the same conversation', byLists(3000, 200, bits, honest, 1), 'luck'));
  ok.push(line('lead: learns the keys, 40,000 lessons', byLearning(40_000, 20_000, bits, 0), 'luck'));
  ok.push(line('second: learns the keys, 40,000 lessons', byLearning(40_000, 20_000, bits, 1), 'luck'));
  ok.push(line('either: talking or silent, from the envelope', talkingOrSilent(40_000), 'luck'));
  console.log('The same attacker where it can win. If it did not, the lines above would mean nothing:');
  ok.push(line('a phone that asks for its box 5 % too often', byLists(3000, 200, bits, careless(0.05), 0), 'win'));
  ok.push(line('a key with one bit that depends on the box', byLearning(40_000, 20_000, bits, 0, true), 'win'));
  ok.push(line('both servers together', together(3000, bits), 'win'));
  console.log(`What this does not hide: when each phone is there. 64 people, 6 openings a day, luck ${pc(1 / 63)}:`);
  for (const days of [1, 3, 7, 14]) {
    const mean = (f: () => number) => { let s = 0; for (let i = 0; i < 5; i++) s += f(); return s / 5; };
    console.log(`      ${String(days).padStart(2)} days: finds the other one ${pc(mean(() => byPresence(64, days, 6, 0.3))).padStart(7)} of the times; with every phone always there, ${pc(mean(() => byPresence(64, days, 6, 0.3, true)))}`);
  }
  console.log(`(${BOXES_PER_PERSON} boxes per person, ${2 ** bits} boxes in the hall)`);
  // About one run in twenty puts one of the five lines of luck outside its band. Run it again before believing it.
  if (ok.includes(false)) process.exit(1);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
