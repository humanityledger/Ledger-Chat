/**
 * lib/payments/assets.ts
 *
 * What each asset in Ledger Chat payments IS, in one place (operator decision PA-1, 19/11/2026,
 * docs/alpha/OPERATOR_DECISIONS.md):
 *
 *  - cUSDC (Clean USDC, bridged to Aztec by human.tech's Shield and issued by them, not by us) is
 *    the planned asset for real payments. It stays OFF until every gate in CUSDC_GATES is met and
 *    a pull request moves it from `plannedTokens` to `tokens` in deployments/aztec-mainnet.json.
 *  - AZTEC, as Fee Juice, only pays network fees. Aztec makes it non-transferable on L2, so it is
 *    never a payment asset.
 *
 * Nothing here enables anything: the wallet still lists only tokens recorded in `tokens` and
 * configured in NEXT_PUBLIC_AZTEC_TOKENS (scripts/aztec/check-alpha-config.mjs, fail-closed).
 */
import registry from '../../deployments/aztec-mainnet.json';

export type AssetRole = 'real' | 'fees';

/** Addresses this project retired (deployments/aztec-mainnet.json, retiredTokens). */
const RETIRED_ADDRESSES: ReadonlySet<string> = new Set(
  ((registry as { retiredTokens?: { address: string }[] }).retiredTokens ?? []).map((t) => t.address.toLowerCase()),
);

/** A retired token is never listed, whatever the configuration calls it. */
export function isRetiredToken(address: string | undefined | null): boolean {
  return !!address && RETIRED_ADDRESSES.has(address.trim().toLowerCase());
}

export interface PlannedToken {
  symbol: string;
  name: string;
  decimals: number;
  address: string;
  issuer: string;
  network: string;
  role: AssetRole;
  status: 'planned';
  source: string;
  readOn: string;
  verifiedOnChain: boolean;
}

/** Tokens recorded for later, never listed by the wallet. */
export const PLANNED_TOKENS: readonly PlannedToken[] = ((registry as { plannedTokens?: PlannedToken[] }).plannedTokens ?? []);

export interface Gate {
  id: string;
  label: string;
  met: boolean;
  evidence: string;
}

/**
 * cUSDC is switched on only when all of these are true, each with evidence recorded in the
 * repository. Set `met` to true in the same pull request that adds the evidence.
 */
export const CUSDC_GATES: readonly Gate[] = [
  { id: 'legal', label: 'Written legal note: Ledger Chat is non-custodial software and not a crypto-asset service provider for cUSDC payments', met: false, evidence: 'none yet (meeting with counsel, 19/11/2026)' },
  { id: 'entity', label: 'The operating company (S.L.) exists and its terms of use and privacy policy cover real payments', met: false, evidence: 'none yet' },
  { id: 'onchain', label: 'The cUSDC address read from Shield is confirmed on the Aztec v6 node by the read-only preflight (class and instance)', met: false, evidence: 'none yet' },
  { id: 'alpha', label: 'Closed alpha with the test token finished: delivery and payment metrics within their targets (docs/alpha/TESTER_MISSIONS.md)', met: false, evidence: 'none yet' },
  { id: 'operator', label: 'The operator signs the switch-on, with a cap per payment in cUSDC', met: false, evidence: 'none yet' },
  // Gate 3 of the preliminary legal note (19/11/2026, B.7 and the action plan):
  { id: 'issuerWrittenClassification', label: 'Written answer from human.tech: how cUSDC qualifies under MiCA, which entity issues it, and who guarantees redemption 1:1', met: false, evidence: 'none yet' },
  { id: 'legalNoteNotCasp', label: 'Note from counsel: the integration does not make the company a crypto-asset service provider or a payment service provider', met: false, evidence: 'none yet' },
  { id: 'sanctionsPolicy', label: 'Policy on users from sanctioned countries (EU Regulation 833/2014 art. 5b and similar), with how it is applied', met: false, evidence: 'none yet' },
  { id: 'insurance', label: 'Professional liability and cyber insurance in force for real payments', met: false, evidence: 'none yet' },
];

export const cusdcReady = (gates: readonly Gate[] = CUSDC_GATES): boolean => gates.every((g) => g.met);

/**
 * The wallet's own guard: a planned token (cUSDC) is never listed while any gate is unmet, even if
 * someone configures it. Applied in lib/aztec/wallet/config.ts.
 */
export function withoutGatedTokens<T extends { symbol: string; address: string }>(tokens: T[], gates: readonly Gate[] = CUSDC_GATES): T[] {
  if (cusdcReady(gates)) return tokens;
  const planned = new Set(PLANNED_TOKENS.flatMap((p) => [p.symbol.toLowerCase(), p.address.toLowerCase()]));
  return tokens.filter((t) => !planned.has(t.symbol.toLowerCase()) && !planned.has(t.address.toLowerCase()));
}

/** The role of a recorded or planned symbol. */
export function roleOf(symbol: string): AssetRole | null {
  const s = symbol.trim().toUpperCase();
  if (s === 'AZTEC' || s === 'FEE JUICE') return 'fees';
  const planned = PLANNED_TOKENS.find((t) => t.symbol.toUpperCase() === s);
  return planned ? planned.role : null;
}
