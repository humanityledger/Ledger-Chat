/**
 * A 429 says when to come back (26 Dec 2026). Without `Retry-After` the app guesses, and a crowd that was refused at the same
 * second comes back at the same second (lib/net/retry.ts honours the header).
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { retryAfter, retryIn } from '@/lib/security/retryAfter';

const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.ts$/.test(e.name) ? [path.join(d, e.name)] : []));

/** Each call that answers 429, whole: from its name to its closing parenthesis. */
export function answers429(src: string): { line: number; call: string }[] {
  const out: { line: number; call: string }[] = [];
  for (const m of src.matchAll(/\b429\b/g)) {
    const at = m.index!, before = src.slice(0, at), line = src.slice(before.lastIndexOf('\n') + 1).split('\n')[0];
    if (/^\s*(\*|\/\/|\/\*)/.test(line) || /[=!]== $/.test(before) || /\/\/[^'"`]*$/.test(before.slice(before.lastIndexOf('\n') + 1))) continue;
    let open = at, depth = 0;
    while (open > 0) { open--; if (src[open] === ')') depth++; else if (src[open] === '(' && depth-- === 0) break; }
    let end = open; depth = 0;
    do { if (src[end] === '(') depth++; else if (src[end] === ')') depth--; end++; } while (depth > 0 && end < src.length);
    const name = /[\w.]+$/.exec(src.slice(0, open).replace(/<[^<>]*>$/, ''))?.[0] ?? '';
    out.push({ line: before.split('\n').length, call: name + src.slice(open, end) });
  }
  return out;
}
/** `fail(429, …)` in a file whose `fail` puts the header itself. */
const helperPutsIt = (src: string, call: string) => {
  const name = /^\w+/.exec(call)![0], from = src.search(new RegExp(`(?:function|const) ${name}\\b`));
  return from >= 0 && /status === 429 \? retryIn\(/.test(src.slice(from, from + 600));
};

describe('every 429 says when to come back', () => {
  it('in every route, in the middleware and in the shared helpers', () => {
    const files = [...walk('app/api'), 'middleware.ts', 'lib/middleware/apiAuth.ts', 'lib/security/rateLimiter.ts'];
    let seen = 0;
    const without = files.flatMap((f) => {
      const src = readFileSync(f, 'utf8');
      return answers429(src).filter(({ call }) => { seen++; return !/Retry-After|\bretry(?:After|In)\(/.test(call) && !helperPutsIt(src, call); }).map(({ line, call }) => `${f}:${line} ${call.slice(0, 90)}`);
    });
    expect(without).toEqual([]);
    expect(seen).toBeGreaterThan(80); // it is looking at the routes, not at an empty list
  });
  it('and this test sees one that does not', () => {
    const bad = "if (!rl.allowed) return NextResponse.json({ error: f('x') }, { status: 429 });\nif (r.status === 429) x();\n// 429 in a comment\nreturn fail(429, 'BUSY');";
    expect(answers429(bad).map((a) => a.call)).toEqual(["NextResponse.json({ error: f('x') }, { status: 429 })", "fail(429, 'BUSY')"]);
  });
});

describe('the header', () => {
  afterEach(() => { vi.useRealTimers(); });
  const now = 1_800_000_000;
  it('counts the seconds left, never less than one', () => {
    vi.useFakeTimers(); vi.setSystemTime(now * 1000);
    expect(retryAfter({ resetAt: now + 42 })).toEqual({ 'Retry-After': '42' });
    expect(retryAfter({ resetAt: now - 5 })).toEqual({ 'Retry-After': '1' });
  });
  it('with two limits, it is the one that refused: coming back for the other would be refused again', () => {
    vi.useFakeTimers(); vi.setSystemTime(now * 1000);
    expect(retryAfter({ allowed: true, resetAt: now + 900 }, { allowed: false, resetAt: now + 30 })).toEqual({ 'Retry-After': '30' });
    expect(retryAfter({ allowed: false, resetAt: now + 10 }, { allowed: false, resetAt: now + 600 })).toEqual({ 'Retry-After': '600' });
  });
  it('is always a whole number of seconds', () => {
    expect(retryIn(12.2)).toEqual({ 'Retry-After': '13' });
    expect(retryIn(-3)).toEqual({ 'Retry-After': '1' });
    expect(retryIn(NaN)).toEqual({ 'Retry-After': '60' });
  });
});
