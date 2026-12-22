/**
 * lib/gifts/relay.ts (server only: it reads a private key from the environment): sends a signed order to the contract
 * and pays its gas. That key only ever holds a little ETH for gas: it cannot move anyone's money or gifts, because
 * the contract checks the signatures.
 */
import { createPublicClient, createWalletClient, decodeErrorResult, encodeFunctionData, http, nonceManager, type Chain, type Hex, type Transport } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { base, baseSepolia } from 'viem/chains';
import { BASE, type GiftsConfig } from './config';
import { GIFTS_ABI } from './contract';
import { GiftError, readRevert } from './errors';
import type { GiftCall } from './orders';

/** Above this, something is wrong with the network or with the call: 0.0005 ETH for one order. */
const MAX_COST = 500_000_000_000_000n;

/** Everything an RPC error says, with the contract's own errors by their name. */
export function reasonOf(e: unknown): string {
  const out: string[] = [];
  for (let x = e as { cause?: unknown; message?: string; data?: unknown; details?: string } | undefined, i = 0; x && typeof x === 'object' && i < 8; x = x.cause as typeof x, i++) {
    out.push(x.message ?? '', x.details ?? ''); const raw = typeof x.data === 'string' ? x.data : /return data: (0x[0-9a-f]{8,})/.exec(x.message ?? '')?.[1];
    if (raw) try { out.push(decodeErrorResult({ abi: GIFTS_ABI, data: raw as Hex }).errorName); } catch { /* an error of USDC: its words are in the message */ }
  }
  return out.join(' ');
}

export const relayReady = (): boolean => /^0x[0-9a-fA-F]{64}$/.test(process.env.GIFTS_RELAYER_KEY ?? '');

let made: { key: string; account: ReturnType<typeof privateKeyToAccount> } | null = null;
function relayer(): ReturnType<typeof privateKeyToAccount> {
  const key = process.env.GIFTS_RELAYER_KEY ?? ''; if (!relayReady()) throw new GiftError('OFF');
  // One account for the whole process, so two orders at the same time do not take the same nonce.
  if (made?.key !== key) made = { key, account: privateKeyToAccount(key as Hex, { nonceManager }) };
  return made.account;
}

let line: Promise<unknown> = Promise.resolve();

export async function relay(config: GiftsConfig, call: GiftCall, /** Only the tests: another chain, where gas costs something else. */ on: { chain?: Chain; transport?: Transport; maxCost?: bigint } = {}): Promise<Hex> {
  const account = relayer(), chain = on.chain ?? (config.chainId === BASE ? base : baseSepolia), transport = on.transport ?? http(process.env.GIFTS_RPC_URL || config.rpc, { timeout: 12_000, retryCount: 1 });
  const pub = createPublicClient({ chain, transport }), to = config.contract, data = encodeFunctionData({ abi: GIFTS_ABI, ...call });
  // First without sending: an order that would fail costs nothing.
  try { await pub.call({ account: account.address, to, data }); } catch (e) { throw new GiftError(readRevert(reasonOf(e))); }
  let gas: bigint, fees: { maxFeePerGas: bigint; maxPriorityFeePerGas: bigint };
  try { [gas, fees] = await Promise.all([pub.estimateGas({ account: account.address, to, data }), pub.estimateFeesPerGas()]); } catch { throw new GiftError('NETWORK'); }
  gas = (gas * 12n) / 10n;
  if (gas * fees.maxFeePerGas > (on.maxCost ?? MAX_COST)) { console.error('[gifts] an order would cost more than allowed'); throw new GiftError('OFF'); }
  // One at a time and in order: if one fails, the numbers of the ones behind it are still right.
  const sent = line.then(async () => {
    try { return await createWalletClient({ account, chain, transport }).sendTransaction({ to, data, gas, maxFeePerGas: fees.maxFeePerGas, maxPriorityFeePerGas: fees.maxPriorityFeePerGas }); } catch (e) {
      nonceManager.reset({ address: account.address, chainId: chain.id }); console.error('[gifts] could not send:', e instanceof Error ? e.name : 'unknown'); throw new GiftError('NETWORK');
    }
  });
  line = sent.catch(() => {});
  return sent;
}
