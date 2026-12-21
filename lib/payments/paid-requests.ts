/**
 * lib/payments/paid-requests.ts: which payment requests are paid, kept in localStorage on this
 * device (no server copy).
 *
 * Two kinds of record, because a chat message proves nothing by itself:
 *  - `me`: this device paid the request. It counts as paid unless that payment failed in this
 *    wallet's own activity; then the request opens again and can be paid again.
 *  - `peer`: the other person posted a payment that names the request. It counts as paid only when
 *    this wallet has found a settled receive with that transaction hash, in the requested token and
 *    for at least the requested amount. A message alone, a smaller payment or another token never
 *    marks a request paid.
 * Records written before the transaction was kept (v1, ids only) stay paid, so nobody pays twice.
 */
const KEY = 'hl.payments.paidRequests.v3';
const KEY_V2 = 'hl.payments.paidRequests.v2';
const LEGACY_KEY = 'hl.payments.paidRequests.v1';
const CONFIRMED_KEY = 'hl.payments.paidRequests.confirmed.v1';
/** Announced payments kept (the other person's claims). */
const MAX = 500;
/**
 * W03 (18 Dec 2026): this device's own payments are kept apart and longer. One list of 500 for both
 * kinds let 500 announcements push out a request this device had paid, and its "Pay" button came back.
 */
const MAX_MINE = 2000;

function trimPaid(list: Entry[]): Entry[] {
  const mine = list.filter((e) => e.by === 'me');
  const others = list.filter((e) => e.by !== 'me');
  const keep = new Set<Entry>([...mine.slice(-MAX_MINE), ...others.slice(-MAX)]);
  return list.filter((e) => keep.has(e));
}
const EVENT = 'hl:paid-requests';

export type PaidBy = 'me' | 'peer';
type Entry = { id: string; txHash: string | null; by: PaidBy | 'legacy' };
type ConfirmedEntry = { requestId: string; receiveId: string };
type Activity = { id?: string; kind: string; txHash?: string; status: string; token?: string; amount?: string; createdAt?: number };
type Read = Pick<Storage, 'getItem'> | null;

function parse(storage: Read, key: string): unknown[] {
  try {
    const v = JSON.parse(storage?.getItem(key) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function load(storage: Read): Entry[] {
  const out: Entry[] = [];
  for (const id of parse(storage, LEGACY_KEY)) if (typeof id === 'string') out.push({ id, txHash: null, by: 'legacy' });
  // v2 kept only this device's own payments.
  for (const e of parse(storage, KEY_V2) as { id?: unknown; txHash?: unknown }[]) {
    if (e && typeof e.id === 'string') out.push({ id: e.id, txHash: typeof e.txHash === 'string' ? e.txHash.toLowerCase() : null, by: 'me' });
  }
  for (const e of parse(storage, KEY) as { id?: unknown; txHash?: unknown; by?: unknown }[]) {
    if (e && typeof e.id === 'string' && (e.by === 'me' || e.by === 'peer')) {
      out.push({ id: e.id, txHash: typeof e.txHash === 'string' ? e.txHash.toLowerCase() : null, by: e.by });
    }
  }
  return out;
}

const browserStorage = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);

export type Settlement = 'paid' | 'failed' | 'announced' | 'probable' | null;

function loadConfirmed(storage: Read): ConfirmedEntry[] {
  return (parse(storage, CONFIRMED_KEY) as Partial<ConfirmedEntry>[]).filter(
    (c): c is ConfirmedEntry => !!c && typeof c.requestId === 'string' && typeof c.receiveId === 'string',
  );
}

/**
 * E-404 (A-06): finds a single balance-delta receive (`note-sync:`) that matches an open request by
 * token, minimum amount and time window, and has not already been claimed by another request.
 */
export function probableReceive(
  req: { id: string; amount: string; tokenKey: string | null; createdAt?: number; expiresAt?: number },
  activity: readonly Activity[],
  storage: Read = browserStorage(),
): Activity | null {
  if (!req.tokenKey || typeof req.expiresAt !== 'number') return null;
  let want: bigint;
  try {
    want = BigInt(req.amount);
  } catch {
    return null;
  }
  if (want <= 0n) return null;
  const used = new Set(loadConfirmed(storage).map((c) => c.receiveId));
  const minTime = typeof req.createdAt === 'number' ? req.createdAt : 0;
  for (const a of activity) {
    if (!a.id || !a.id.startsWith('note-sync:') || used.has(a.id)) continue;
    if (a.kind !== 'receive' || a.status !== 'settled' || a.token !== req.tokenKey) continue;
    if (typeof a.createdAt === 'number' && (a.createdAt < minTime || a.createdAt > req.expiresAt)) continue;
    try {
      if (BigInt(a.amount ?? '0') >= want) return a;
    } catch {
      continue;
    }
  }
  return null;
}

/** Records that the requester confirmed a detected balance-delta receive pays this request. One receive never confirms two requests. */
export function confirmProbableRequest(
  requestId: string,
  receiveId: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = browserStorage(),
): boolean {
  if (!requestId || !receiveId || !receiveId.startsWith('note-sync:')) return false;
  const list = loadConfirmed(storage);
  if (list.some((c) => c.receiveId === receiveId && c.requestId !== requestId)) return false;
  if (list.some((c) => c.requestId === requestId && c.receiveId === receiveId)) return true;
  const next = list.filter((c) => c.requestId !== requestId);
  next.push({ requestId, receiveId });
  try {
    storage?.setItem(CONFIRMED_KEY, JSON.stringify(next.slice(-MAX)));
  } catch {
    return false;
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') window.dispatchEvent(new CustomEvent(EVENT));
  return true;
}

/**
 * The state of one request on this device. `req.tokenKey` is this wallet's key for the requested
 * token (null when the wallet does not list it); `req.amount` is in base units.
 */
export function requestSettlement(
  req: { id: string; amount: string; tokenKey: string | null; createdAt?: number; expiresAt?: number },
  activity: readonly Activity[],
  storage: Read = browserStorage(),
): Settlement {
  if (loadConfirmed(storage).some((c) => c.requestId === req.id)) return 'paid';
  const entries = load(storage).filter((e) => e.id === req.id);
  if (entries.some((e) => e.by === 'legacy')) return 'paid';
  const tx = (a: Activity) => (a.txHash ?? '').toLowerCase();
  const mine = entries.filter((e) => e.by === 'me');
  const lastMine = mine[mine.length - 1];
  if (lastMine) {
    const failed = !!lastMine.txHash && activity.some((a) => a.kind === 'send' && a.status === 'failed' && tx(a) === lastMine.txHash);
    if (!failed) return 'paid';
  }
  let want: bigint | null = null;
  try {
    want = BigInt(req.amount);
  } catch {
    want = null;
  }
  // W02 (18 Dec 2026): one payment settles one request. The payer could name the same transaction in
  // several payment messages, and every request it named showed as paid. A transaction counts for the
  // first request it was announced for on this device, and for no other.
  const firstRequestOf = new Map<string, string>();
  for (const e of load(storage)) if (e.by === 'peer' && e.txHash && !firstRequestOf.has(e.txHash)) firstRequestOf.set(e.txHash, e.id);
  const announced = new Set(entries.filter((e) => e.by === 'peer' && e.txHash && firstRequestOf.get(e.txHash) === req.id).map((e) => e.txHash!));
  const received = activity.some((a) => {
    if (a.kind !== 'receive' || a.status !== 'settled' || !announced.has(tx(a))) return false;
    if (!req.tokenKey || a.token !== req.tokenKey || want === null) return false;
    try {
      return BigInt(a.amount ?? '0') >= want;
    } catch {
      return false;
    }
  });
  if (received) return 'paid';
  if (lastMine) return 'failed';
  if (probableReceive(req, activity, storage)) return 'probable';
  return announced.size ? 'announced' : null;
}

/** Ids of requests this device paid (legacy and own records), minus those whose latest own payment failed. */
export function paidRequestIds(storage: Read = browserStorage(), activity: readonly Activity[] = []): ReadonlySet<string> {
  const ids = new Set(load(storage).filter((e) => e.by !== 'peer').map((e) => e.id));
  return new Set([...ids].filter((id) => requestSettlement({ id, amount: '0', tokenKey: null }, activity, storage) === 'paid'));
}

export function rememberPaidRequest(
  id: string,
  txHash: string | null = null,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = browserStorage(),
  by: PaidBy = 'me',
): void {
  if (!id) return;
  const tx = txHash ? txHash.toLowerCase() : null;
  let list = (parse(storage, KEY) as Entry[]).filter((e) => e && typeof e.id === 'string');
  if (list.some((e) => e.id === id && e.by === by && e.txHash === tx)) return;
  // One own record per request (the latest payment); every announced payment is kept.
  if (by === 'me') list = list.filter((e) => !(e.id === id && e.by === 'me'));
  list.push({ id, txHash: tx, by });
  try {
    storage?.setItem(KEY, JSON.stringify(trimPaid(list)));
  } catch {
    /* storage full or blocked: the card simply stays "open" */
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') window.dispatchEvent(new CustomEvent(EVENT));
}

/** E-314: the request this device paid with `txHash`, so a notice rebuilt later still names it. */
export function ownRequestIdForTx(txHash: string, storage: Read = browserStorage()): string | null {
  const tx = String(txHash || '').toLowerCase();
  if (!tx) return null;
  const hit = load(storage).filter((e) => e.by === 'me' && e.txHash === tx).pop();
  return hit ? hit.id : null;
}

export function onPaidRequestsChange(fn: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => {};
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
