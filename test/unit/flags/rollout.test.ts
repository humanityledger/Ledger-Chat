/**
 * B3/B5 (2 Dec 2026): deterministic gradual rollout of NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC and
 * NEXT_PUBLIC_EVENTS_SSE.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { inRollout, rolloutBucket, rolloutPercent, ROLLOUT_SALT } from '@/lib/flags/rollout';

describe('rollout flags', () => {
  it('parses values safely: "1" is everyone, "N%" is gradual, anything else is nobody', () => {
    expect(rolloutPercent('1')).toBe(100);
    expect(rolloutPercent(' ON ')).toBe(100);
    expect(rolloutPercent('25%')).toBe(25);
    expect(rolloutPercent('1%')).toBe(1);
    expect(rolloutPercent('100%')).toBe(100);
    for (const v of ['0', '', undefined, null, '25', '101%', '-5%', 'yes', '1.5%']) expect(rolloutPercent(v as any)).toBe(0);
  });

  it('a key always lands in the same bucket; salts separate features', () => {
    const k = 'a1b2c3d4e5';
    expect(rolloutBucket(k, ROLLOUT_SALT.nativeHistory)).toBe(rolloutBucket(k.toUpperCase(), ROLLOUT_SALT.nativeHistory));
    const differ = Array.from({ length: 200 }, (_, i) => `inbox-${i}`)
      .filter((x) => rolloutBucket(x, ROLLOUT_SALT.nativeHistory) !== rolloutBucket(x, ROLLOUT_SALT.eventsSse)).length;
    expect(differ).toBeGreaterThan(150);
  });

  it('N% includes about N % of accounts, and growing N never drops anyone', () => {
    const keys = Array.from({ length: 10_000 }, (_, i) => `0x${(i * 2654435761 >>> 0).toString(16).padStart(8, '0')}`);
    const share = (v: string) => keys.filter((k) => inRollout(v, k, ROLLOUT_SALT.eventsSse)).length / keys.length;
    expect(Math.abs(share('5%') - 0.05)).toBeLessThan(0.015);
    expect(Math.abs(share('25%') - 0.25)).toBeLessThan(0.02);
    expect(share('1')).toBe(1);
    expect(share('0')).toBe(0);
    for (const k of keys.slice(0, 500)) if (inRollout('5%', k, 'x')) expect(inRollout('25%', k, 'x')).toBe(true);
  });

  it('without a key only "everyone" applies', () => {
    expect(inRollout('50%', '', 'x')).toBe(false);
    expect(inRollout('1', '', 'x')).toBe(true);
  });

  it('both flags go through the rollout, keyed by the account so all its devices agree', () => {
    expect(fs.readFileSync('lib/sync/device-sync-service.ts', 'utf8'))
      .toContain('inRollout(process.env.NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC, String(client?.inboxId ?? \'\'), ROLLOUT_SALT.nativeHistory)');
    expect(fs.readFileSync('lib/events/client.ts', 'utf8'))
      .toContain("inRollout(process.env.NEXT_PUBLIC_EVENTS_SSE, account ?? '', ROLLOUT_SALT.eventsSse)");
  });
});
