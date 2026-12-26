/**
 * The work of the human check, one attempt after another without waiting (26 Dec 2026): sha256(seed ":" n) with `difficulty`
 * leading zero bits, the same question lib/g8/humanGate.ts checks.
 *
 * The 64 characters of the seed fill exactly one block of SHA-256, so its state is worked out once and each attempt costs one
 * block and no promise. Until today every attempt was two blocks and an `await crypto.subtle.digest`. The hash is @noble/hashes,
 * the one the rest of the app uses.
 */
import { sha256 } from '@noble/hashes/sha256';
import { leadingZeroBits } from '@/lib/g8/humanGateMath';

/** Tries `count` numbers from `from`. The one that works, or null. */
export function tryPow(seedHex: string, difficulty: number, from: number, count: number): string | null {
  const start = sha256.create().update(new TextEncoder().encode(seedHex));
  let work = start.clone();
  const out = new Uint8Array(32);
  let digits = String(from);
  let tail = new Uint8Array(digits.length + 1);
  const write = () => { tail[0] = 58; for (let i = 0; i < digits.length; i++) tail[i + 1] = digits.charCodeAt(i); };
  write();
  for (let n = from; n < from + count; n++) {
    work = start._cloneInto(work);
    work.update(tail).digestInto(out);
    if (leadingZeroBits(out) >= difficulty) return String(n);
    // The next number, written over the last one: turning it into text each time costs more than the hash of a slow phone allows.
    let i = tail.length - 1;
    while (i > 0 && tail[i] === 57) tail[i--] = 48;
    if (i > 0) tail[i]++;
    else { digits = String(n + 1); tail = new Uint8Array(digits.length + 1); write(); }
  }
  return null;
}
