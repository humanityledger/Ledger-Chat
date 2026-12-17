/**
 * lib/aztec/oxide/activity.ts — Oxide (DAI) in the wallet's Activity list, sent and received.
 *
 * Until 17 Dec 2026 Oxide payments lived only in the Oxide card: Activity showed none of them, and a DAI
 * payment someone sent to you appeared nowhere but in the balance. This module turns what the wallet
 * knows about Oxide into the same `Activity` entries the rest of the wallet uses:
 *
 *   - payments and withdrawals made on this device: the Oxide journal (journal.ts), with their state;
 *   - deposits from Ethereum: the deposit store (deposit.ts);
 *   - transfers in and out, from any device: the token's private `Transfer` events, which Aztec gives
 *     only to the two parties (from, to, amount). A sender must be registered for its notes, and its
 *     events, to be found (receive.ts); the wallet registers its chat peers and every payer it sees.
 *
 * The event's selector is computed from the token's own artifact (the struct of `OxideToken::Transfer`),
 * the same way Aztec's generated bindings compute `Token::Transfer` (0x70a1894e, checked in a test).
 * Entries carry the asset's symbol and decimals, since DAI is not one of the wallet's configured tokens.
 */
import type { Activity, ActivityStatus } from '../wallet/history';
import type { DepositEntry } from './deposit';
import type { JournalEntry } from './journal';
import type { OxideAsset } from './pins';

/** Ids of Oxide entries start with this, so they never collide with the wallet's own. */
export const OXIDE_ACTIVITY_PREFIX = 'ox:';

const ZERO = /^0x0*$/i;
const lower = (v: unknown) => String(v ?? '').toLowerCase();
const sum = (parts: readonly string[]) => parts.reduce((t, p) => t + BigInt(p || '0'), 0n);

/* ── Event metadata ──────────────────────────────────────────────────── */

/** The Noir type of an ABI field as Aztec writes it in an event signature. */
export function abiTypeSignature(t: any): string {
  switch (t?.kind) {
    case 'field':
      return 'Field';
    case 'boolean':
      return 'bool';
    case 'integer':
      return `${t.sign === 'signed' ? 'i' : 'u'}${t.width}`;
    case 'array':
      return `[${abiTypeSignature(t.type)};${t.length}]`;
    case 'struct':
      return `(${(t.fields ?? []).map((f: any) => abiTypeSignature(f.type)).join(',')})`;
    case 'string':
      return `str<${t.length}>`;
    default:
      throw new Error(`Unknown ABI type in an event: ${t?.kind}`);
  }
}

/** "Transfer((Field),(Field),u128,[Field;7])" for the struct of an event. */
export function eventSignature(abiType: any): string {
  const name = String(abiType?.path ?? '').split('::').pop();
  if (!name) throw new Error('An event without a name.');
  return `${name}(${(abiType.fields ?? []).map((f: any) => abiTypeSignature(f.type)).join(',')})`;
}

/** The metadata `getPrivateEvents` needs for the token's `Transfer`, described from its own artifact. */
export async function transferEvent(artifact: any): Promise<any> {
  const { EventSelector } = await import('@aztec-labs/stdlib/abi');
  const abiType = (artifact?.outputs?.structs?.events ?? []).find((e: any) => e.path === 'OxideToken::Transfer');
  if (!abiType) throw new Error('The token artifact has no Transfer event we know.');
  return { abiType, eventSelector: await EventSelector.fromSignature(eventSignature(abiType)), fieldNames: abiType.fields.map((f: any) => f.name) };
}

/* ── Conversions ─────────────────────────────────────────────────────── */

const base = (asset: Pick<OxideAsset, 'symbol' | 'decimals'>) => ({ symbol: asset.symbol, decimals: asset.decimals, via: 'oxide' as const });

/** A journal state as the Activity list says it. */
export function journalStatus(e: Pick<JournalEntry, 'state'>): ActivityStatus {
  if (e.state === 'mined') return 'settled';
  if (e.state === 'sending' || e.state === 'sent') return 'pending';
  if (e.state === 'failed') return 'failed';
  return 'proving';
}

/**
 * Payments and withdrawals made on this device. A zero test transfer (pilot) is left out: it moved
 * nothing. An entry that never reached the network and failed is kept, with its reason, like the
 * wallet's other failed attempts.
 */
export function journalActivity(entries: readonly JournalEntry[], asset: Pick<OxideAsset, 'symbol' | 'decimals'>): Activity[] {
  const out: Activity[] = [];
  for (const e of entries) {
    const units = sum(e.parts ?? []);
    if (units === 0n) continue;
    out.push({
      id: `${OXIDE_ACTIVITY_PREFIX}j:${e.id}`,
      kind: e.exit ? 'unshield' : 'send',
      amount: units.toString(),
      counterparty: e.to,
      txHash: e.txHash,
      status: journalStatus(e),
      error: e.state === 'failed' ? e.error : undefined,
      createdAt: e.committedAt ?? e.updatedAt,
      ...base(asset),
    });
  }
  return out;
}

/** Deposits from Ethereum. "stored" means the notes are in this wallet: settled. */
export function depositActivity(entries: readonly DepositEntry[], asset: Pick<OxideAsset, 'symbol' | 'decimals'>): Activity[] {
  return entries.map((e) => ({
    id: `${OXIDE_ACTIVITY_PREFIX}d:${e.id}`,
    kind: 'shield' as const,
    amount: e.amount,
    status: e.state === 'stored' ? 'settled' : e.state === 'failed' ? 'failed' : e.state === 'started' ? 'proving' : 'pending',
    // The Ethereum transaction: the explorer link is an Aztec one, so it is kept apart from txHash.
    l1TxHash: e.l1TxHash,
    createdAt: e.updatedAt,
    ...base(asset),
  }));
}

export interface TransferEventLike {
  event: { from: unknown; to: unknown; amount: unknown };
  metadata?: { txHash?: { toString(): string } | string; l2BlockNumber?: unknown; blockNumber?: unknown };
}

/**
 * Transfers from the token's private events. Change to yourself is not activity; a deposit (from zero)
 * and a withdrawal (to zero), if the token reports them as transfers, are already listed from their own
 * records and are left out here.
 */
export function transferActivity(events: readonly TransferEventLike[], me: string, asset: Pick<OxideAsset, 'symbol' | 'decimals'>, now = Date.now()): Activity[] {
  const self = lower(me);
  const out: Activity[] = [];
  for (const e of events) {
    const from = lower(e.event.from);
    const to = lower(e.event.to);
    if (ZERO.test(from) || ZERO.test(to)) continue;
    const outgoing = from === self;
    if (outgoing && to === self) continue;
    if (!outgoing && to !== self) continue;
    let units: bigint;
    try {
      units = BigInt(e.event.amount as any);
    } catch {
      continue;
    }
    if (units <= 0n) continue;
    const txHash = e.metadata?.txHash ? String(e.metadata.txHash) : undefined;
    const blockNumber = Number(e.metadata?.l2BlockNumber ?? e.metadata?.blockNumber ?? 0) || undefined;
    out.push({
      id: `${OXIDE_ACTIVITY_PREFIX}e:${txHash ?? `${from}:${to}:${units}`}:${outgoing ? 'send' : 'receive'}`,
      kind: outgoing ? 'send' : 'receive',
      amount: units.toString(),
      counterparty: outgoing ? to : from,
      txHash,
      blockNumber,
      status: 'settled',
      createdAt: now,
      ...base(asset),
    });
  }
  return out;
}

/**
 * Everything together, newest first. A payment both in the journal and in the events is listed once:
 * the journal's entry (it knows the state and when it was made), marked settled when its event exists.
 * One transaction that pays several notes to the same person gives one line with their sum.
 */
export function oxideActivity(input: {
  journal: readonly JournalEntry[];
  deposits: readonly DepositEntry[];
  events: readonly TransferEventLike[];
  me: string;
  asset: Pick<OxideAsset, 'symbol' | 'decimals'>;
  now?: number;
}): Activity[] {
  const fromJournal = journalActivity(input.journal, input.asset);
  const known = new Map(fromJournal.filter((a) => a.txHash).map((a) => [`${lower(a.txHash)}:${a.kind}`, a]));

  const fromEvents = new Map<string, Activity>();
  for (const a of transferActivity(input.events, input.me, input.asset, input.now)) {
    const key = `${lower(a.txHash)}:${a.kind}:${lower(a.counterparty)}`;
    const prev = fromEvents.get(key);
    fromEvents.set(key, prev ? { ...prev, amount: (BigInt(prev.amount!) + BigInt(a.amount!)).toString() } : a);
  }

  const out: Activity[] = [];
  for (const a of fromJournal) out.push(a);
  for (const a of fromEvents.values()) {
    const mine = a.txHash ? known.get(`${lower(a.txHash)}:${a.kind}`) : undefined;
    if (mine) {
      // Seen on the network: the journal's own entry becomes settled, nothing new is added.
      if (mine.status !== 'settled') Object.assign(mine, { status: 'settled', blockNumber: a.blockNumber, error: undefined });
      continue;
    }
    out.push(a);
  }
  out.push(...depositActivity(input.deposits, input.asset));
  return out.sort((x, y) => y.createdAt - x.createdAt);
}

/** True for an entry that came from Oxide. */
export function isOxideActivity(a: Pick<Activity, 'id'>): boolean {
  return a.id.startsWith(OXIDE_ACTIVITY_PREFIX);
}
