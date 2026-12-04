/**
 * 4 Dec 2026: sign-in with ZKPassport and a passkey never loops or hangs.
 *  1. A saved request resumes only when the ZKPassport app sends the person back (?zkresume=1); a plain
 *     reload starts clean, so an app failure ("We couldn't verify this phone") cannot leave the page
 *     waiting for a proof that never comes.
 *  2. Waiting for the phone always times out into a clear "no answer yet" with Start again.
 *  3. A passkey that opens another account than this person's signs that account out at once and
 *     offers the right passkey or adding this device; the verified request is not used up.
 *  4. Back in a different browser from the one that started: said in words.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const pv = fs.readFileSync('components/connect/PersonhoodVerify.tsx', 'utf8');
const cp = fs.readFileSync('components/landing/ConnectPage.tsx', 'utf8');
const claim = fs.readFileSync('app/api/personhood/claim/route.ts', 'utf8');

describe('sign-in never loops or hangs', () => {
  it('resumes only on the explicit return from the app, never from a saved request alone', () => {
    expect(pv).toContain("const comingBack = new URLSearchParams(window.location.search).get('zkresume') === '1';");
    expect(pv).not.toMatch(/\|\| savedFresh/);
    expect(pv).toContain("u.searchParams.delete('zkresume')");
  });
  it('a request that gets no proof turns into "no answer yet" with Start again', () => {
    expect(pv).toMatch(/STALL_MS = \{ resumed: 60_000, onPhone: 180_000 \}/);
    expect(pv).toMatch(/p === 'received' \|\| p === 'generating' \? 'stalled' : p/);
    expect(pv).toContain('data-testid="ph-stalled"');
    expect(pv).toContain('data-testid="zkpassport-help"');
  });
  it('a failed or declined request is forgotten, and Start again always clears the saved one', () => {
    expect(pv).toMatch(/onReject\?\.\(\(\) => \{ if \(mine === attempt\.current\) \{ forget\(\);/);
    expect(pv).toMatch(/onError\?\.\(\(\) => \{ if \(mine === attempt\.current\) \{ forget\(\);/);
    const start = pv.slice(pv.indexOf('const start = useCallback'), pv.indexOf('const start = useCallback') + 500);
    expect(start).toContain('localStorage.removeItem(RESUME_KEY)');
  });
  it('the wrong account is signed out at once, and the person is offered the right passkey or this device', () => {
    const at = cp.indexOf('claim?.status === 409');
    const block = cp.slice(at, at + 1500);
    expect(block).toContain('fetch("/api/siwe/logout"');
    expect(block).toContain('setNoPasskeyHere(true)');
    expect(block).toContain('return false;');
    expect(block.indexOf('return false;')).toBeLessThan(block.indexOf('allowAutoRedirect') === -1 ? Infinity : block.indexOf('allowAutoRedirect'));
    expect(cp).toContain('data-testid="wrong-passkey"');
  });
  it('the claim uses up the verified request only after the account is bound', () => {
    expect(claim.indexOf('verifiedChallenge(nonce)')).toBeGreaterThan(-1);
    expect(claim.indexOf('verifiedChallenge(nonce)')).toBeLessThan(claim.indexOf('bindPerson('));
    expect(claim.indexOf('bindPerson(')).toBeLessThan(claim.indexOf('await claimChallenge(nonce)'));
  });
  it('back in another browser: said in words', () => {
    expect(pv).toContain('setOtherBrowser(true)');
  });
});
