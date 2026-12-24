/** What a log line may say (lib/ops/scrub.ts, lib/logger.ts, lib/ops/errors.ts). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scrub, scrubText } from '@/lib/ops/scrub';
import { logger } from '@/lib/logger';
import { cleanConsole } from '@/lib/ops/console';
import { errorCode, recordServerError } from '@/lib/ops/errors';

const ADDRESS = '0x' + 'a1b2c3d4e5'.repeat(4); const KEY = 'f00d'.repeat(16);
const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIweDEifQ.c2lnbmF0dXJl';
const SECRETS = [ADDRESS, KEY, JWT, 'ana.gomez@example.org', '+34 612 345 678', '203.0.113.42', '2001:db8:85a3::8a2e:370:7334', 'hunter2pass', 'sk-ant-api03-abcdefghij', 'ya29.token-value'];
const LINE = `user ${ADDRESS} (ana.gomez@example.org, +34 612 345 678) from 203.0.113.42 and 2001:db8:85a3::8a2e:370:7334 with Bearer ya29.token-value, ${JWT}, key ${KEY}, sk-ant-api03-abcdefghij at postgresql://app:hunter2pass@db.internal:5432/x and https://a.org/x?token=hunter2pass#hunter2pass`;
const none = (text: string) => SECRETS.filter((x) => text.includes(x));
afterEach(() => { vi.restoreAllMocks(); });

describe('nothing that says who somebody is, or opens something, reaches the log', () => {
  it('in a text', () => { const t = scrubText(LINE); expect(none(t)).toEqual([]); expect(t).toContain('0xa1b2…d4e5'); expect(t).toContain('db.internal'); });
  it('in an object, however deep, and in an error with its cause', () => {
    const e = Object.assign(new Error(LINE, { cause: new Error(LINE) }), { code: 'P2002' });
    const t = JSON.stringify(scrub({ a: { b: [LINE] }, cookie: 'hl_session=1', 'x-api-key': 'k', body: 'hello, how are you', e }));
    expect(none(t)).toEqual([]); expect(t).not.toMatch(/hl_session|how are you/); expect(t).toContain('P2002');
  });
  it('through the logger, in both arguments, and nobody can write a false line', () => {
    const out: string[] = []; for (const k of ['info', 'warn', 'error'] as const) vi.spyOn(console, k).mockImplementation((s: string) => { out.push(s); });
    logger.info(LINE, { who: ADDRESS }); logger.warn({ msg: LINE, ip: '203.0.113.42' }); logger.error('x', new Error(LINE)); logger.error('a\n{"level":"info","msg":"false"}', { level: 'info', msg: 'also false' });
    expect(out.map((l) => none(l))).toEqual([[], [], [], []]); expect(out.every((l) => !l.includes('\n'))).toBe(true);
    expect(JSON.parse(out[3])).toMatchObject({ level: 'error', msg: 'a {"level":"info","msg":"false"}' });
  });
  it('through the console, whoever writes: our code, Next.js or a dependency', () => {
    const out: string[] = []; const c = Object.fromEntries(['log', 'info', 'warn', 'error', 'debug', 'trace'].map((m) => [m, (...a: unknown[]) => { out.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); }])) as unknown as Console;
    cleanConsole(c);
    const e = Object.assign(new TypeError(LINE, { cause: new Error(LINE) }), { code: 'E_X' });
    c.error(e); c.warn('[Chat] failed:', LINE, { who: ADDRESS, cookie: 'hl_session=1' }); c.log(LINE); c.error('x', undefined, null, 3, [e]);
    expect(out.map(none)).toEqual([[], [], [], []]); expect(out[0]).toMatch(/^TypeError: user 0xa1b2.*\(E_X\).* \| at /);
  });
  it('what is usual to read stays: routes, ids of errors, counts', () => {
    expect(scrubText('GET /api/chat/[id] failed 3 times in 120 ms (P2002, ECONNRESET) v2026-12-24')).toBe('GET /api/chat/[id] failed 3 times in 120 ms (P2002, ECONNRESET) v2026-12-24');
  });
  it('a circular object, one of 50 MB and one that refuses to be read end soon', () => {
    const c: Record<string, unknown> = { big: 'x '.repeat(25e6), bytes: new Uint8Array(1e6) }; c.self = c; Object.defineProperty(c, 'no', { enumerable: true, get() { throw new Error('no'); } });
    const t0 = performance.now(); const s = JSON.stringify(scrub(c)); expect(s.length).toBeLessThan(10_000); expect(s).toContain('[circular]'); expect(performance.now() - t0).toBeLessThan(2_000);
  });
  it('hostile texts do not make it slow: twice the length, not many times the work', () => {
    for (const piece of ['a@', '0x', '1.1.1.', 'a:', '/?', '+1 ', 'http://a', 'eyJaaaaa.', '-', 'aB1']) {
      const time = (n: number) => { let best = Infinity; for (let i = 0; i < 5; i++) { const t = performance.now(); scrubText(piece.repeat(n)); best = Math.min(best, performance.now() - t); } return best; };
      time(500); expect(time(2_000), piece).toBeLessThan(Math.max(20, time(1_000) * 8));
    }
  });
});

describe('an error of the server can be found again', () => {
  it('one line, with a code that is the same for the same failure and says nothing of the person', async () => {
    const lines: string[] = []; vi.spyOn(console, 'error').mockImplementation((s: string) => { lines.push(s); });
    const make = (who: string) => { const e = new TypeError(`no account ${who}`); e.stack = `TypeError: no account ${who}\n    at load (/app/.next/server/app/api/x/route.js:1:${who.length})`; return e; };
    const at = { method: 'POST', route: '/api/x/[id]', kind: 'route' };
    const a = await recordServerError(make(ADDRESS), at, 60_000); const b = await recordServerError(make('ana.gomez@example.org'), at, 60_000);
    expect(a).toBe(b); expect(a).toMatch(/^[A-HJ-NP-Z3-9]{6}$/); expect(errorCode(make('z'), '/api/other')).not.toBe(a);
    expect(lines).toHaveLength(2); expect(JSON.parse(lines[0])).toMatchObject({ event: 'server_error', code: a, route: '/api/x/[id]', method: 'POST' }); expect(lines.flatMap(none)).toEqual([]);
  });
  it('ten thousand in a minute write ten lines', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined); const e = new RangeError('flood'); e.stack = 'RangeError: flood\n    at flood (/app/x.js:1:1)';
    for (let i = 0; i < 10_000; i++) void recordServerError(e, { method: 'GET', route: '/api/flood', kind: 'route' }, 120_000);
    await new Promise((r) => setTimeout(r, 50)); expect(spy.mock.calls.length).toBe(10);
  });
  it('what is not an error does not break it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const x of [undefined, null, 'text', 5, Object.create(null)]) expect(await recordServerError(x, { method: 'GET', route: '/x', kind: 'route' }, 180_000)).toMatch(/^[A-Z0-9]{6}$/);
  });
});
