/**
 * Operator decision PA-1 (19/11/2026): cUSDC is planned for real payments
 * and stays off until every gate is met. These checks keep the code, the record and the words
 * saying the same thing.
 */
import fs from 'node:fs';
import { existsSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { checkAlphaConfig } from '../../../scripts/aztec/check-alpha-config.mjs';
import {
  CUSDC_GATES, PLANNED_TOKENS, cusdcReady, isRetiredToken, roleOf, withoutGatedTokens,
} from '@/lib/payments/assets';

const record = JSON.parse(fs.readFileSync('deployments/aztec-mainnet.json', 'utf8'));
const read = (p: string) => fs.readFileSync(p, 'utf8');

describe('payment assets (PA-1)', () => {
  it('a retired token is known by its address and never listed, whatever it is called', () => {
    expect(record.tokens).toEqual([]);
    expect(record.retiredTokens).toHaveLength(2);
    for (const t of record.retiredTokens) {
      expect(t).toMatchObject({ role: 'test', monetaryValue: 'none', status: 'do-not-use' });
      expect(t).not.toHaveProperty('symbol');
      expect(isRetiredToken(t.address)).toBe(true);
      expect(isRetiredToken(` ${t.address.toUpperCase().replace('0X', '0x')} `)).toBe(true);
    }
    expect(isRetiredToken(record.plannedTokens[0].address)).toBe(false);
    expect(isRetiredToken('')).toBe(false);
    expect(read('lib/aztec/wallet/config.ts')).toMatch(/CONFIGURED_TOKENS\.filter\(\(t\) => !isRetiredToken\(t\.address\)\)/);
  });

  it('cUSDC is planned, verified on chain since the beta (23 Nov 2026), issued by human.tech, and never in the general token list', () => {
    const c = PLANNED_TOKENS.find((t) => t.symbol === 'cUSDC')!;
    expect(c).toBeDefined();
    expect(c.status).toBe('planned');
    expect(c.role).toBe('real');
    expect(c.verifiedOnChain).toBe(true); // checked against the node when the beta was switched on (cce13a9)
    expect(c.issuer).toMatch(/human\.tech/);
    expect(c.address).toMatch(/^0x[0-9a-f]{64}$/);
    expect(c.source).toBe('https://support.shield.human.tech/contracts');
    expect(c.readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const listed = new Set(record.tokens.map((t: { address: string }) => t.address.toLowerCase()));
    for (const p of PLANNED_TOKENS) expect(listed.has(p.address.toLowerCase()), p.symbol).toBe(false);
  });

  it('cUSDC stays off while any gate is unmet', () => {
    expect(CUSDC_GATES.map((g) => g.id)).toEqual(['legal', 'entity', 'onchain', 'alpha', 'operator', 'issuerWrittenClassification', 'legalNoteNotCasp', 'sanctionsPolicy', 'insurance']);
    expect(cusdcReady()).toBe(false);
    expect(cusdcReady(CUSDC_GATES.map((g) => ({ ...g, met: true })))).toBe(true);
    expect(cusdcReady(CUSDC_GATES.map((g, i) => ({ ...g, met: i !== 0 })))).toBe(false);
  });

  it('the wallet never lists cUSDC while any gate is false, even if configured', () => {
    const c = PLANNED_TOKENS[0];
    const other = { symbol: 'TKN', address: '0x' + '11'.repeat(32) };
    const cusdc = { symbol: c.symbol, address: c.address };
    expect(withoutGatedTokens([other, cusdc])).toEqual([other]);
    expect(withoutGatedTokens([other, { ...cusdc, symbol: 'X' }])).toEqual([other]); // by address too
    for (let i = 0; i < CUSDC_GATES.length; i++) {
      const gates = CUSDC_GATES.map((g, j) => ({ ...g, met: j !== i }));
      expect(withoutGatedTokens([other, cusdc], gates), CUSDC_GATES[i].id).toEqual([other]);
    }
    expect(withoutGatedTokens([other, cusdc], CUSDC_GATES.map((g) => ({ ...g, met: true })))).toEqual([other, cusdc]);
    // The public list goes through the gates; the closed cUSDC beta is a separate, members-only path (lib/beta).
    expect(fs.readFileSync('lib/aztec/wallet/config.ts', 'utf8')).toMatch(/const PUBLIC_TOKENS: readonly TokenConfig\[\] = Object\.freeze\(CUSDC_PUBLIC \? LISTED_TOKENS : withoutGatedTokens\(LISTED_TOKENS\)\);/);
  });

  it('the build check refuses cUSDC if someone configures it before it is recorded in tokens', () => {
    const c = PLANNED_TOKENS[0];
    const env = {
      NEXT_PUBLIC_AZTEC_NETWORK: 'alpha',
      NEXT_PUBLIC_AZTEC_ALPHA_ENABLED: 'true',
      NEXT_PUBLIC_AZTEC_L1_CHAIN_ID: '1',
      NEXT_PUBLIC_AZTEC_EXPLORER: 'https://aztecscan.xyz',
      NEXT_PUBLIC_AZTEC_TOKENS: JSON.stringify({ DAI: { address: c.address, symbol: c.symbol, decimals: c.decimals } }),
    };
    expect(checkAlphaConfig(env, record).errors.join('\n')).toMatch(/not recorded/);
  });

  it('the landing says cUSDC is open in the capped beta, and there is no token model', () => {
    expect(read('lib/landing/content.ts')).toMatch(/open to a closed beta of up to 100 testers, with a cap on every payment/);
    // Withdrawn on 19 Nov 2026; the code was deleted on 17 Dec 2026 and the document on 25 Dec 2026.
    for (const f of ['lib/protocol/tokenomics.ts', 'docs/TOKENOMICS.md', 'lib/aztec/token-issuer.ts']) expect(existsSync(f), f).toBe(false);
  });

  it('no partnership words about human.tech or Aztec in the asset texts', () => {
    const texts = [read('lib/payments/assets.ts'), JSON.stringify(record.plannedTokens), record.$plannedTokensComment];
    for (const t of texts) expect(t).not.toMatch(/partner|official|backed by|endorse/i);
  });
});
