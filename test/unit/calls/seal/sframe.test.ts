/** SFrame against the vectors of RFC 9605, and what must never be accepted. */
import { describe, expect, it } from 'vitest';
import { decodeHeader, encodeHeader, MAX_COUNTER, openFrame, sealFrame, streamKey } from '@/lib/calls/seal/sframe';
import rfc from './rfc9605.json';

const un = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const hex = (u: Uint8Array) => [...u].map((x) => x.toString(16).padStart(2, '0')).join('');

describe('SFrame, RFC 9605', () => {
  it('writes and reads every official header a number can hold', () => {
    let seen = 0;
    for (const [kid, ctr, encoded] of rfc.header as [number, number, string][]) {
      if (!Number.isSafeInteger(kid) || !Number.isSafeInteger(ctr)) continue; // 2^53 and beyond: never used here
      seen += 1;
      expect(hex(encodeHeader(kid, ctr))).toBe(encoded);
      expect(decodeHeader(un(encoded + 'ff'))).toEqual({ kid, ctr, length: encoded.length / 2 });
    }
    expect(seen).toBeGreaterThan(150);
  });
  it('gives the official result of AES_256_GCM_SHA512_128, and opens it', async () => {
    const v = rfc.aes256gcm;
    const k = await streamKey(un(v.base_key), v.kid, ['encrypt', 'decrypt']);
    expect(hex(k.salt)).toBe(v.sframe_salt);
    expect(hex(await sealFrame(k, v.ctr, un(v.metadata), un(v.pt)))).toBe(v.ct);
    expect(hex((await openFrame(() => k, un(v.metadata), un(v.ct)))!)).toBe(v.pt);
  });
  it('one changed bit, another kind of stream, another key: nothing comes out', async () => {
    const base = crypto.getRandomValues(new Uint8Array(32)); const audio = Uint8Array.of(1); const video = Uint8Array.of(2);
    const k = await streamKey(base, 3, ['encrypt', 'decrypt']); const other = await streamKey(base, 4, ['decrypt']);
    const frame = crypto.getRandomValues(new Uint8Array(80)); const sealed = await sealFrame(k, 70_000, audio, frame);
    expect(sealed.length - frame.length).toBe(1 + 3 + 16);
    expect(hex((await openFrame(() => k, audio, sealed))!)).toBe(hex(frame));
    expect(await openFrame(() => k, video, sealed)).toBeNull();
    expect(await openFrame(() => other, audio, sealed)).toBeNull();
    for (let i = 0; i < sealed.length; i++) { const bad = Uint8Array.from(sealed); bad[i] ^= 1; expect(await openFrame(() => k, audio, bad), `byte ${i}`).toBeNull(); }
    for (const n of [0, 1, 5, 19]) expect(await openFrame(() => k, audio, sealed.subarray(0, n))).toBeNull();
  });
  it('a header that is not in its shortest form is refused, and the counter has an end', async () => {
    expect(decodeHeader(un('0807'))).toBeNull(); // counter 7 written long
    expect(decodeHeader(un('090009'))).toBeNull(); // a zero in front
    expect(decodeHeader(un('0f01'))).toBeNull(); // cut short
    const k = await streamKey(new Uint8Array(32), 0, ['encrypt']);
    await expect(sealFrame(k, MAX_COUNTER + 1, new Uint8Array(0), new Uint8Array(1))).rejects.toThrow('SEAL_COUNTER');
  });
});
