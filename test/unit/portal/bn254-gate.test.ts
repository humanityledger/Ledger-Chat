/**
 * BN254 gate for the Ethereum portal (7 Dec 2026, lib/portal/config.ts): HLPortal releases funds
 * against Aztec's Outbox, which rests on proofs over BN254. On Ethereum mainnet the app offers the
 * portal only when deployments/aztec-mainnet.json records a second, independent check of withdrawals
 * or a proof system that does not rely on BN254. Sepolia is not gated. The audit gate is separate.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import registry from '../../../deployments/aztec-mainnet.json';
import { parsePortalConfig, portalAllowedOnChain, portalProofGuard } from '@/lib/portal/config';

const common = {
  NEXT_PUBLIC_HL_PORTAL: '0x' + '1'.repeat(40),
  NEXT_PUBLIC_HL_RECEIVER_FACTORY: '0x' + '2'.repeat(40),
  NEXT_PUBLIC_HL_RECEIVER_IMPLEMENTATION: '0x' + '3'.repeat(40),
  NEXT_PUBLIC_HL_PORTAL_TOKEN_ARTIFACT: '/aztec/portal_token-PortalToken.json',
  NEXT_PUBLIC_HL_PORTAL_DEPLOY_BLOCK: '123',
};
const mainnet = parsePortalConfig({
  ...common,
  NEXT_PUBLIC_HL_PORTAL_L1_CHAIN_ID: '1',
  NEXT_PUBLIC_HL_PORTAL_ASSETS: JSON.stringify([{ symbol: 'USDC', l1: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', l2: '0x' + 'b'.repeat(64), decimals: 6 }]),
}, 'mainnet');
const sepolia = parsePortalConfig({
  ...common,
  NEXT_PUBLIC_HL_PORTAL_L1_CHAIN_ID: '11155111',
  NEXT_PUBLIC_HL_PORTAL_ASSETS: JSON.stringify([{ symbol: 'DAI', l1: '0x' + 'a'.repeat(40), l2: '0x' + 'b'.repeat(64), decimals: 18 }]),
}, 'testnet');

describe('portal BN254 gate', () => {
  it('the parsed configs are valid, so only the gate decides', () => {
    expect(mainnet).not.toBeNull();
    expect(sepolia).not.toBeNull();
  });
  it('no guard recorded: no portal on Ethereum mainnet; Sepolia unaffected', () => {
    expect(portalAllowedOnChain(mainnet, null)).toBeNull();
    expect(portalAllowedOnChain(sepolia, null)).toEqual(sepolia);
    expect(portalAllowedOnChain(null, { kind: 'second-check', ref: 'docs/aztec/OXIDE_INTEGRATION.md' })).toBeNull();
  });
  it('a recorded guard lets the mainnet portal through', () => {
    expect(portalAllowedOnChain(mainnet, { kind: 'second-check', ref: 'docs/aztec/OXIDE_INTEGRATION.md' })).toEqual(mainnet);
    expect(portalAllowedOnChain(mainnet, { kind: 'post-bn254-proofs', ref: 'https://example.org/pr/1' })).toEqual(mainnet);
  });
  it('the registry is read strictly, and today records no guard', () => {
    expect(portalProofGuard({})).toBeNull();
    expect(portalProofGuard({ portalProofGuard: { kind: 'trust-me', ref: 'docs/x.md' } })).toBeNull();
    expect(portalProofGuard({ portalProofGuard: { kind: 'second-check', ref: 'x' } })).toBeNull();
    expect(portalProofGuard({ portalProofGuard: { kind: 'second-check', ref: 'docs/aztec/OXIDE_INTEGRATION.md' } })).toEqual({ kind: 'second-check', ref: 'docs/aztec/OXIDE_INTEGRATION.md' });
    expect((registry as { portalProofGuard?: unknown }).portalProofGuard).toBeNull();
    expect(portalProofGuard()).toBeNull();
  });
  it('the build uses the gate, and the readiness document states it', () => {
    expect(fs.readFileSync('lib/portal/config.ts', 'utf8')).toMatch(/export const PORTAL_CONFIG: PortalConfig \| null = portalAllowedOnChain\(parsePortalConfig\(/);
    expect(fs.readFileSync('docs/MAINNET_READINESS.md', 'utf8')).toContain('portalProofGuard');
    expect((registry as { audit?: unknown }).audit).toBeNull();
  });
});
