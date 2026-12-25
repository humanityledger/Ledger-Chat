/**
 * lib/aztec/wallet/config.ts
 *
 * Public configuration of the private payments wallet. Every value comes from
 * NEXT_PUBLIC_* variables written by `scripts/aztec/setup-testnet.mjs`; none of
 * them is secret except the faucet key, which is published on purpose (see
 * that script).
 *
 * By default the wallet only talks to the Aztec TEST network, and
 * `assertNetworkAllowed` refuses a node that settles on Ethereum mainnet, so a
 * mistyped variable cannot point real users at a network with real value.
 *
 * Aztec Alpha (mainnet) needs BOTH variables, set on purpose by the operator:
 *   NEXT_PUBLIC_AZTEC_NETWORK=alpha
 *   NEXT_PUBLIC_AZTEC_ALPHA_ENABLED=true
 * On Alpha there is no sponsor and no faucet: fees are paid in Fee Juice
 * bridged from L1 (lib/aztec/fee-juice.ts), and only tokens listed in
 * NEXT_PUBLIC_AZTEC_TOKENS that pass lib/aztec/token-check.ts are used.
 */
import { AZTEC_NETWORKS } from '../sequencer/networks';
import { WALLET_TYPED_DATA, WALLET_TYPED_DATA_ALPHA, type WalletTypedData } from './keys';
import { isRetiredToken, withoutGatedTokens } from '../../payments/assets';
import { cusdcPublicDecision, cusdcPublicEntry } from '../../payments/cusdc-public';
import { recordedCusdc } from '../../beta/cusdc-beta';
import deploymentRecord from '../../../deployments/aztec-mainnet.json';
import type { BetaVisibility } from '../../beta/cusdc-beta';

export type WalletNetwork = 'testnet' | 'mainnet';

/**
 * Wallet slots. USDC, DAI and ETH are the test network's tokens (on Alpha they are
 * empty). CUSDC is the slot for Clean USDC, issued by a third party (package 9): it stays
 * empty until every gate in lib/payments/assets.ts CUSDC_GATES is met (withoutGatedTokens), and it
 * exists only on Alpha.
 */
export type TokenKey = 'USDC' | 'DAI' | 'ETH' | 'CUSDC';

export interface TokenConfig {
  key: TokenKey;
  address: string;
  symbol: string;
  decimals: number;
}

export interface FaucetConfig {
  address: string;
  secret: string;
  salt: string;
  signingKey: string;
}

/** Sepolia. The Aztec test network settles here. */
export const TESTNET_L1_CHAIN_ID = 11155111;

/** Display order in the wallet. */
export const TOKEN_ORDER: TokenKey[] = ['USDC', 'DAI', 'ETH', 'CUSDC'];

/** The slots the test network must have filled (its faucet tokens). CUSDC is never one of them. */
export const TESTNET_TOKEN_KEYS: readonly TokenKey[] = ['USDC', 'DAI', 'ETH'];

/** The amount the faucet mints per request, in whole tokens. */
export const FAUCET_AMOUNT: Record<TokenKey, string> = { USDC: '100', DAI: '100', ETH: '0.05', CUSDC: '0' }; // cUSDC is never minted: no faucet, third-party issuer

function parseJson<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

// Each variable is read literally so that Next.js inlines it at build time.
const NETWORK: WalletNetwork = process.env.NEXT_PUBLIC_AZTEC_NETWORK === 'alpha' ? 'mainnet' : 'testnet';
const ALPHA_ENABLED = process.env.NEXT_PUBLIC_AZTEC_ALPHA_ENABLED === 'true';
const NODE_URL = process.env.NEXT_PUBLIC_AZTEC_NODE_URL || AZTEC_NETWORKS[NETWORK].publicNodeRpc;
const L1_CHAIN_ID = Number(process.env.NEXT_PUBLIC_AZTEC_L1_CHAIN_ID || AZTEC_NETWORKS[NETWORK].l1ChainId);
/** L1 block from which to look for this site's Fee Juice deposits when recovering claims. */
const L1_FROM_BLOCK = BigInt(process.env.NEXT_PUBLIC_AZTEC_L1_FROM_BLOCK || '0');
const EXPLORER = process.env.NEXT_PUBLIC_AZTEC_EXPLORER || (NETWORK === 'testnet' ? 'https://testnet.aztecscan.xyz' : '');
const SPONSORED_FPC = process.env.NEXT_PUBLIC_AZTEC_SPONSORED_FPC || '';
const TOKENS_RAW = parseJson<Partial<Record<TokenKey, Omit<TokenConfig, 'key'>>>>(process.env.NEXT_PUBLIC_AZTEC_TOKENS);
const FAUCET_RAW = parseJson<FaucetConfig>(process.env.NEXT_PUBLIC_AZTEC_FAUCET);
const CAPS_RAW = parseJson<Record<string, unknown>>(process.env.NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS);

/** Per-token agreement caps in base units, keyed by lowercase Aztec address. Malformed entries are dropped (fail-closed: no cap = refused). */
export function parseAgreementCaps(raw: Record<string, unknown> | null): Readonly<Record<string, bigint>> {
  const out: Record<string, bigint> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return Object.freeze(out);
  let dropped = 0;
  for (const [addr, v] of Object.entries(raw)) {
    // Decimal strings only: no sign, no hex, no exponent; 0 is not a cap.
    if (!/^0x[0-9a-fA-F]{64}$/.test(addr) || typeof v !== 'string' || !/^[0-9]{1,39}$/.test(v) || BigInt(v) <= 0n) {
      dropped++;
      continue;
    }
    out[addr.toLowerCase()] = BigInt(v);
  }
  if (dropped) console.warn(`NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS: ${dropped} malformed entr${dropped === 1 ? 'y' : 'ies'} ignored`);
  return Object.freeze(out);
}

/** Every token configured in NEXT_PUBLIC_AZTEC_TOKENS, before the gates. */
const CONFIGURED_TOKENS = TOKEN_ORDER.flatMap((key) => {
  if (key === 'CUSDC' && NETWORK !== 'mainnet') return [];
  const t = TOKENS_RAW?.[key];
  return t?.address ? [{ key, address: t.address, symbol: t.symbol, decimals: Number(t.decimals) }] : [];
}) as TokenConfig[];

const CONFIGURED_CUSDC = CONFIGURED_TOKENS.find((t) => t.key === 'CUSDC');

/**
 * cUSDC for everyone (lib/payments/cusdc-public.ts): the operator's switch and every
 * technical check, on Alpha only. CUSDC_GATES are not changed by it.
 */
export const CUSDC_PUBLIC: boolean =
  NETWORK === 'mainnet' &&
  cusdcPublicDecision({
    entry: cusdcPublicEntry(deploymentRecord),
    planned: recordedCusdc(deploymentRecord),
    configured: CONFIGURED_CUSDC,
    cap: CONFIGURED_CUSDC ? parseAgreementCaps(CAPS_RAW)[CONFIGURED_CUSDC.address.toLowerCase()] : null,
  }).ok;

/** What everyone may use: with cUSDC for everyone, every configured token except retired ones; otherwise the configured tokens without the gated ones (CUSDC_GATES). */
/** On Alpha a retired token is never listed, even if a variable still names it: private payments there are in cUSDC. */
const LISTED_TOKENS: TokenConfig[] = NETWORK === 'mainnet' ? CONFIGURED_TOKENS.filter((t) => !isRetiredToken(t.address)) : CONFIGURED_TOKENS;
const PUBLIC_TOKENS: readonly TokenConfig[] = Object.freeze(CUSDC_PUBLIC ? LISTED_TOKENS : withoutGatedTokens(LISTED_TOKENS));

/**
 * The configured cUSDC slot that the gates hide. Listed only for members of the closed cUSDC beta,
 * on Alpha, after the server confirms it (lib/beta/cusdc-beta-client.ts). Never any other token.
 */
export const BETA_TOKENS: readonly TokenConfig[] = Object.freeze(
  NETWORK === 'mainnet' && !CUSDC_PUBLIC ? CONFIGURED_TOKENS.filter((t) => t.key === 'CUSDC' && !PUBLIC_TOKENS.includes(t)) : [],
);

const WITH_BETA_TOKENS: readonly TokenConfig[] = Object.freeze([...PUBLIC_TOKENS, ...BETA_TOKENS]);

let betaVisibility: BetaVisibility = 'hidden';

/** The token list for a beta visibility. Two stable arrays, so the list identity changes only when it does. */
export function tokensFor(visibility: BetaVisibility, lists = { public: PUBLIC_TOKENS, withBeta: WITH_BETA_TOKENS }): readonly TokenConfig[] {
  return visibility === 'hidden' ? lists.public : lists.withBeta;
}

/** Set from the server's answer only (lib/beta/cusdc-beta-client.ts). Off the Alpha network or without a slot it stays hidden. */
export function setCusdcBetaVisibility(v: BetaVisibility): BetaVisibility {
  betaVisibility = NETWORK === 'mainnet' && BETA_TOKENS.length > 0 && (v === 'send' || v === 'exits') ? v : 'hidden';
  return betaVisibility;
}

export function getCusdcBetaVisibility(): BetaVisibility {
  return betaVisibility;
}

export const AZTEC_WALLET_CONFIG = {
  network: NETWORK,
  alphaEnabled: ALPHA_ENABLED,
  nodeUrl: NODE_URL,
  l1ChainId: L1_CHAIN_ID,
  l1FromBlock: L1_FROM_BLOCK,
  sponsoredFpc: NETWORK === 'testnet' ? SPONSORED_FPC : '',
  explorer: EXPLORER,
  rpcMaxBatch: Number(process.env.NEXT_PUBLIC_AZTEC_RPC_MAX_BATCH || 3),
  // cUSDC and any other planned token stay out until every gate is met (lib/payments/assets.ts),
  // except for members of the closed cUSDC beta (lib/beta/cusdc-beta.ts, setCusdcBetaVisibility).
  get tokens(): readonly TokenConfig[] {
    return tokensFor(betaVisibility);
  },
  agreementCaps: parseAgreementCaps(CAPS_RAW),
  // Test tokens only: there is never a faucet on Alpha.
  faucet: NETWORK === 'testnet' && FAUCET_RAW?.address ? FAUCET_RAW : null,
} as const;

type WalletReadiness = Pick<typeof AZTEC_WALLET_CONFIG, 'network' | 'alphaEnabled' | 'tokens' | 'sponsoredFpc'>;

/**
 * True when the operator setup has been run and the wallet can work.
 *
 * On Alpha, enabling Alpha on purpose is enough: the wallet opens, creates the
 * account from bridged Fee Juice and pays fees with it, even before any private
 * token is configured. Token flows stay off until hasPrivateTokens() is true,
 * and every configured token still has to pass token-check.ts when the wallet
 * opens (fail-closed).
 */
export function isWalletConfigured(cfg: WalletReadiness = AZTEC_WALLET_CONFIG): boolean {
  if (cfg.network === 'mainnet') {
    return cfg.alphaEnabled;
  }
  // Every faucet slot filled (not cUSDC, which is Alpha-only and gated): counting TOKEN_ORDER would break testnet readiness.
  return TESTNET_TOKEN_KEYS.every((k) => cfg.tokens.some((t) => t.key === k)) && !!cfg.sponsoredFpc;
}

/** True when at least one private token is configured (Shield, Unshield, Send, agreements). */
export function hasPrivateTokens(cfg: Pick<typeof AZTEC_WALLET_CONFIG, 'tokens'> = AZTEC_WALLET_CONFIG): boolean {
  return cfg.tokens.length > 0;
}

/** Shown wherever a token flow would be, while no private token is configured. */
export const NO_PRIVATE_TOKENS_MESSAGE =
  NETWORK === 'mainnet'
    ? 'Private payments on Aztec Alpha are in cUSDC, open to members of the closed beta. Join with your invitation at ledgerchat.org/beta.'
    : 'Only Fee Juice is available for now. Private tokens will be switched on once they are configured.';

/** What the user signs to open the wallet; differs per network (keys.ts). */
export function walletTypedData(): WalletTypedData {
  return AZTEC_WALLET_CONFIG.network === 'mainnet' ? WALLET_TYPED_DATA_ALPHA : WALLET_TYPED_DATA;
}

/** Words for the interface. */
export function networkLabel(): string {
  return AZTEC_WALLET_CONFIG.network === 'mainnet' ? 'Aztec Alpha' : 'Aztec test network';
}

export function tokenConfig(key: TokenKey): TokenConfig {
  const t = AZTEC_WALLET_CONFIG.tokens.find((x) => x.key === key);
  if (!t) {
    throw new Error(
      AZTEC_WALLET_CONFIG.network === 'mainnet'
        ? `Token ${key} is not configured on ${networkLabel()} (NEXT_PUBLIC_AZTEC_TOKENS).`
        : `Token ${key} is not configured. Run scripts/aztec/setup-testnet.mjs.`,
    );
  }
  return t;
}

export function assertTestNetwork(l1ChainId: number) {
  if (l1ChainId === 1) {
    throw new Error('This wallet only runs on the Aztec test network. The configured node settles on Ethereum mainnet.');
  }
}

/**
 * The node must settle where this build was configured to run, and Alpha
 * must have been enabled on purpose. Replaces assertTestNetwork in the wallet.
 */
export function assertNetworkAllowed(l1ChainId: number, cfg: Pick<typeof AZTEC_WALLET_CONFIG, 'network' | 'alphaEnabled'> = AZTEC_WALLET_CONFIG) {
  const mainnetNode = l1ChainId === AZTEC_NETWORKS.mainnet.l1ChainId;
  if (cfg.network === 'testnet') {
    if (mainnetNode) assertTestNetwork(l1ChainId);
    return;
  }
  if (!cfg.alphaEnabled) {
    throw new Error('Aztec Alpha is not enabled on this server (NEXT_PUBLIC_AZTEC_ALPHA_ENABLED).');
  }
  if (!mainnetNode) {
    throw new Error('This wallet is configured for Aztec Alpha, but the node does not settle on Ethereum mainnet.');
  }
}

export function explorerTxUrl(txHash: string) {
  return AZTEC_WALLET_CONFIG.explorer ? `${AZTEC_WALLET_CONFIG.explorer}/tx-effects/${txHash}` : '';
}
