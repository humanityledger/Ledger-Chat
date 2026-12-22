/**
 * A chain in memory for the gifts tests: the real contract, compiled with the project's solc (a dependency of
 * Hardhat, so nothing is downloaded), on Hardhat's own network. Nothing here touches a public network.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createPublicClient, createTestClient, createWalletClient, custom, defineChain, type Abi, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const localChain = defineChain({ id: 31337, name: 'Local', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: ['http://127.0.0.1:8545'] } } });

export interface Compiled { abi: Abi; bytecode: Hex; size: number }
let cache: Record<string, Compiled> | null = null;
export function compile(): Record<string, Compiled> {
  if (cache) return cache;
  const solc = require('solc') as { compile: (input: string, o: { import: (p: string) => { contents?: string; error?: string } }) => string };
  const files = ['contracts/gifts/LedgerChatGifts.sol', 'contracts/mocks/MockUSDC3009.sol'];
  const out = JSON.parse(solc.compile(JSON.stringify({
    language: 'Solidity',
    sources: Object.fromEntries(files.map((f) => [f, { content: fs.readFileSync(path.join(ROOT, f), 'utf8') }])),
    settings: { evmVersion: 'cancun', optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } } },
  }), { import: (p) => { try { return { contents: fs.readFileSync(path.join(ROOT, 'node_modules', p), 'utf8') }; } catch { return { error: `${p} not found` }; } } })) as {
    errors?: { severity: string; formattedMessage: string }[];
    contracts: Record<string, Record<string, { abi: Abi; evm: { bytecode: { object: string }; deployedBytecode: { object: string } } }>>;
  };
  const bad = (out.errors ?? []).filter((e) => e.severity === 'error' || /contracts\/(gifts|mocks\/MockUSDC3009)/.test(e.formattedMessage));
  if (bad.length) throw new Error(bad.map((e) => e.formattedMessage).join('\n'));
  cache = {};
  for (const f of files) for (const [name, c] of Object.entries(out.contracts[f])) if (c.evm.bytecode.object) cache[name] = { abi: c.abi, bytecode: `0x${c.evm.bytecode.object}`, size: c.evm.deployedBytecode.object.length / 2 };
  return cache;
}

/** Hardhat's public test keys: known to everyone, never for a real network. */
export const KEYS = [
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80', '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
  '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a', '0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6',
  '0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a', '0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba',
] as const;

export async function openChain() {
  const { createProvider } = require('hardhat/internal/core/providers/construction') as { createProvider: (c: unknown, n: string) => Promise<{ request: (a: { method: string; params?: unknown[] }) => Promise<unknown> }> };
  const { resolveConfig } = require('hardhat/internal/core/config/config-resolution') as { resolveConfig: (p: string, c: unknown) => unknown };
  const provider = await createProvider(resolveConfig(path.join(ROOT, 'hardhat.config.js'), { solidity: '0.8.24', networks: { hardhat: { chainId: 31337, hardfork: 'cancun' } } }), 'hardhat');
  const transport = custom({ request: (a) => provider.request(a as { method: string }) }, { retryCount: 0 });
  const pub = createPublicClient({ chain: localChain, transport, pollingInterval: 5 });
  const [owner, relayer, ana, bob, eve, treasury] = KEYS.map((k) => privateKeyToAccount(k));
  const as = (account: typeof owner) => createWalletClient({ account, chain: localChain, transport });
  const deploy = async (name: string, args: unknown[]): Promise<Address> => {
    const c = compile()[name];
    const hash = await as(owner).deployContract({ abi: c.abi, bytecode: c.bytecode, args });
    return (await pub.waitForTransactionReceipt({ hash })).contractAddress!;
  };
  return { provider, transport, pub, test: createTestClient({ chain: localChain, transport, mode: 'hardhat' }), as, deploy, owner, relayer, ana, bob, eve, treasury };
}
