/**
 * Design 014 (14 Dec 2026): when this device has no passkey of the account, AddThisDevice says so
 * and offers the three ways on, with the same actions as before (no change to the key flow).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const src = fs.readFileSync('components/connect/AddThisDevice.tsx', 'utf8');
const block = src.slice(src.indexOf('data-testid="passkey-not-found"'), src.indexOf(") : phase.k === 'intro' ? ("));

describe('AddThisDevice, passkey not found (014)', () => {
  it('only replaces the intro when there is no invite', () => {
    expect(src).toContain("phase.k === 'intro' && !invite ?");
  });
  it('keeps the same actions: ask again, or add this device from another one', () => {
    expect(block).toMatch(/onClick=\{busy \? undefined : onRetry\}/);
    expect(block).toMatch(/onClick=\{busy \? undefined : \(\) => void create\(\)\}/);
  });
  it('promises no password reset', () => {
    expect(block).toContain('There is no password we could reset.');
    expect(block).not.toMatch(/reset your password|recover with email/i);
  });
});
