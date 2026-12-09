/** Exits-only switch: only ever restricts, fails closed. */
import { describe, it, expect } from 'vitest';
import {
  parseValueMode, currentValueMode, assertNewValueAllowed, EXITS_ONLY_MESSAGE, VALUE_MODE_UNCONFIRMED_MESSAGE,
  STALE_BUILD_MESSAGE, parseMinBuild, belowFloor, buildEpochOf, pausedMessage, BUILD_FLOOR_TOLERANCE_MS,
} from '@/lib/aztec/value-mode';
import { InvitationNotPostedError } from '@/lib/aztec/agreement-order';

const answer = (status: number, body: unknown) => (async () => ({ ok: status === 200, json: async () => body })) as unknown as typeof fetch;

describe('parseValueMode', () => {
  it('unset or open is open; anything else is exits-only', () => {
    expect(parseValueMode(undefined)).toBe('open');
    expect(parseValueMode('')).toBe('open');
    expect(parseValueMode('open')).toBe('open');
    expect(parseValueMode('exits-only')).toBe('exits-only');
    expect(parseValueMode('OPEN')).toBe('exits-only');
    expect(parseValueMode('paused')).toBe('exits-only');
  });
});

describe('currentValueMode', () => {
  it('follows the server when the build is open', async () => {
    expect(await currentValueMode(answer(200, { mode: 'open' }), 'open')).toEqual({ mode: 'open' });
    expect(await currentValueMode(answer(200, { mode: 'exits-only' }), 'open')).toEqual({ mode: 'exits-only' });
  });
  it('a stricter build wins without asking the server', async () => {
    let asked = false;
    const f = (async () => { asked = true; return { ok: true, json: async () => ({ mode: 'open' }) }; }) as unknown as typeof fetch;
    expect((await currentValueMode(f, 'exits-only')).mode).toBe('exits-only');
    expect(asked).toBe(false);
  });
  it('fails closed on error, non-200 or a malformed answer', async () => {
    const boom = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    expect(await currentValueMode(boom, 'open')).toEqual({ mode: 'exits-only', unconfirmed: true });
    expect(await currentValueMode(answer(500, {}), 'open')).toEqual({ mode: 'exits-only', unconfirmed: true });
    expect(await currentValueMode(answer(200, { mode: 'yes' }), 'open')).toEqual({ mode: 'exits-only', unconfirmed: true });
    expect(await currentValueMode(answer(200, null), 'open')).toEqual({ mode: 'exits-only', unconfirmed: true });
  });
});

describe('assertNewValueAllowed', () => {
  it('passes when open and says why when not', async () => {
    await assertNewValueAllowed(answer(200, { mode: 'open' }), 'open');
    await expect(assertNewValueAllowed(answer(200, { mode: 'exits-only' }), 'open')).rejects.toThrow(EXITS_ONLY_MESSAGE);
    await expect(assertNewValueAllowed(answer(503, {}), 'open')).rejects.toThrow(VALUE_MODE_UNCONFIRMED_MESSAGE);
  });
  it('a pause raised before posting keeps its message through InvitationNotPostedError', async () => {
    let err: unknown;
    try { await assertNewValueAllowed(answer(200, { mode: 'exits-only' }), 'open'); } catch (e) { err = e; }
    expect(new InvitationNotPostedError(err).message).toBe(EXITS_ONLY_MESSAGE);
    expect(new InvitationNotPostedError(new Error('x')).message).toMatch(/could not be posted/);
  });
});

// Build floor (9 Dec 2026): a tab on an older build than the server's floor is exits-only until it reloads.
const T = Date.parse('2026-12-10T12:00:00Z');

describe('buildEpochOf', () => {
  it('reads an epoch in ms and nothing else', () => {
    expect(buildEpochOf(String(T))).toBe(T);
    expect(buildEpochOf(` ${T} `)).toBe(T);
    for (const bad of [undefined, null, '', 'abc', '12', '2026-12-10T12:00:00Z', 1765368000000]) expect(buildEpochOf(bad)).toBeNaN();
  });
});

describe('parseMinBuild', () => {
  it('empty is no floor', () => {
    expect(parseMinBuild(undefined, T)).toEqual({ minBuild: null });
    expect(parseMinBuild('', T)).toEqual({ minBuild: null });
    expect(parseMinBuild('  ', T)).toEqual({ minBuild: null });
  });
  it('"current" is the build the server runs, and invalid when the server does not know it', () => {
    expect(parseMinBuild('current', T)).toEqual({ minBuild: T });
    expect(parseMinBuild('current', Number.NaN)).toEqual({ invalid: true });
  });
  it('accepts a UTC time or an epoch in ms', () => {
    expect(parseMinBuild('2026-12-10T12:00Z', 0)).toEqual({ minBuild: T });
    expect(parseMinBuild('2026-12-10T12:00:00Z', 0)).toEqual({ minBuild: T });
    expect(parseMinBuild('2026-12-10T12:00:00.000Z', 0)).toEqual({ minBuild: T });
    expect(parseMinBuild(String(T), 0)).toEqual({ minBuild: T });
  });
  it('anything else is invalid (the route then answers exits-only)', () => {
    for (const bad of ['Current', 'now', 'yes', '2026-12-10', '2026-12-10T12:00:00+01:00', '2026-13-45T99:99Z', '1765368000', '-1']) {
      expect(parseMinBuild(bad, T)).toEqual({ invalid: true });
    }
  });
});

describe('belowFloor', () => {
  it('compares with a small tolerance, and an unknown build is below any floor', () => {
    expect(belowFloor(T, T)).toBe(false);
    expect(belowFloor(T + 1, T)).toBe(false);
    expect(belowFloor(T - BUILD_FLOOR_TOLERANCE_MS, T)).toBe(false);
    expect(belowFloor(T - BUILD_FLOOR_TOLERANCE_MS - 1, T)).toBe(true);
    expect(belowFloor(T - 10 * 60_000, T)).toBe(true);
    expect(belowFloor(Number.NaN, T)).toBe(true);
    expect(BUILD_FLOOR_TOLERANCE_MS).toBeLessThanOrEqual(60_000);
  });
});

describe('currentValueMode with a build floor', () => {
  it('no field or null is no floor, for any build (older servers did not send it)', async () => {
    expect(await currentValueMode(answer(200, { mode: 'open' }), 'open', 5000, Number.NaN)).toEqual({ mode: 'open' });
    expect(await currentValueMode(answer(200, { mode: 'open', minBuild: null }), 'open', 5000, Number.NaN)).toEqual({ mode: 'open' });
  });
  it('a build at or above the floor stays open', async () => {
    expect(await currentValueMode(answer(200, { mode: 'open', minBuild: T }), 'open', 5000, T)).toEqual({ mode: 'open' });
    expect(await currentValueMode(answer(200, { mode: 'open', minBuild: T }), 'open', 5000, T + 3_600_000)).toEqual({ mode: 'open' });
  });
  it('an older or unknown build is exits-only and stale', async () => {
    expect(await currentValueMode(answer(200, { mode: 'open', minBuild: T }), 'open', 5000, T - 3_600_000)).toEqual({ mode: 'exits-only', stale: true });
    expect(await currentValueMode(answer(200, { mode: 'open', minBuild: T }), 'open', 5000, Number.NaN)).toEqual({ mode: 'exits-only', stale: true });
  });
  it('a server pause wins over the floor, and a malformed floor fails closed', async () => {
    expect(await currentValueMode(answer(200, { mode: 'exits-only', minBuild: T }), 'open', 5000, T - 3_600_000)).toEqual({ mode: 'exits-only' });
    for (const bad of ['1765368000000', 'current', Number.POSITIVE_INFINITY, {}, true]) {
      expect(await currentValueMode(answer(200, { mode: 'open', minBuild: bad }), 'open', 5000, T)).toEqual({ mode: 'exits-only', unconfirmed: true });
    }
  });
});

describe('pausedMessage and assertNewValueAllowed with a build floor', () => {
  it('names the reason', () => {
    expect(pausedMessage(null)).toBeNull();
    expect(pausedMessage({ mode: 'open' })).toBeNull();
    expect(pausedMessage({ mode: 'exits-only' })).toBe(EXITS_ONLY_MESSAGE);
    expect(pausedMessage({ mode: 'exits-only', unconfirmed: true })).toBe(VALUE_MODE_UNCONFIRMED_MESSAGE);
    expect(pausedMessage({ mode: 'exits-only', stale: true })).toBe(STALE_BUILD_MESSAGE);
  });
  it('a stale tab is refused with the reload message; exits never ask (see the wallet)', async () => {
    await expect(assertNewValueAllowed(answer(200, { mode: 'open', minBuild: T }), 'open', T - 3_600_000)).rejects.toThrow(STALE_BUILD_MESSAGE);
    await assertNewValueAllowed(answer(200, { mode: 'open', minBuild: T }), 'open', T);
  });
  it('the reload message says nothing was sent and that exits still work', () => {
    expect(STALE_BUILD_MESSAGE).toMatch(/nothing was sent/);
    expect(STALE_BUILD_MESSAGE).toMatch(/Reload/);
    expect(STALE_BUILD_MESSAGE).toMatch(/withdrawals still work/);
  });
});
