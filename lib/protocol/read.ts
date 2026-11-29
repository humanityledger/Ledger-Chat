/**
 * lib/protocol/read.ts — server only.
 *
 * Reads one snapshot for the protocol dashboard: the pinned Aztec Alpha node, the deployment
 * record and the recorded HLC token's public storage. Every read has a
 * timeout and fails closed: a failed read becomes an error in the snapshot, which the dashboard
 * shows as "Not read". Nothing falls back to a default figure.
 *
 * Snapshots are cached for 60 s and concurrent requests share one read (single flight), so the
 * public endpoint costs the node at most a few calls a minute however many people open it.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import mainnetRecord from '../../deployments/aztec-mainnet.json';
import { AZTEC_NETWORKS } from '@/lib/aztec/sequencer/networks';
import { identifyNode } from '@/lib/aztec/fees';
import { authorizedMainnetRecord } from '@/lib/aztec/agreement-policy';
import { relayUpstreams } from '@/lib/aztec/node-relay';
import { recordedCusdc } from '@/lib/beta/cusdc-beta';
import {
  buildMetrics,
  canonicalJson,
  fieldHex,
  HOW_TO_VERIFY,
  parseField,
  parseSafeInt,
  storageSlot,
  type ProtocolReportBody,
  type RecordedToken,
  type Snapshot,
} from './metrics';

const RPC_TIMEOUT_MS = 8_000;
const CACHE_MS = 60_000;
const PINS = AZTEC_NETWORKS.mainnet;
const HEX32 = /^0x[0-9a-f]{64}$/i;

class RpcError extends Error {}

async function jsonRpc(url: string, method: string, params: unknown[]): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
    });
  } catch (e) {
    throw new RpcError(e instanceof Error && e.name === 'TimeoutError' ? `${method} timed out` : `${method} unreachable`);
  }
  if (!res.ok) throw new RpcError(`${method} answered HTTP ${res.status}`);
  const body: any = await res.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new RpcError(`${method} answered no JSON`);
  if (body.error) throw new RpcError(`${method} error: ${String(body.error?.message ?? 'unknown').slice(0, 120)}`);
  if (!('result' in body)) throw new RpcError(`${method} answered no result`);
  return body.result;
}

/** The node for Alpha: the operator's configured upstream when the build runs on Alpha, else the pinned public node. */
function nodeUrl(): string {
  if (process.env.NEXT_PUBLIC_AZTEC_NETWORK === 'alpha') {
    const [first] = relayUpstreams(process.env);
    if (first) return first;
  }
  return PINS.publicNodeRpc;
}

function recordedTokens(raw: any): RecordedToken[] {
  if (!Array.isArray(raw?.tokens)) return [];
  return raw.tokens
    .filter(
      (t: any) =>
        t &&
        t.status === 'active' &&
        typeof t.symbol === 'string' &&
        Number.isInteger(t.decimals) &&
        t.decimals >= 0 &&
        t.decimals <= 36 &&
        HEX32.test(String(t.address)) &&
        HEX32.test(String(t.deployTx)) &&
        Number.isInteger(t.deployBlock) &&
        t.deployBlock > 0,
    )
    .map((t: any) => ({
      symbol: t.symbol,
      name: typeof t.name === 'string' ? t.name : undefined,
      decimals: t.decimals,
      address: String(t.address).toLowerCase(),
      deployTx: String(t.deployTx).toLowerCase(),
      deployBlock: t.deployBlock,
    }));
}

function readRecord(): Snapshot['record'] {
  const raw: any = mainnetRecord;
  const authorized = authorizedMainnetRecord(raw, { l1ChainId: PINS.l1ChainId, rollupVersion: PINS.rollupVersion });
  if (!authorized) return undefined;
  return {
    contracts: (authorized.contracts as ReadonlyArray<{ name: string }>).map((c) => c.name),
    tokens: recordedTokens(raw),
    audit: authorized.audit !== null,
    cusdc: recordedCusdcFacts(raw),
    beta: recordedBeta(raw),
  };
}

/** The payment token on Alpha (cUSDC, issued by human.tech) as the record states it. Facts only, nothing read. */
function recordedCusdcFacts(raw: unknown): NonNullable<Snapshot['record']>['cusdc'] {
  const t: any = recordedCusdc(raw);
  if (!t || !HEX32.test(String(t.address)) || !Number.isInteger(t.decimals)) return undefined;
  return {
    name: typeof t.name === 'string' ? t.name : 'cUSDC',
    address: String(t.address).toLowerCase(),
    decimals: t.decimals,
    issuer: typeof t.issuer === 'string' ? t.issuer : undefined,
    verifiedOnChain: t.verifiedOnChain === true,
    readOn: typeof t.readOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.readOn) ? t.readOn : undefined,
    source: typeof t.source === 'string' && /^https:\/\//.test(t.source) ? t.source : undefined,
  };
}

/** The closed cUSDC beta as recorded: on or off, until when, how many members at most. */
function recordedBeta(raw: unknown): NonNullable<Snapshot['record']>['beta'] {
  const b: any = (raw as any)?.cusdcBeta;
  if (!b || typeof b !== 'object') return undefined;
  const until = typeof b.until === 'string' && Number.isFinite(Date.parse(b.until)) ? b.until : undefined;
  return {
    enabled: b.enabled === true,
    until,
    maxTesters: Number.isInteger(b.maxTesters) && b.maxTesters > 0 ? b.maxTesters : undefined,
  };
}

/**
 * Storage slots of the standard Token contract, from the artifact the client itself trusts
 * (@aztec-labs/noir-contracts.js, pinned in package.json). Read from disk, not assumed.
 */
let tokenSlots: { totalSupply: bigint; admin: bigint } | { error: string } | undefined;
function readTokenSlots(): { totalSupply: bigint; admin: bigint } | { error: string } {
  if (tokenSlots) return tokenSlots;
  try {
    const dir = join(process.cwd(), 'node_modules', '@aztec-labs', 'noir-contracts.js', 'artifacts');
    const file = readdirSync(dir).find((f) => /^token_contract-Token\.json$/i.test(f));
    if (!file) return (tokenSlots = { error: 'Token artifact not found on the server' });
    const artifact = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    const totalSupply = storageSlot(artifact, 'Token', 'total_supply');
    const admin = storageSlot(artifact, 'Token', 'admin');
    if (totalSupply === undefined || admin === undefined) return (tokenSlots = { error: 'storage layout not found in the Token artifact' });
    return (tokenSlots = { totalSupply, admin });
  } catch {
    return (tokenSlots = { error: 'Token artifact could not be read on the server' });
  }
}

async function readPublicField(url: string, block: number, contract: string, slot: bigint): Promise<bigint | { error: string }> {
  try {
    const v = parseField(await jsonRpc(url, 'node_getPublicStorageAt', [block, contract, fieldHex(slot)]));
    return v === undefined ? { error: 'the node answered a malformed value' } : v;
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'read failed' };
  }
}

/** The node's latest block (node_getBlockNumber), or null when it does not answer in time. */
export async function readBlockNumber(): Promise<number | null> {
  try {
    const v = parseSafeInt(await jsonRpc(nodeUrl(), 'node_getBlockNumber', []));
    return v === undefined ? null : v;
  } catch {
    return null;
  }
}

export async function readSnapshot(): Promise<Snapshot> {
  const url = nodeUrl();
  let nodeHost = 'unknown';
  try {
    nodeHost = new URL(url).host;
  } catch {
    /* host stays unknown */
  }

  const record = readRecord();

  const nodeResult = await (async (): Promise<Snapshot['node']> => {
      try {
        const [blockRaw, info]: [unknown, any] = await Promise.all([
          jsonRpc(url, 'node_getBlockNumber', []),
          jsonRpc(url, 'node_getNodeInfo', []),
        ]);
        const blockNumber = parseSafeInt(blockRaw);
        const l1ChainId = parseSafeInt(info?.l1ChainId);
        const rollupVersion = parseSafeInt(info?.rollupVersion);
        if (blockNumber === undefined || l1ChainId === undefined || rollupVersion === undefined || typeof info?.nodeVersion !== 'string') {
          return { ok: false, error: 'the node answered an unexpected shape' };
        }
        const identity = identifyNode(info);
        // 29 Nov 2026: Aztec moved the Alpha nodes to 6.1.0 while this build pins 6.0.0, and every figure
        // turned red ("Mismatch", "Node unreachable") although the rollup, the chain and the contracts were
        // the same. The node's software version does not change the protocol (the wallet already lets it
        // through: lib/aztec/wallet/client.ts), so it is reported as a note, not as drift.
        const drift =
          identity.network !== 'mainnet'
            ? [`L1 chain ${l1ChainId} is not Ethereum mainnet`]
            : identity.drift.filter((d) => d.field !== 'nodeVersion').map((d) => `${d.field} ${d.actual} (expected ${d.expected})`);
        const versionNote = identity.drift.find((d) => d.field === 'nodeVersion');
        const portal = info?.l1ContractAddresses?.feeJuicePortalAddress;
        if (typeof portal === 'string' && portal.toLowerCase() !== PINS.l1.feeJuicePortal.toLowerCase()) {
          drift.push(`feeJuicePortal ${portal} (expected ${PINS.l1.feeJuicePortal})`);
        }
        return { ok: true, blockNumber, nodeVersion: info.nodeVersion, l1ChainId, rollupVersion, drift, ...(versionNote ? { builtFor: versionNote.expected } : {}) };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : 'read failed' };
      }
    })();

  // Token storage only from a node that matches the pins, at the block just read.
  let token: Snapshot['token'];
  const hlc = record?.tokens.find((t) => t.symbol === 'HLC');
  if (hlc) {
    if (!nodeResult.ok) {
      token = { totalSupply: { error: 'the node did not answer' }, admin: { error: 'the node did not answer' } };
    } else if (nodeResult.drift.length) {
      token = { totalSupply: { error: 'the node differs from the pins' }, admin: { error: 'the node differs from the pins' } };
    } else {
      const slots = readTokenSlots();
      if ('error' in slots) {
        token = { totalSupply: { error: slots.error }, admin: { error: slots.error } };
      } else {
        const [totalSupply, admin] = await Promise.all([
          readPublicField(url, nodeResult.blockNumber, hlc.address, slots.totalSupply),
          readPublicField(url, nodeResult.blockNumber, hlc.address, slots.admin),
        ]);
        // total_supply is a u128: anything wider is not a supply and is refused.
        token = {
          totalSupply: typeof totalSupply === 'bigint' && totalSupply >= 2n ** 128n ? { error: 'value wider than u128' } : totalSupply,
          admin,
        };
      }
    }
  }

  return {
    nodeHost,
    node: nodeResult,
    record,
    token,
    pins: {
      l1ChainId: PINS.l1ChainId,
      rollup: PINS.l1.rollup,
      feeJuicePortal: PINS.l1.feeJuicePortal,
      nodeVersion: PINS.nodeVersion,
      rollupVersion: PINS.rollupVersion,
    },
  };
}

export interface ProtocolReport extends ProtocolReportBody {
  digestAlgorithm: 'sha256';
  digest: string;
}

export function buildReport(snapshot: Snapshot, now: Date = new Date()): ProtocolReport {
  const body: ProtocolReportBody = {
    schema: 'hl-protocol-metrics/v1',
    generatedAt: now.toISOString(),
    network: { name: PINS.label, l1ChainId: PINS.l1ChainId, rollupVersion: PINS.rollupVersion },
    anchorBlock: snapshot.node.ok ? snapshot.node.blockNumber : null,
    metrics: buildMetrics(snapshot),
    howToVerify: HOW_TO_VERIFY,
  };
  const digest = createHash('sha256').update(canonicalJson(body)).digest('hex');
  return { ...body, digestAlgorithm: 'sha256', digest };
}

let cache: { at: number; report: ProtocolReport } | undefined;
let inFlight: Promise<ProtocolReport> | undefined;

/** The current report: cached for 60 s, one read at a time. */
export function currentReport(): Promise<ProtocolReport> {
  if (cache && Date.now() - cache.at < CACHE_MS) return Promise.resolve(cache.report);
  if (inFlight) return inFlight;
  inFlight = readSnapshot()
    .then((snapshot) => {
      const report = buildReport(snapshot);
      cache = { at: Date.now(), report };
      return report;
    })
    .finally(() => {
      inFlight = undefined;
    });
  return inFlight;
}
