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

  // ---- hardening (B3, 2 Dec 2026) -------------------------------------------------------------
  /** Reference FNV-1a 32-bit, written independently of the module. */
  const fnv1a = (s: string) => { let h = 0x811c9dc5; for (const ch of s) for (let i = 0; i < ch.length; i++) { h ^= ch.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };

  it('the hash is standard FNV-1a 32 over "<salt>:<lower-case key>", modulo 100', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(fnv1a('foobar')).toBe(0xbf9cf968);
    for (const k of ['inbox-1', 'Inbox-ÄÖ', 'x'.repeat(300), '']) {
      for (const salt of Object.values(ROLLOUT_SALT)) expect(rolloutBucket(k, salt), `${salt}:${k}`).toBe(fnv1a(`${salt}:${k.toLowerCase()}`) % 100);
    }
  });

  it('buckets are pinned: changing the hash, the format or a salt would reshuffle people mid-rollout', () => {
    expect(ROLLOUT_SALT).toEqual({ nativeHistory: 'xmtp-native-history-v1', eventsSse: 'events-sse-v1', callAdapt: 'call-adapt-v1', callSeal: 'call-seal-v1' });
    const pinned: Array<[string, number, number]> = [['inbox-1', 83, 30], ['inbox-2', 2, 11], ['A1B2C3', 31, 16]];
    for (const [k, nh, sse] of pinned) {
      expect(rolloutBucket(k, ROLLOUT_SALT.nativeHistory), k).toBe(nh);
      expect(rolloutBucket(k, ROLLOUT_SALT.eventsSse), k).toBe(sse);
    }
    expect(rolloutBucket('inbox-1', ROLLOUT_SALT.callAdapt)).toBe(70);
  });

  it('bucket boundaries: N% admits exactly the buckets 0..N-1', () => {
    // inbox-2 is bucket 2 for native history: out at 2 %, in at 3 %.
    expect(inRollout('2%', 'inbox-2', ROLLOUT_SALT.nativeHistory)).toBe(false);
    expect(inRollout('3%', 'inbox-2', ROLLOUT_SALT.nativeHistory)).toBe(true);
    expect(inRollout('83%', 'inbox-1', ROLLOUT_SALT.nativeHistory)).toBe(false);
    expect(inRollout('84%', 'inbox-1', ROLLOUT_SALT.nativeHistory)).toBe(true);
    expect(inRollout('0%', 'inbox-2', ROLLOUT_SALT.nativeHistory)).toBe(false);
    expect(inRollout('100%', 'inbox-1', ROLLOUT_SALT.nativeHistory)).toBe(true);
  });

  it('flag values: whitespace and case are tolerated, everything malformed is off', () => {
    expect(rolloutPercent(' 25% ')).toBe(25);
    expect(rolloutPercent('TRUE')).toBe(100);
    expect(rolloutPercent('0%')).toBe(0);
    expect(rolloutPercent('007%')).toBe(7);
    for (const v of ['25 %', '%25', '25%%', '1000%', 'on%', 'false', 'off', '2e1%', '０%']) expect(rolloutPercent(v), v).toBe(0);
  });

  it('every bucket 0..99 is reachable, so N % really means N of 100', () => {
    const seen = new Set(Array.from({ length: 5_000 }, (_, i) => rolloutBucket(`k${i}`, ROLLOUT_SALT.nativeHistory)));
    expect(seen.size).toBe(100);
  });
});
