import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { isSafeJson, readJson } from '@/lib/security/readJson';

const post = (body?: BodyInit, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/x', { method: 'POST', body, headers, ...(body instanceof ReadableStream ? { duplex: 'half' } : {}) } as RequestInit);
const status = async (body?: BodyInit, opts = {}) => (await readJson(post(body), opts)).refused?.status ?? 200;

describe('readJson', () => {
  it('returns the object exactly as it was sent', async () => {
    const key = fc.string().filter((k) => !['__proto__', 'constructor', 'prototype'].includes(k) && !k.includes('\u0000'));
    const leaf = fc.oneof(fc.string().filter((s) => !s.includes('\u0000')), fc.integer(), fc.boolean(), fc.constant(null));
    await fc.assert(fc.asyncProperty(fc.dictionary(key, fc.oneof(leaf, fc.array(leaf))), async (o) => {
      const text = JSON.stringify(o);
      expect((await readJson(post(text), { maxBytes: 1e6 })).body).toEqual(JSON.parse(text));
    }), { seed: 20261223, numRuns: 300 });
  });

  it('answers every other JSON value and every broken text with 400, never a throw', async () => {
    for (const bad of ['null', '[]', '7', '"x"', 'true', '{"a":', '', '{}{}']) expect(await status(bad), bad).toBe(400);
    await fc.assert(fc.asyncProperty(fc.uint8Array({ maxLength: 200 }), async (b) => {
      expect([200, 400]).toContain(await status(b as unknown as BodyInit));
    }), { seed: 20261223, numRuns: 300 });
    expect(await status(new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d]) as unknown as BodyInit)).toBe(400);
  });

  it('accepts an empty request only when the route says the body is optional', async () => {
    expect(await status(undefined)).toBe(400);
    expect((await readJson(post(), { allowEmpty: true })).body).toEqual({});
    expect(await status('null', { allowEmpty: true })).toBe(400);
  });

  it('counts bytes, and the limit itself is allowed', async () => {
    const text = JSON.stringify({ a: 'é'.repeat(10) }); // 28 bytes, 18 characters
    expect(await status(text, { maxBytes: 28 })).toBe(200);
    expect(await status(text, { maxBytes: 27 })).toBe(413);
  });

  it('stops reading a stream without a declared length once it passes the limit', async () => {
    let sent = 0; let cancelled = false;
    const endless = new ReadableStream({ pull(c) { sent += 1024; c.enqueue(new Uint8Array(1024).fill(32)); }, cancel() { cancelled = true; } });
    expect((await readJson(post(endless), { maxBytes: 10_240 })).refused?.status).toBe(413);
    expect(cancelled).toBe(true);
    expect(sent).toBeLessThan(20_000);
  });

  it('refuses a declared length over the limit before reading', async () => {
    let read = false;
    const req = { headers: new Headers({ 'content-length': '101' }), get body() { read = true; return null; } } as unknown as Request;
    expect((await readJson(req, { maxBytes: 100 })).refused?.status).toBe(413);
    expect(read).toBe(false);
    expect(await (await readJson(req, { maxBytes: 100 })).refused!.json()).toMatchObject({ code: 'TOO_LARGE' });
    // Exactly the limit is not refused for its size.
    expect((await readJson(req, { maxBytes: 101 })).refused?.status).toBe(400);
  });

  it('limits depth, at the exact level, without exhausting the stack', async () => {
    const nest = (n: number) => '{"a":'.repeat(n) + '1' + '}'.repeat(n);
    expect(await status(nest(20))).toBe(200);
    expect(await status(nest(21))).toBe(400);
    expect(await status(nest(9_000), { maxBytes: 1e6 })).toBe(400);
    expect(isSafeJson(JSON.parse('['.repeat(100_000) + ']'.repeat(100_000)), 1e9)).toBe(true);
  });

  it('refuses prototype keys and NUL at any level', async () => {
    for (const k of ['__proto__', 'constructor', 'prototype']) {
      expect(await status(`{"${k}":1}`), k).toBe(400);
      expect(await status(`{"a":[{"${k}":{}}]}`), k).toBe(400);
    }
    expect(await status('{"a":["\\u0000"]}')).toBe(400);
    expect(await status('{"a\\u0000":1}')).toBe(400);
    expect(await status('{"a":"constructor"}')).toBe(200);
  });
});
