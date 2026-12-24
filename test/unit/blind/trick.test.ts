/** The trick of /lab does what the page says it does: real sums, and nothing for one server alone. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { answerTo, askFor, DRAWINGS, inTrickList, over, TRICK_BOXES } from '@/lib/blind/trick';
import { HOURS, WHO_SEES } from '@/components/lab/Explain';

const every = Array.from({ length: 256 }, (_, coins) => coins);
const boxes = Array.from({ length: TRICK_BOXES }, (_, i) => i);

describe('the trick with eight boxes', () => {
  it('eight different drawings of eight rows', () => {
    expect(DRAWINGS).toHaveLength(TRICK_BOXES);
    for (const d of DRAWINGS) expect(d.ink).toHaveLength(8);
    expect(new Set(DRAWINGS.map((d) => d.ink.join())).size).toBe(TRICK_BOXES);
  });

  it('one answer over the other leaves the box asked for, with any coins', () => {
    for (const box of boxes) for (const coins of every) {
      const [one, two] = askFor(box, coins);
      expect(over(answerTo(one), answerTo(two))).toEqual(DRAWINGS[box].ink);
      expect(boxes.filter((b) => inTrickList(one, b) !== inTrickList(two, b))).toEqual([box]);
    }
  });

  it('each server gets every list once, whichever box is wanted: alone it learns nothing', () => {
    for (const box of boxes) for (const server of [0, 1]) {
      expect(every.map((coins) => askFor(box, coins)[server]).sort((a, b) => a - b)).toEqual(every);
    }
  });

  it('an answer that already looks like one of the drawings is rare, as the page says', () => {
    const known = new Set(DRAWINGS.map((d) => d.ink.join()));
    expect(every.filter((list) => known.has(answerTo(list).join())).length / 256).toBeLessThan(0.05);
  });

  it('refuses a box that does not exist', () => {
    for (const bad of [-1, 8, 1.5, NaN]) expect(() => askFor(bad, 0)).toThrow(RangeError);
  });
});

describe('what /lab claims is what the document says', () => {
  const paper = readFileSync('docs/research/BLIND_MAILBOXES.md', 'utf8');
  it('the share of pairs found by the hours, day by day', () => {
    for (const { days, found } of HOURS) expect(paper).toMatch(new RegExp(`\\| ${days} \\| ${String(found).replace('.', '\\.')} % \\|`));
    expect(paper).toContain('luck is 1.6 %');
  });
  it('one server does not learn who you talk to; both together do, and so does the network of today', () => {
    expect(WHO_SEES.find((r) => r.what === 'Who you talk to')?.sees).toEqual([true, false, true]);
    expect(WHO_SEES.filter((r) => r.sees[1] !== r.sees[0])).toHaveLength(1);
    expect(paper).toMatch(/\*\*Both servers together\*\* \| \*\*Who talks to whom\*\*/);
    expect(readFileSync('docs/security/THREAT_MODEL.md', 'utf8')).toMatch(/Who talks to whom, when .* XMTP sees inbox pairs and timing/);
  });
});
