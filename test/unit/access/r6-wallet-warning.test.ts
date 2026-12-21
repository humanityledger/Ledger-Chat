/**
 * E-704: the /wallet banner for an unverified account that holds money and has no passkey, while the temporary
 * Ethereum wallet access is open. A missed warning costs more than an extra one, so an unknown passkey answer shows it.
 */
import { describe, expect, it } from 'vitest';
import { r6WalletWarning } from '@/lib/access/r6-wallet-warning';

const bal = (privateUnits: bigint, publicUnits: bigint) => ({ privateUnits, publicUnits });
const OPEN = Date.parse('2026-12-21T08:00:00Z');
const CLOSED = Date.parse('2027-01-01T00:00:00Z');

describe('r6WalletWarning', () => {
  it('shows for an unverified account with a private or public balance and no passkey', () => {
    expect(r6WalletWarning({ now: OPEN, verified: false, passkeys: 0, balances: [bal(1n, 0n)] })).toBe(true);
    expect(r6WalletWarning({ now: OPEN, verified: false, passkeys: 0, balances: [bal(0n, 0n), bal(0n, 5n)] })).toBe(true);
  });
  it('an unknown passkey answer (null) counts as none', () => {
    expect(r6WalletWarning({ now: OPEN, verified: false, passkeys: null, balances: [bal(1n, 0n)] })).toBe(true);
  });
  it('hidden with a passkey, with no money, when verified, or after the date', () => {
    expect(r6WalletWarning({ now: OPEN, verified: false, passkeys: 1, balances: [bal(1n, 0n)] })).toBe(false);
    expect(r6WalletWarning({ now: OPEN, verified: false, passkeys: 0, balances: [bal(0n, 0n)] })).toBe(false);
    expect(r6WalletWarning({ now: OPEN, verified: false, passkeys: 0, balances: [] })).toBe(false);
    expect(r6WalletWarning({ now: OPEN, verified: true, passkeys: 0, balances: [bal(1n, 0n)] })).toBe(false);
    expect(r6WalletWarning({ now: CLOSED, verified: false, passkeys: 0, balances: [bal(1n, 0n)] })).toBe(false);
  });
  it('boundary: open at 23:59:59.000Z, closed at .001Z', () => {
    const args = { verified: false, passkeys: 0, balances: [bal(1n, 0n)] };
    expect(r6WalletWarning({ ...args, now: Date.parse('2026-12-31T23:59:59.000Z') })).toBe(true);
    expect(r6WalletWarning({ ...args, now: Date.parse('2026-12-31T23:59:59.001Z') })).toBe(false);
  });
});
