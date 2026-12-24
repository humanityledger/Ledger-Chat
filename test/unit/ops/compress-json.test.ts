/** A list of one JSON type is read as text, and nothing else changes (lib/ops/compress-json.ts). */
import { describe, expect, it } from 'vitest';
import { readJsonTypeAsText } from '@/lib/ops/compress-json';

describe('the type of what an API answers', () => {
  it('JSON as text; an event stream, a file, several values and other headers as they were', () => {
    const held: Record<string, unknown> = {}; const res = { getHeader: (n: string) => held[n.toLowerCase()] } as any; readJsonTypeAsText(res);
    const read = (n: string, v: unknown) => { held[n.toLowerCase()] = v; return res.getHeader(n); };
    expect(read('Content-Type', ['application/json'])).toBe('application/json'); expect(read('content-type', ['application/json; charset=utf-8'])).toBe('application/json; charset=utf-8');
    for (const v of [['text/event-stream'], ['image/png'], ['application/json', 'x'], 'application/json', undefined]) expect(read('Content-Type', v)).toEqual(v);
    expect(read('Set-Cookie', ['application/json'])).toEqual(['application/json']);
  });
});
