/**
 * lib/gifts/config.ts: whether there are gifts, and where (deployments/gifts.json). Everything about gifts asks
 * here first, so with nothing deployed the app is exactly as before.
 */
import type { Address } from 'viem';
import deployment from '@/deployments/gifts.json';
import { moneyInApp } from '@/lib/edition/play';

/** The first edition: free, and kept by Ledger Chat until there is a contract (lib/gifts/free.ts). It is no chain. */
export const FREE = 0;
export const BASE = 8453, BASE_SEPOLIA = 84532, LOCAL = 31337;
export interface GiftsConfig { chainId: number; contract: Address; usdc: Address; /** The coins are worth nothing: a test network. */ test: boolean; explorer: string | null; rpc: string; /** The first edition: nothing is paid and nothing is on a chain. */ free?: boolean }
interface Deployment { enabled: boolean; /** Without a contract, the five gifts can be looked at; nothing can be given. */ preview?: boolean; /** Until there is a contract, gifts are free and Ledger Chat keeps them. */ free?: boolean; audit: string | null; chainId: number; contract: string | null; usdc: string | null }

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const NETWORKS: Readonly<Record<number, { explorer: string | null; rpc: string; test: boolean }>> = {
  [BASE]: { explorer: 'https://basescan.org', rpc: 'https://base.drpc.org', test: false },
  [BASE_SEPOLIA]: { explorer: 'https://sepolia.basescan.org', rpc: 'https://sepolia.base.org', test: true },
  [LOCAL]: { explorer: null, rpc: 'https://gifts-local.test/rpc', test: true },
};

/** Null unless there is a contract, it is turned on and, where money is real, it has an external audit. */
export function readDeployment(d: Deployment, harness = false): GiftsConfig | null {
  const net = NETWORKS[d.chainId];
  if (!net || d.enabled !== true || !d.contract || !ADDRESS.test(d.contract) || !d.usdc || !ADDRESS.test(d.usdc)) return null;
  if (!net.test && !d.audit) return null;
  if (d.chainId === LOCAL && !harness) return null;
  return { chainId: d.chainId, contract: d.contract as Address, usdc: d.usdc as Address, ...net };
}

let local: GiftsConfig | null = null;
/** For the harness of the end-to-end tests only (NEXT_PUBLIC_E2E_HARNESS): the contract on a chain on this computer. */
export function localChainForTests(contract: string, usdc: string): void {
  if (process.env.NEXT_PUBLIC_E2E_HARNESS === '1') local = readDeployment({ enabled: true, audit: null, chainId: LOCAL, contract, usdc }, true);
}
const NONE = `0x${'0'.repeat(40)}` as Address, EDITION: GiftsConfig = { chainId: FREE, contract: NONE, usdc: NONE, test: false, explorer: null, rpc: '', free: true };
/** The Android app 1.0 has no payments (lib/edition/play.ts): there, only the free edition. */
export const giftsConfig = (): GiftsConfig | null => (moneyInApp() ? local ?? readDeployment(deployment) : null) ?? ((deployment as Deployment).free === true ? EDITION : null);
export const giftsOn = (): boolean => giftsConfig() !== null;
/** Whether the app has a door to the gifts: to give them or, while there is no contract, only to look at them. */
export const giftsShown = (): boolean => giftsOn() || (deployment as Deployment).preview === true;
