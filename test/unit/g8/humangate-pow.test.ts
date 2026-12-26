/** The work of the human check, done in the browser (lib/g8/humanGatePow.ts) and checked by the server (lib/g8/humanGate.ts). */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { checkPow } from '@/lib/g8/humanGate';
import { powInline } from '@/lib/g8/humanGateClient';
import { leadingZeroBits } from '@/lib/g8/humanGateMath';
import { tryPow } from '@/lib/g8/humanGatePow';

const seed = fc.stringMatching(/^[0-9a-f]{64}$/);
/** The old way, with another SHA-256: hash the whole text of each number. */
function slowly(seedHex: string, difficulty: number, from: number, count: number): string | null {
  for (let n = from; n < from + count; n++) if (leadingZeroBits(createHash('sha256').update(`${seedHex}:${n}`).digest()) >= difficulty) return String(n);
  return null;
}

describe('the work of the human check', () => {
  it('finds the same number as OpenSSL, wherever it starts and however many digits it has', () => {
    fc.assert(fc.property(seed, fc.constantFrom(0, 1, 8, 95, 995, 9_990, 99_990, 999_995, 9_999_999), fc.integer({ min: 0, max: 7 }), (s, from, d) => {
      expect(tryPow(s, d, from, 300)).toBe(slowly(s, d, from, 300));
    }), { numRuns: 150 });
  });
  it('gives null when none of them works, and tries exactly the ones it was asked for', () => {
    const s = 'a3f1'.repeat(16), first = Number(slowly(s, 10, 0, 1_000_000));
    expect(tryPow(s, 10, 0, first)).toBeNull();
    expect(tryPow(s, 10, 0, first + 1)).toBe(String(first));
    expect(tryPow(s, 10, first, 1)).toBe(String(first));
  });
  it('the server takes it, and the page without a worker finds the same one', async () => {
    const s = '7c'.repeat(32), nonce = await powInline(s, 12);
    expect(nonce).toBe(slowly(s, 12, 0, 1_000_000));
    expect(checkPow(s, nonce, 12)).toBe(true);
  });
  it('the worker does not wait between attempts: an await there made it half as fast', () => {
    const worker = readFileSync('lib/g8/humanGatePow.worker.ts', 'utf8');
    expect(worker).toContain('tryPow(');
    expect(worker).not.toMatch(/await|async|subtle/);
  });
});
