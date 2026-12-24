/**
 * @vitest-environment jsdom
 *
 * How a card was checked travels with it, and the verify page never sends an account round in circles.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { doneFor } from '@/components/connect/PersonhoodVerify';
import { identityMethod } from '@/lib/personhood/identity-local';

describe('what a card remembers', () => {
  it('a card kept or sent by an earlier version is one of ZKPassport', () => {
    expect([undefined, null, 'zkpassport', 'CHIP', {}].map(identityMethod)).toEqual(Array(5).fill('zkpassport'));
    expect(identityMethod('chip')).toBe('chip');
    expect(readFileSync('components/link/DeviceKeyApprover.tsx', 'utf8')).toContain('method: card.method');
    expect(readFileSync('components/connect/AddThisDevice.tsx', 'utf8')).toContain('method: identityMethod(c.method)');
  });
});

describe('the verify page never sends an account round in circles', () => {
  const at = (search: string) => window.history.replaceState(null, '', '/connect' + search);
  it('an account with a chip alone is done, except for its face and for new money', () => {
    const chip = { verified: true, method: 'chip' }, zk = { verified: true, method: 'zkpassport' };
    for (const s of ['?verify=1', '?verify=1&redirect=%2Fchat', '?verify=1&redirect=%2Fsettings']) { at(s); expect([doneFor(chip), doneFor(zk)], s).toEqual([true, true]); }
    for (const s of ['?verify=1&face=1', '?verify=1&redirect=%2Fbeta', '?verify=1&redirect=%2Falpha%2Fx%3Fa%3D1', '?verify=1&redirect=%2Fbeta%3Fcode%3D1']) { at(s); expect([doneFor(chip), doneFor(zk)], s).toEqual([false, true]); }
    expect(doneFor({ verified: false })).toBe(false);
    expect(doneFor({ verified: true })).toBe(true); // an answer of the version before
  });
});
