/** The /beta pass and the beta line in Settings (2 Dec 2026). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { passName, passNumber } from '@/lib/beta/pass-name';
import { membershipView, type GateStatus } from '@/lib/beta/gate';
import { BETA_REASONS } from '@/lib/beta/cusdc-beta';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const W = '0x' + 'ab12'.repeat(10);

describe('pass', () => {
  it('a made-up name, the same for a wallet on every device; random before sign-in', () => {
    expect(passName(W)).toBe(passName(W.toUpperCase().replace('0X', '0x')));
    expect(passName(W)).toMatch(/^\S+ \S+$/);
    expect(passName(null, () => 0)).not.toBe(passName(null, () => 0.9));
    const names = new Set(Array.from({ length: 50 }, (_, i) => passName('0x' + i.toString(16).padStart(40, '0'))));
    expect(names.size).toBeGreaterThan(30);
  });
  it('the number hides the middle of the wallet', () => {
    expect(passNumber(W)).toBe('0xAB12 ···· ···· AB12');
    expect(passNumber('nope')).toBe('0x·· ···· ···· ····');
  });
  it('no titles on the card', () => {
    const v = read('components/beta/BetaGateView.tsx');
    expect(v).not.toMatch(/passKicker|s\.micro|Ledger Chat · Closed Beta/);
    expect(v).toMatch(/data-testid="beta-pass-status"/);
  });
});

describe('Settings: closed beta line', () => {
  const st = (o: Partial<GateStatus>): GateStatus => ({ open: true, reasons: [], member: false, active: false, access: false, accessReasons: [], visibility: 'hidden', capacity: 100, notice: { version: 'v1', text: [] }, ...o });
  it('says active, with the day it was redeemed', () => {
    const v = membershipView(st({ member: true, active: true, access: true, since: '2026-12-02T10:00:00.000Z' }), true);
    expect(v).toMatchObject({ state: 'active', title: 'Closed beta active', date: '2026-12-02T10:00:00.000Z' });
    expect(v?.sub).toContain('{date}');
  });
  it('action needed, revoked, paused, join, and nothing when it does not apply', () => {
    expect(membershipView(st({ member: true, active: true, accessReasons: [BETA_REASONS.notice] }), true)?.state).toBe('action');
    expect(membershipView(st({ member: true, active: false }), true)?.state).toBe('revoked');
    expect(membershipView(st({ member: true, active: true, accessReasons: ['paused'] }), true)?.state).toBe('paused');
    expect(membershipView(st({}), true)?.state).toBe('join');
    expect(membershipView(st({}), false)).toBeNull();
    expect(membershipView(st({ open: false }), true)).toBeNull();
    expect(membershipView(null, true)).toBeNull();
    // A member sees their state even where the beta would not apply to newcomers.
    expect(membershipView(st({ member: true, active: true, access: true }), false)?.state).toBe('active');
  });
  it('Settings shows it at the top; the status answer carries the redeem day', () => {
    expect(read('components/chat/LedgerSettingsFull.tsx')).toMatch(/<IdentitySummary wallet=\{walletAddrForDevices\} \/>[\s\S]{0,200}<BetaMembership \/>/);
    expect(read('app/api/beta/cusdc/status/route.ts')).toMatch(/since: member \? since : null,/);
  });
});
