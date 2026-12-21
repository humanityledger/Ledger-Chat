/**
 * GET /api/aztec/value-mode with the build floor (9 Dec 2026): the server can only restrict.
 * app/api/aztec/value-mode/route.ts, lib/aztec/value-mode.ts.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/aztec/value-mode/route';

const T = Date.parse('2026-12-10T12:00:00Z');

async function answer(env: Record<string, string | undefined>) {
  vi.stubEnv('AZTEC_VALUE_MODE', env.AZTEC_VALUE_MODE ?? '');
  vi.stubEnv('AZTEC_MIN_CLIENT_BUILD', env.AZTEC_MIN_CLIENT_BUILD ?? '');
  vi.stubEnv('NEXT_PUBLIC_BUILD_EPOCH', env.NEXT_PUBLIC_BUILD_EPOCH ?? '');
  const res = GET();
  expect(res.headers.get('Cache-Control')).toBe('no-store');
  return res.json();
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('value-mode route', () => {
  it('unset: open, no floor', async () => {
    expect(await answer({ NEXT_PUBLIC_BUILD_EPOCH: String(T) })).toEqual({ mode: 'open', minBuild: null, build: T });
  });
  it('"current" is the build the server runs', async () => {
    expect(await answer({ AZTEC_MIN_CLIENT_BUILD: 'current', NEXT_PUBLIC_BUILD_EPOCH: String(T) })).toEqual({ mode: 'open', minBuild: T, build: T });
  });
  it('a UTC time is published in ms', async () => {
    expect(await answer({ AZTEC_MIN_CLIENT_BUILD: '2026-12-10T12:00:00Z', NEXT_PUBLIC_BUILD_EPOCH: String(T + 1) })).toEqual({ mode: 'open', minBuild: T, build: T + 1 });
  });
  it('a floor the server cannot read pauses new value instead of opening it', async () => {
    expect(await answer({ AZTEC_MIN_CLIENT_BUILD: 'tomorrow', NEXT_PUBLIC_BUILD_EPOCH: String(T) })).toEqual({ mode: 'exits-only', minBuild: null, build: T });
    expect(await answer({ AZTEC_MIN_CLIENT_BUILD: 'current' })).toEqual({ mode: 'exits-only', minBuild: null, build: null });
  });
  it('exits-only stays exits-only whatever the floor', async () => {
    expect(await answer({ AZTEC_VALUE_MODE: 'exits-only', AZTEC_MIN_CLIENT_BUILD: 'current', NEXT_PUBLIC_BUILD_EPOCH: String(T) })).toEqual({ mode: 'exits-only', minBuild: T, build: T });
  });
});
