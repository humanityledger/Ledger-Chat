/**
 * New ZKPassport verifications after the BN254 warning (7 Dec 2026, lib/personhood/new-count.ts):
 * counted per UTC day without anything personal, an alert when today is far above the 14-day mean,
 * and a brake (PERSONHOOD_DAILY_NEW_MAX) that stops new people while letting everyone already
 * verified through.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { dailyNewMax, newCountKey, newVerificationAllowed, verificationSpike, SPIKE } from '@/lib/personhood/new-count';

const route = fs.readFileSync('app/api/personhood/verify/route.ts', 'utf8');

describe('daily limit of new verifications', () => {
  it('unset, empty or not a whole number means no limit; 0 pauses', () => {
    for (const v of [undefined, '', ' ', 'off', '-1', '1.5', 'ten']) expect(dailyNewMax(v), String(v)).toBeNull();
    expect(dailyNewMax('0')).toBe(0);
    expect(dailyNewMax(' 250 ')).toBe(250);
  });
  it('allows below the limit and refuses at it', () => {
    expect(newVerificationAllowed(1_000, null)).toBe(true);
    expect(newVerificationAllowed(0, 0)).toBe(false);
    expect(newVerificationAllowed(9, 10)).toBe(true);
    expect(newVerificationAllowed(10, 10)).toBe(false);
  });
});

describe('spike alert', () => {
  it('needs both a minimum today and a multiple of the 14-day mean', () => {
    expect(verificationSpike([19, 0, 0, 0]).spike).toBe(false);
    expect(verificationSpike([20, 0, 0, 0]).spike).toBe(true);
    const steady = [50, ...Array(14).fill(40)];
    expect(verificationSpike(steady)).toEqual({ spike: false, today: 50, mean14: 40 });
    const burst = [201, ...Array(14).fill(40)];
    expect(verificationSpike(burst).spike).toBe(true);
    expect(SPIKE).toEqual({ factor: 5, minToday: 20 });
  });
  it('only the previous 14 days make the mean', () => {
    expect(verificationSpike([0, ...Array(14).fill(10), 1_000_000]).mean14).toBe(10);
  });
});

describe('the verify route', () => {
  it('counts a key per day that holds no person', () => {
    expect(newCountKey('20261207')).toBe('ph:new:20261207');
    const src = fs.readFileSync('lib/personhood/new-count.ts', 'utf8');
    expect(src).not.toMatch(/incr\([^)]*(wallet|docKey|dKey|pKey|name)/);
  });
  it('applies the brake only to new people, before the request is marked or the account bound', () => {
    const brake = route.indexOf("fail(429, 'NEW_PAUSED')");
    expect(brake).toBeGreaterThan(0);
    expect(route.indexOf('markVerified(nonce')).toBeGreaterThan(brake);
    expect(route.indexOf('bindPerson(wallet')).toBeGreaterThan(brake);
    expect(route).toMatch(/const isNew = !existing && !\(wallet && \(await bindingForWallet\(wallet\)\)\);/);
    // ID-04 (21 Dec 2026): the gate fails closed when the brake is set and the count cannot be read (brake-fail-closed.test.ts).
    expect(route).toMatch(/if \(isNew\) \{[^}]*if \(!\(await newVerificationGate\(dailyNewMax\(\)\)\)\) return fail\(429, 'NEW_PAUSED'\);/);
  });
  it('counts only new people, and only once they verified', () => {
    expect(route).toMatch(/markVerified\(nonce, dKey, pKey, shown\);\s*if \(isNew\) await countNewVerification\(\);/);
    expect(route).toMatch(/if \(isNew && !outcome\.already\) await countNewVerification\(\);/);
  });
  it('the app explains the pause, and the operator sees the counts and the alert', () => {
    expect(fs.readFileSync('components/connect/PersonhoodVerify.tsx', 'utf8')).toContain("case 'NEW_PAUSED':");
    const alpha = fs.readFileSync('app/api/status/alpha/route.ts', 'utf8');
    expect(alpha).toContain("key: 'personhood_spike'");
    expect(alpha).toMatch(/personhood: \{ newToday: spike\.today, mean14: spike\.mean14/);
    expect(fs.readFileSync('.env.example', 'utf8')).toMatch(/\nPERSONHOOD_DAILY_NEW_MAX=\n/);
  });
});
