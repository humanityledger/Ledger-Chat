/**
 * lib/payments/payment-message.ts: the structured messages a private payment posts in a chat.
 *
 *   hl.payment          posted by the payer after the wallet accepted the transaction
 *     { type, version: 1, id, network, token: { symbol, address }, txHash, sender?, requestId? }
 *   hl.payment_request  posted by the person asking to be paid
 *     { type, version: 1, id, network, token: { symbol, address }, amount, memo?, expiresAt }
 *
 * A payment message never carries the amount: the payer's card reads it from the payer's own
 * wallet history, and the receiver's card shows "Received" only once the receiver's own wallet has
 * found a transfer with that transaction hash. A message can claim anything; the card trusts only
 * the wallet. A request carries the amount asked for, which is what the payer is shown and may pay.
 *
 * Recognised as opaque messages by lib/aztec/agreement-message.ts, so the chat sends them exactly as
 * built (no reply wrapper, no text transform, no disappearing timer) and previews them as words.
 */

export const PAYMENT_TYPE = 'hl.payment';
export const REQUEST_TYPE = 'hl.payment_request';

const HEX32 = /^0x[0-9a-fA-F]{64}$/;
const DEC = /^[0-9]{1,39}$/;
const ID = /^[A-Za-z0-9_-]{8,64}$/;
const SYMBOL = /^[A-Za-z0-9.]{1,12}$/;
/** Largest structured message read (a request with a memo is well under 1 KB). */
const MAX_BYTES = 2048;
export const MAX_MEMO = 140;
/** A request is valid for at most 30 days. */
export const MAX_REQUEST_MS = 30 * 86400_000;

export type PaymentNetwork = 'mainnet' | 'testnet';

export interface PaymentToken {
  symbol: string;
  address: string;
}

export interface PaymentMessage {
  type: typeof PAYMENT_TYPE;
  version: 1;
  id: string;
  network: PaymentNetwork;
  token: PaymentToken;
  txHash: string;
  /** The payer's Aztec address, so a wallet opened before the chat pinned it can still find the payment. */
  sender?: string;
  /** The request this pays, if any. */
  requestId?: string;
}

export interface PaymentRequestMessage {
  type: typeof REQUEST_TYPE;
  version: 1;
  id: string;
  network: PaymentNetwork;
  token: PaymentToken;
  /** Base units, decimal string. */
  amount: string;
  memo?: string;
  /** ISO date-time. */
  expiresAt: string;
}

function readJson(content: unknown): Record<string, unknown> | null {
  if (typeof content !== 'string' || content.length > MAX_BYTES) return null;
  const s = content.trimStart();
  if (!s.startsWith('{"type":"hl.payment')) return null;
  try {
    const v = JSON.parse(s);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readToken(v: unknown): PaymentToken | null {
  const t = v as { symbol?: unknown; address?: unknown } | null;
  if (!t || typeof t.symbol !== 'string' || typeof t.address !== 'string') return null;
  if (!SYMBOL.test(t.symbol) || !HEX32.test(t.address)) return null;
  return { symbol: t.symbol, address: t.address.toLowerCase() };
}

const network = (v: unknown): PaymentNetwork | null => (v === 'mainnet' || v === 'testnet' ? v : null);

export function parsePaymentMessage(content: unknown): PaymentMessage | null {
  const o = readJson(content);
  if (!o || o.type !== PAYMENT_TYPE || o.version !== 1) return null;
  const net = network(o.network);
  const token = readToken(o.token);
  if (!net || !token || typeof o.id !== 'string' || !ID.test(o.id) || typeof o.txHash !== 'string' || !HEX32.test(o.txHash)) return null;
  const out: PaymentMessage = { type: PAYMENT_TYPE, version: 1, id: o.id, network: net, token, txHash: o.txHash.toLowerCase() };
  if (typeof o.sender === 'string' && HEX32.test(o.sender)) out.sender = o.sender.toLowerCase();
  if (typeof o.requestId === 'string' && ID.test(o.requestId)) out.requestId = o.requestId;
  return out;
}

export function parsePaymentRequest(content: unknown): PaymentRequestMessage | null {
  const o = readJson(content);
  if (!o || o.type !== REQUEST_TYPE || o.version !== 1) return null;
  const net = network(o.network);
  const token = readToken(o.token);
  if (!net || !token || typeof o.id !== 'string' || !ID.test(o.id)) return null;
  if (typeof o.amount !== 'string' || !DEC.test(o.amount) || BigInt(o.amount) <= 0n) return null;
  if (typeof o.expiresAt !== 'string' || !Number.isFinite(Date.parse(o.expiresAt))) return null;
  const out: PaymentRequestMessage = { type: REQUEST_TYPE, version: 1, id: o.id, network: net, token, amount: o.amount, expiresAt: new Date(Date.parse(o.expiresAt)).toISOString() };
  if (typeof o.memo === 'string' && o.memo.trim()) out.memo = o.memo.trim().slice(0, MAX_MEMO);
  return out;
}

/** A random id for a message (no meaning, no tracking). */
export function newMessageId(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  return Array.from(random(12), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The exact text the payer posts. Key order is fixed so the chat recognises it ('{"type":"hl.payment"'). */
export function buildPaymentMessage(p: { network: PaymentNetwork; token: PaymentToken; txHash: string; sender?: string; requestId?: string; id?: string }): string {
  const msg: PaymentMessage = {
    type: PAYMENT_TYPE,
    version: 1,
    id: p.id ?? newMessageId(),
    network: p.network,
    token: { symbol: p.token.symbol, address: p.token.address.toLowerCase() },
    txHash: p.txHash.toLowerCase(),
  };
  if (p.sender) msg.sender = p.sender.toLowerCase();
  if (p.requestId) msg.requestId = p.requestId;
  const text = JSON.stringify(msg);
  if (!parsePaymentMessage(text)) throw new Error('The payment message could not be built.');
  return text;
}

export function buildPaymentRequest(p: { network: PaymentNetwork; token: PaymentToken; amount: bigint; memo?: string; validForMs: number; now?: number; id?: string }): string {
  if (p.amount <= 0n) throw new Error('Ask for an amount above zero.');
  const ms = Math.min(Math.max(p.validForMs, 60_000), MAX_REQUEST_MS);
  const msg: PaymentRequestMessage = {
    type: REQUEST_TYPE,
    version: 1,
    id: p.id ?? newMessageId(),
    network: p.network,
    token: { symbol: p.token.symbol, address: p.token.address.toLowerCase() },
    amount: p.amount.toString(),
    expiresAt: new Date((p.now ?? Date.now()) + ms).toISOString(),
  };
  const memo = p.memo?.trim().slice(0, MAX_MEMO);
  if (memo) msg.memo = memo;
  const text = JSON.stringify(msg);
  if (!parsePaymentRequest(text)) throw new Error('The payment request could not be built.');
  return text;
}

export type PaymentCardState =
  | { kind: 'sending' }
  | { kind: 'sent'; amount?: string }
  | { kind: 'confirmed'; amount?: string }
  | { kind: 'failed'; error?: string }
  | { kind: 'received'; amount?: string }
  /** Receiver side: the node says the transaction is in a block, but no received note names it (cUSDC emits no event, A-06). */
  | { kind: 'included' }
  | { kind: 'awaiting'; walletOpen: boolean }
  | { kind: 'wrongNetwork' };

/** What the card says, from the message and this device's own wallet history only. */
export function paymentCardState(
  msg: PaymentMessage,
  p: { isMe: boolean; network: PaymentNetwork; walletOpen: boolean; activity: { kind: string; txHash?: string; status: string; amount?: string; error?: string }[]; included?: boolean },
): PaymentCardState {
  if (msg.network !== p.network) return { kind: 'wrongNetwork' };
  const tx = msg.txHash.toLowerCase();
  const mine = p.activity.filter((a) => (a.txHash ?? '').toLowerCase() === tx);
  if (p.isMe) {
    const sent = mine.find((a) => a.kind === 'send');
    if (!sent) return { kind: 'sent' };
    if (sent.status === 'failed') return { kind: 'failed', error: sent.error };
    if (sent.status === 'settled') return { kind: 'confirmed', amount: sent.amount };
    if (sent.status === 'proving') return { kind: 'sending' };
    return { kind: 'sent', amount: sent.amount };
  }
  const received = mine.find((a) => a.kind === 'receive' && a.status === 'settled');
  if (received) return { kind: 'received', amount: received.amount };
  if (p.included) return { kind: 'included' };
  return { kind: 'awaiting', walletOpen: p.walletOpen };
}

export type RequestCardState =
  | { kind: 'open' }
  | { kind: 'expired' }
  | { kind: 'paid' }
  | { kind: 'wrongNetwork' }
  /** W04: a request no honest client builds (amount beyond u128, or open for longer than MAX_REQUEST_MS). */
  | { kind: 'invalid'; problem: RequestProblem };

/** Aztec balances are u128: a request for more can never be paid. */
const U128 = 2n ** 128n;
/** Clock difference allowed between the requester and the network when judging a request's lifetime. */
export const REQUEST_SKEW_MS = 24 * 3600_000;

export type RequestProblem = 'amount' | 'expiry';

/**
 * W04 (18 Dec 2026): buildPaymentRequest caps a request at MAX_REQUEST_MS and a balance holds at most
 * u128, but parsePaymentRequest accepted any date and up to 39 digits, so a received request could stay
 * payable for years. The lifetime is measured from when the message was sent (network time) when the
 * caller knows it, else from now.
 */
export function requestProblem(req: Pick<PaymentRequestMessage, 'amount' | 'expiresAt'>, p: { now: number; sentAtMs?: number }): RequestProblem | null {
  let units: bigint;
  try {
    units = BigInt(req.amount);
  } catch {
    return 'amount';
  }
  if (units <= 0n || units >= U128) return 'amount';
  const from = typeof p.sentAtMs === 'number' && Number.isFinite(p.sentAtMs) && p.sentAtMs > 0 ? p.sentAtMs : p.now;
  if (Date.parse(req.expiresAt) - from > MAX_REQUEST_MS + REQUEST_SKEW_MS) return 'expiry';
  return null;
}

export interface ConfiguredToken {
  key: string;
  symbol: string;
  address: string;
  decimals: number;
}

/**
 * W01 (18 Dec 2026): the token a request names, as this wallet knows it. A request carries both a
 * symbol and a token address, and the card used to show the message's symbol while the Pay button
 * used the token found by address: "12.5 USDC" on the card could open a payment of 12.5 ETH. Only the
 * configured symbol is ever shown; a request whose symbol is not the one configured at that address
 * is incoherent and has no token to pay with.
 */
export function requestTokenView<T extends ConfiguredToken>(
  req: Pick<PaymentRequestMessage, 'token'>,
  tokens: readonly T[],
): { token: T | null; coherent: boolean; symbol: string } {
  const found = tokens.find((t) => t.address.toLowerCase() === req.token.address.toLowerCase()) ?? null;
  if (!found) return { token: null, coherent: true, symbol: req.token.symbol };
  const coherent = found.symbol.toLowerCase() === req.token.symbol.toLowerCase();
  return { token: coherent ? found : null, coherent, symbol: found.symbol };
}

/**
 * E-115: the expiry is compared with this device's clock, which can be a few minutes off from the
 * requester's. A request stays payable for this long past its stated end so a fast clock does not
 * close it early; the card still shows the stated date.
 */
export const REQUEST_EXPIRY_GRACE_MS = 5 * 60_000;

/** A request is paid once a payment message in the same chat names it. Expired requests cannot be paid. */
export function requestCardState(req: PaymentRequestMessage, p: { network: PaymentNetwork; now: number; paidRequestIds: ReadonlySet<string>; sentAtMs?: number }): RequestCardState {
  if (req.network !== p.network) return { kind: 'wrongNetwork' };
  if (p.paidRequestIds.has(req.id)) return { kind: 'paid' };
  const problem = requestProblem(req, { now: p.now, sentAtMs: p.sentAtMs });
  if (problem) return { kind: 'invalid', problem };
  if (p.now >= Date.parse(req.expiresAt) + REQUEST_EXPIRY_GRACE_MS) return { kind: 'expired' };
  return { kind: 'open' };
}
