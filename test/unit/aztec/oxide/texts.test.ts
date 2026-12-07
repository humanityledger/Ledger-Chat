/** Every sentence about an Oxide payment is translated, and the send rules say only sentences on the list. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { ALL_TEXTS, SEND_MESSAGES } from '@/lib/aztec/oxide/texts';

describe('Oxide texts', () => {
  for (const l of ['es', 'ru', 'de', 'zh']) {
    it(`${l}: every one has its translation`, () => {
      const d = JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8'));
      expect(ALL_TEXTS.filter((x) => typeof d[x] !== 'string' || !d[x] || d[x] === x)).toEqual([]);
    });
  }
  it('send.ts has no sentence outside the list', () => {
    // settleCommitted throws only on a programming error, never to a person.
    const src = fs.readFileSync('lib/aztec/oxide/send.ts', 'utf8').split('export async function settleCommitted')[0];
    const said = [...src.matchAll(/(?:fail\('\w+', |SendError\()(?:[^'\n]*\? )?'([^']+)'(?: : '([^']+)')?/g)].flatMap((m) => [m[1], m[2]]).filter((x) => x && / /.test(x));
    expect(said.length).toBeGreaterThan(10);
    for (const x of said) expect(SEND_MESSAGES.some((m) => m === x || m === `${x} Nothing was sent.`), x).toBe(true);
  });
  it('promises nothing that is not true: no "protected", no full privacy from the enclave', () => {
    for (const x of ALL_TEXTS) expect(x).not.toMatch(/protected by|guarantee|fully private|100|safe\b|secure\b/i);
  });
});
