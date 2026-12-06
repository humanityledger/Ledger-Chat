/**
 * A-9, PRIVATE-FEE-FALLBACK (6 December 2026): with private fees on, a payment that cannot pay its fee
 * privately never becomes a public-fee-payer payment on its own. It stops before any proof unless the
 * person confirmed, for that payment, that their own account pays the fee.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  PRIVATE_FEE_UNAVAILABLE,
  PRIVATE_FEE_UNAVAILABLE_MESSAGE,
  PUBLIC_FEE_CONSENT_MS,
  PrivateFeeUnavailableError,
  feeFallbackDecision,
} from '@/lib/aztec/private-fees';

describe('who pays the fee', () => {
  it('private fees not offered by the build: own Fee Juice, as disclosed before every payment', () => {
    for (const ready of [true, false]) for (const ok of [true, false]) {
      expect(feeFallbackDecision({ privateFeesOffered: false, privateFeeReady: ready, publicFeePayerConfirmed: ok })).toBe('public');
    }
  });

  it('offered and usable: the PrivateFPC, whatever the consent says', () => {
    expect(feeFallbackDecision({ privateFeesOffered: true, privateFeeReady: true, publicFeePayerConfirmed: false })).toBe('private');
    expect(feeFallbackDecision({ privateFeesOffered: true, privateFeeReady: true, publicFeePayerConfirmed: true })).toBe('private');
  });

  it('offered but unusable: stops without a confirmation, own Fee Juice only with one', () => {
    expect(feeFallbackDecision({ privateFeesOffered: true, privateFeeReady: false, publicFeePayerConfirmed: false })).toBe('stop');
    expect(feeFallbackDecision({ privateFeesOffered: true, privateFeeReady: false, publicFeePayerConfirmed: true })).toBe('public');
  });

  it('the stop says nothing was sent and what confirming means', () => {
    const e = new PrivateFeeUnavailableError('the node runs another version');
    expect(e.code).toBe(PRIVATE_FEE_UNAVAILABLE);
    expect(e.message).toBe(PRIVATE_FEE_UNAVAILABLE_MESSAGE);
    expect(e.message).toContain('Nothing was sent');
    expect(e.message).toContain('public fee payer');
    expect(e.why).toBe('the node runs another version');
    expect(PUBLIC_FEE_CONSENT_MS).toBeLessThanOrEqual(120_000);
  });
});

describe('the wallet send path', () => {
  const src = fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8');
  // The token transaction path (run → runLocked), where private fees are attempted.
  const start = src.indexOf('const interaction = build(contract);', src.indexOf('private async runLocked('));
  const path = src.slice(start, src.indexOf('return receipt;', start));

  it('decides before any fee resolution, gas estimate, proof or send, and throws on stop', () => {
    const decide = path.indexOf('feeFallbackDecision(');
    const stop = path.indexOf("if (feeDecision === 'stop')");
    const thrown = path.indexOf('throw err;', stop);
    expect(decide).toBeGreaterThan(0);
    expect(stop).toBeGreaterThan(decide);
    for (const later of ['this.resolveFee(', 'this.estimatedGasSettings(', 'interaction.send(']) {
      expect(path.indexOf(later), later).toBeGreaterThan(thrown);
    }
    expect(path.slice(stop, thrown)).toContain('new PrivateFeeUnavailableError(');
  });

  it('"offered" follows the build flag and the network, not whether the contract loaded', () => {
    expect(path).toContain("privateFeesOffered: PRIVATE_FEES_BUILD_ON && AZTEC_WALLET_CONFIG.network === 'mainnet'");
  });

  it('no silent downgrade: a private-fee error is kept as the reason, not only logged', () => {
    expect(path).not.toContain("console.warn('[aztec] private fee not used:'");
    expect(path).toContain('privateFeeWhy = String((e as Error)?.message ?? e);');
  });

  it('the confirmation is one-shot and short-lived', () => {
    expect(src).toMatch(/confirmPublicFeePayerOnce\(\): void \{\s*this\.publicFeeConsentUntil = Date\.now\(\) \+ PUBLIC_FEE_CONSENT_MS;/);
    expect(src).toMatch(/private takePublicFeeConsent\(\): boolean \{\s*const ok = Date\.now\(\) < this\.publicFeeConsentUntil;\s*this\.publicFeeConsentUntil = 0;/);
  });
});
