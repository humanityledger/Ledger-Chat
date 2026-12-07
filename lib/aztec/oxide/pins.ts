/**
 * lib/aztec/oxide/pins.ts — every Oxide value the wallet would use, in one place, read from
 * deployments/aztec-mainnet.json → oxide.pins (prompt F2.2).
 *
 * Strict: a value with the wrong shape, a rollup version or chain other than the network we pin, or
 * an asset without a cap makes the whole entry null. `verifiedOnChain` stays false until
 * scripts/aztec/oxide-preflight.mjs has read the values on Ethereum and a person records the result;
 * until then nothing may use them (lib/aztec/oxide/flag.ts).
 */
import registry from '../../../deployments/aztec-mainnet.json';

export interface OxideAsset {
  symbol: string;
  /** The token's own name. With the symbol and the values below it fixes the token's address (token.ts). */
  name: string;
  /** How the wallet names it: never presented as Ledger Chat's own. */
  label: string;
  underlying: `0x${string}`;
  l1Portal: `0x${string}`;
  l2Token: `0x${string}`;
  /** Oxide's PlainWithdrawalExecutor for this portal: it pays a withdrawal to a person's address, less its own fee. */
  withdrawalExecutor: `0x${string}`;
  decimals: number;
  /** Largest amount one note may carry, in base units. */
  maxNoteAmount: bigint;
}

export interface OxidePins {
  readOn: string;
  verifiedOnChain: boolean;
  l1ChainId: number;
  rollupVersion: number;
  teeRegistry: `0x${string}`;
  /** 48 bytes, hex without 0x. */
  releasePcr0: string;
  enclaveUrl: string;
  assets: OxideAsset[];
}

const addr20 = (v: unknown): v is `0x${string}` => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v);
const field32 = (v: unknown): v is `0x${string}` => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v);

function asset(a: unknown): OxideAsset | null {
  if (!a || typeof a !== 'object') return null;
  const x = a as Record<string, unknown>;
  if (typeof x.symbol !== 'string' || !/^[A-Z0-9]{2,12}$/.test(x.symbol)) return null;
  if (typeof x.name !== 'string' || !/^[\x20-\x7e]{1,31}$/.test(x.name)) return null;
  if (typeof x.label !== 'string' || !/Oxide/.test(x.label) || /Ledger Chat/i.test(x.label)) return null;
  if (!addr20(x.underlying) || !addr20(x.l1Portal) || !field32(x.l2Token) || !addr20(x.withdrawalExecutor)) return null;
  if (!Number.isInteger(x.decimals) || (x.decimals as number) < 0 || (x.decimals as number) > 36) return null;
  if (typeof x.maxNoteAmount !== 'string' || !/^[1-9]\d{0,77}$/.test(x.maxNoteAmount)) return null;
  return { symbol: x.symbol, name: x.name, label: x.label, underlying: x.underlying, l1Portal: x.l1Portal, l2Token: x.l2Token, withdrawalExecutor: x.withdrawalExecutor, decimals: x.decimals as number, maxNoteAmount: BigInt(x.maxNoteAmount) };
}

export function oxidePins(reg: unknown = registry): OxidePins | null {
  const r = reg as { network?: { l1ChainId?: unknown; rollupVersion?: unknown }; oxide?: { pins?: unknown } } | null;
  const p = r?.oxide?.pins as Record<string, unknown> | undefined;
  if (!p || typeof p !== 'object') return null;
  if (typeof p.readOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.readOn)) return null;
  if (typeof p.verifiedOnChain !== 'boolean') return null;
  if (p.l1ChainId !== r?.network?.l1ChainId || p.rollupVersion !== r?.network?.rollupVersion) return null;
  if (!addr20(p.teeRegistry)) return null;
  if (typeof p.releasePcr0 !== 'string' || !/^[0-9a-f]{96}$/.test(p.releasePcr0)) return null;
  if (typeof p.enclaveUrl !== 'string' || !/^https:\/\/[a-z0-9.-]+(:\d+)?\/[^\s]*$/.test(p.enclaveUrl)) return null;
  if (!Array.isArray(p.assets) || p.assets.length === 0) return null;
  const assets = p.assets.map(asset);
  if (assets.some((a) => a === null)) return null;
  return {
    readOn: p.readOn,
    verifiedOnChain: p.verifiedOnChain,
    l1ChainId: p.l1ChainId as number,
    rollupVersion: p.rollupVersion as number,
    teeRegistry: p.teeRegistry,
    releasePcr0: p.releasePcr0,
    enclaveUrl: p.enclaveUrl,
    assets: assets as OxideAsset[],
  };
}
