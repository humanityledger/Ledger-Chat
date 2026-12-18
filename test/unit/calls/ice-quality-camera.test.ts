/**
 * L13, L20, L21, L28, L31 (prompt "100 errores nuevos", 18 Dec 2026, fase 2).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { callQualityFromStats, type LossCounters } from '@/lib/calls/metrics';
import { remainingTtlSeconds, turnUserLabel } from '@/lib/calls/ice-credentials';
import { applyStartCamera, callStartConstraints, callStartPrefs } from '@/lib/calls/start-prefs';

const stats = (rows: any[]) => ({ forEach: (cb: (r: any) => void) => rows.forEach(cb) });
const pair = (id: string, rtt: number, extra: Record<string, unknown> = {}) => ({ type: 'candidate-pair', id, state: 'succeeded', currentRoundTripTime: rtt, localCandidateId: 'l', remoteCandidateId: 'r', ...extra });
const cands = [{ type: 'local-candidate', id: 'l', candidateType: 'host' }, { type: 'remote-candidate', id: 'r', candidateType: 'srflx' }];

describe('call quality is read from the last two seconds and the route in use (L13)', () => {
  it('a burst of loss at the start, then clean: good on the second reading', () => {
    const first = callQualityFromStats(stats([{ type: 'inbound-rtp', id: 'a', packetsLost: 100, packetsReceived: 500 }]), new Map());
    expect(first.poor).toBe(true);
    const second = callQualityFromStats(stats([{ type: 'inbound-rtp', id: 'a', packetsLost: 100, packetsReceived: 1500 }]), first.counters);
    expect(second.poor).toBe(false);
  });

  it('new loss over 5 % since the last reading is poor', () => {
    const prev: LossCounters = new Map([['a', { lost: 0, received: 1000 }]]);
    expect(callQualityFromStats(stats([{ type: 'inbound-rtp', id: 'a', packetsLost: 20, packetsReceived: 1200 }]), prev).poor).toBe(true);
  });

  it('a far backup pair does not mark a good route as poor; the selected pair does', () => {
    const good = callQualityFromStats(stats([...cands, { type: 'transport', selectedCandidatePairId: 'p1' }, pair('p1', 0.05), pair('p2', 0.9)]), new Map());
    expect(good.poor).toBe(false);
    const bad = callQualityFromStats(stats([...cands, { type: 'transport', selectedCandidatePairId: 'p2' }, pair('p1', 0.05), pair('p2', 0.9)]), new Map());
    expect(bad.poor).toBe(true);
  });
});

describe('TURN credentials (L20, L21, L28)', () => {
  it('the ttl is the time the served set has left, never more (L20)', () => {
    const now = 1_800_000_000_000;
    expect(remainingTtlSeconds(now + 40 * 60_000, now, 3 * 3600)).toBe(2400);
    expect(remainingTtlSeconds(now + 6 * 3600_000, now, 3 * 3600)).toBe(3 * 3600);
    expect(remainingTtlSeconds(now - 1000, now, 3 * 3600)).toBe(0);
  });

  it('each account has its own coturn user, which does not contain the address (L21)', () => {
    const a = '0x' + 'ab'.repeat(20);
    const b = '0x' + 'cd'.repeat(20);
    expect(turnUserLabel(a, 's')).not.toBe(turnUserLabel(b, 's'));
    expect(turnUserLabel(a, 's')).toBe(turnUserLabel(a.toUpperCase().replace('0X', '0x'), 's'));
    expect(turnUserLabel(a, 's')).toMatch(/^[0-9a-f]{16}$/);
    expect(turnUserLabel(a, 's')).not.toContain('abab');
  });

  it('the route checks the session itself and uses both (source guard; the route needs the real vitest)', () => {
    const src = fs.readFileSync('app/api/calls/ice/route.ts', 'utf8');
    const get = src.slice(src.indexOf('export async function GET('));
    expect(get.indexOf('requireWallet(req)')).toBeGreaterThan(-1);
    expect(get.indexOf('requireWallet(req)')).toBeLessThan(get.indexOf('CLOUDFLARE_TURN_KEY_ID'));
    expect(get).toMatch(/if \(auth\.errorResponse\) return auth\.errorResponse;/);
    expect(get).toMatch(/turnUserLabel\(auth\.walletAddress, secret\)/);
    expect(get).not.toMatch(/ttl: TTL_SECONDS \/ 2/);
    expect(get).not.toMatch(/:ledger`/);
  });
});

describe('"start with the camera off" does not open the camera (L31)', () => {
  it('a video call asks for audio only, and the call screen starts with the camera off', () => {
    const off = callStartPrefs({ call_camera_off: true });
    expect(callStartConstraints('video', off).video).toBe(false);
    expect(callStartConstraints('video', off).audio).toBeTruthy();
    expect(applyStartCamera({ getVideoTracks: () => [] }, 'video', off)).toBe(true);
    expect(callStartConstraints('video', callStartPrefs({})).video).not.toBe(false);
  });
});
