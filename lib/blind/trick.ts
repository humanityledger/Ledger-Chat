/**
 * The trick of the blind mailboxes with eight boxes, small enough to do by eye (/lab). The same sums as lib/blind/hall.ts, with
 * a drawing of 8 by 8 squares in each box instead of a sealed envelope.
 */
/** Eight rows of eight squares, one byte each; the highest bit is the square on the left. */
export type Drawing = Uint8Array;
export const TRICK_BOXES = 8;

const draw = (rows: string): Drawing => Uint8Array.from(rows.trim().split(/\s+/), (r) => parseInt(r.replace(/#/g, '1').replace(/\./g, '0'), 2));

export const DRAWINGS: readonly { name: string; ink: Drawing }[] = [
  { name: 'Heart', ink: draw('.##..##. ######## ######## ######## .######. ..####.. ...##... ........') },
  { name: 'Key', ink: draw('........ .###.... #...#... #...#### #...#.## .###..#. ........ ........') },
  { name: 'House', ink: draw('...##... ..####.. .######. ######## .######. .##..##. .##..##. .##..##.') },
  { name: 'Moon', ink: draw('..####.. .###.... ###..... ###..... ###..... .###...# ..#####. ........') },
  { name: 'Fish', ink: draw('........ ..###..# .#####.# #.###### ######## .#####.# ..###..# ........') },
  { name: 'Cup', ink: draw('........ ######.. ######## ######.# ######## ######.. .####... ........') },
  { name: 'Umbrella', ink: draw('...##... .######. ######## ######## ...#.... ...#.... .#.#.... .###....') },
  { name: 'Tree', ink: draw('...##... ..####.. .######. ..####.. .######. ######## ...##... ...##...') },
];

/** A list of boxes: bit i set, box i is in it. */
export type List = number;
export const inTrickList = (list: List, box: number): boolean => ((list >> box) & 1) === 1;

/** Two lists for one box: a coin for each box, and the same coins with that box turned over. Either list alone is only coins. */
export function askFor(box: number, coins: number = crypto.getRandomValues(new Uint8Array(1))[0]): [List, List] {
  if (!Number.isInteger(box) || box < 0 || box >= TRICK_BOXES) throw new RangeError('no such box');
  return [coins & 0xff, (coins ^ (1 << box)) & 0xff];
}

/** One drawing over another: where two ink squares meet, they cancel. */
export const over = (a: Drawing, b: Drawing): Drawing => a.map((row, i) => row ^ b[i]);

/** What a server answers: every drawing of its list, one over another. */
export const answerTo = (list: List): Drawing => DRAWINGS.reduce((sum, d, i) => (inTrickList(list, i) ? over(sum, d.ink) : sum), new Uint8Array(8) as Drawing);
