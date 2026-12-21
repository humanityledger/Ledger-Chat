/**
 * E-314: the payment went out, the chat notice did not.
 *
 * ZkMoneyModal hands the chat a payment notice once the wallet has a transaction hash
 * (components/terminal/LedgerChatV2.tsx, onSuccess -> executeSend). Before 21 Dec 2026 the result of that send was
 * discarded: a rate limit, a closed XMTP client or a network error left the payment without its notice, and the red
 * bubble was gone after a reload. This outbox keeps, per account, the minimum needed to send the notice again.
 *
 * What a record holds: { v, txHash, conversationRef, createdAt, attempts, state, leaseUntil?, lastErrorId? }.
 * Never the amount, the asset, a memo, address book data or key material: the notice is rebuilt at retry time from
 * the wallet's own Activity record with the same hash (rebuildPaymentNotice), and the message carries no amount.
 *
 * - One record per transaction hash (enqueue is an upsert).
 * - A sender claims a record by setting state 'sending' with a 60 s lease, so two tabs never both send it.
 * - `leaseUntil` on a pending record is the backoff: not before that time (1 s doubling to 60 s).
 * - At most 5 automatic attempts, then a manual Retry only. At most 200 records; the oldest sent ones go first.
 * - Stored under hl.payments.noticeOutbox.v1:<account>, a wallet record prefix (lib/aztec/wallet/history.ts), so
 *   it survives sign-out.
 * Receivers hide repeats of the same payment (paymentNoticeDeduper): a retry after a send that did go out is harmless.
 */
import { buildPaymentMessage, parsePaymentMessage, type PaymentNetwork, type PaymentToken } from './payment-message';

export const NOTICE_OUTBOX_PREFIX = 'hl.payments.noticeOutbox.v1:';
export const NOTICE_LEASE_MS = 60_000;
export const NOTICE_MAX_AUTO_ATTEMPTS = 5;
export const NOTICE_OUTBOX_MAX = 200;

export type NoticeState = 'pending' | 'sending' | 'sent' | 'abandoned';
export interface NoticeRecord {
  v: 1;
  txHash: string;
  /** The chat to post into: the peer's address, as executeSend takes it. */
  conversationRef: string;
  createdAt: number;
  attempts: number;
  state: NoticeState;
  leaseUntil?: number;
  lastErrorId?: string;
}

type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void };

const HEX32 = /^0x[0-9a-f]{64}$/;
const lower = (s: string) => String(s || '').trim().toLowerCase();

export function noticeOutboxKey(account: string): string {
  return NOTICE_OUTBOX_PREFIX + lower(account);
}

/** 1 s, 2 s, 4 s ... capped at 60 s, after the n-th failed attempt. */
export function noticeBackoffMs(attempts: number): number {
  return Math.min(60_000, 1000 * 2 ** Math.max(0, attempts - 1));
}

function clean(r: unknown): NoticeRecord | null {
  const o = r as Partial<NoticeRecord> | null;
  if (!o || o.v !== 1 || typeof o.txHash !== 'string' || !HEX32.test(o.txHash) || typeof o.conversationRef !== 'string') return null;
  if (!['pending', 'sending', 'sent', 'abandoned'].includes(String(o.state))) return null;
  const out: NoticeRecord = {
    v: 1,
    txHash: o.txHash,
    conversationRef: o.conversationRef,
    createdAt: Number(o.createdAt) || 0,
    attempts: Math.max(0, Number(o.attempts) || 0),
    state: o.state as NoticeState,
  };
  if (typeof o.leaseUntil === 'number') out.leaseUntil = o.leaseUntil;
  if (typeof o.lastErrorId === 'string' && /^[A-Za-z0-9-]{1,40}$/.test(o.lastErrorId)) out.lastErrorId = o.lastErrorId;
  return out;
}

export class NoticeOutbox {
  private readonly key: string;
  constructor(private readonly storage: Storage | null, account: string, private readonly now: () => number = Date.now) {
    this.key = noticeOutboxKey(account);
  }

  list(): NoticeRecord[] {
    try {
      const v = JSON.parse(this.storage?.getItem(this.key) || '[]');
      return Array.isArray(v) ? v.map(clean).filter((r): r is NoticeRecord => !!r) : [];
    } catch {
      return [];
    }
  }

  get(txHash: string): NoticeRecord | undefined {
    const tx = lower(txHash);
    return this.list().find((r) => r.txHash === tx);
  }

  private save(list: NoticeRecord[]): void {
    let out = list;
    if (out.length > NOTICE_OUTBOX_MAX) {
      // Oldest sent first, then oldest abandoned, then the oldest of the rest.
      const rank = (r: NoticeRecord) => (r.state === 'sent' ? 0 : r.state === 'abandoned' ? 1 : 2);
      const drop = [...out].sort((a, b) => rank(a) - rank(b) || a.createdAt - b.createdAt).slice(0, out.length - NOTICE_OUTBOX_MAX);
      const gone = new Set(drop);
      out = out.filter((r) => !gone.has(r));
    }
    try {
      this.storage?.setItem(this.key, JSON.stringify(out));
    } catch {
      /* storage full or blocked: the notice is simply not retried */
    }
  }

  private update(txHash: string, fn: (r: NoticeRecord) => NoticeRecord | null): NoticeRecord | null {
    const tx = lower(txHash);
    const list = this.list();
    const i = list.findIndex((r) => r.txHash === tx);
    if (i < 0) return null;
    const next = fn(list[i]);
    if (!next) return null;
    list[i] = next;
    this.save(list);
    return next;
  }

  /** Upsert by hash: a second enqueue of the same payment changes nothing. */
  enqueue(txHash: string, conversationRef: string): NoticeRecord | null {
    const tx = lower(txHash);
    if (!HEX32.test(tx) || !conversationRef) return null;
    const list = this.list();
    const have = list.find((r) => r.txHash === tx);
    if (have) return have;
    const rec: NoticeRecord = { v: 1, txHash: tx, conversationRef: lower(conversationRef), createdAt: this.now(), attempts: 0, state: 'pending' };
    list.push(rec);
    this.save(list);
    return rec;
  }

  private claimable(r: NoticeRecord, manual: boolean): boolean {
    const t = this.now();
    if (r.state === 'sending') return (r.leaseUntil ?? 0) <= t;
    if (r.state !== 'pending') return false;
    if (manual) return true;
    return r.attempts < NOTICE_MAX_AUTO_ATTEMPTS && (r.leaseUntil ?? 0) <= t;
  }

  /** Records an automatic sender may claim now. */
  due(): NoticeRecord[] {
    return this.list().filter((r) => this.claimable(r, false) && (r.state !== 'sending' || r.attempts < NOTICE_MAX_AUTO_ATTEMPTS));
  }

  /** Takes the record for sending (60 s lease), or null when another tab holds it, it is backing off, or it is done. */
  claim(txHash: string, opts: { manual?: boolean } = {}): NoticeRecord | null {
    return this.update(txHash, (r) => (this.claimable(r, !!opts.manual) ? { ...r, state: 'sending', attempts: r.attempts + 1, leaseUntil: this.now() + NOTICE_LEASE_MS } : null));
  }

  succeed(txHash: string): void {
    this.update(txHash, (r) => ({ v: 1, txHash: r.txHash, conversationRef: r.conversationRef, createdAt: r.createdAt, attempts: r.attempts, state: 'sent' }));
  }

  fail(txHash: string, errorId: string): void {
    this.update(txHash, (r) => ({ ...r, state: 'pending', leaseUntil: this.now() + noticeBackoffMs(r.attempts), lastErrorId: errorId }));
  }

  abandon(txHash: string, errorId: string): void {
    this.update(txHash, (r) => ({ v: 1, txHash: r.txHash, conversationRef: r.conversationRef, createdAt: r.createdAt, attempts: r.attempts, state: 'abandoned', lastErrorId: errorId }));
  }
}

/** A message id that is the same for every rebuild of one payment's notice. */
export function noticeMessageId(txHash: string): string {
  return 'tx' + lower(txHash).replace(/^0x/, '').slice(0, 40);
}

/**
 * Rebuilds the notice text from the wallet's own Activity record for the hash. Without one (another device, cleared
 * storage) the notice cannot be rebuilt safely: abandoned, never guessed.
 */
export function rebuildPaymentNotice(
  rec: Pick<NoticeRecord, 'txHash'>,
  deps: {
    activity: ReadonlyArray<{ kind: string; txHash?: string; token?: string; status: string }>;
    network: PaymentNetwork;
    tokenOf: (key: string) => PaymentToken | null;
    sender?: string;
    requestIdFor?: (txHash: string) => string | null | undefined;
  },
): { message: string } | { abandon: 'E-314-no-activity' } {
  const tx = lower(rec.txHash);
  const a = deps.activity.find((x) => x.kind === 'send' && lower(x.txHash ?? '') === tx);
  const token = a?.token ? deps.tokenOf(a.token) : null;
  if (!a || !token || a.status === 'failed') return { abandon: 'E-314-no-activity' };
  try {
    const requestId = deps.requestIdFor?.(tx) ?? undefined;
    return { message: buildPaymentMessage({ network: deps.network, token, txHash: tx, sender: deps.sender, requestId: requestId || undefined, id: noticeMessageId(tx) }) };
  } catch {
    return { abandon: 'E-314-no-activity' };
  }
}

/**
 * Receiver side: a filter that keeps the first notice of each payment (sender + hash) and hides repeats, so a notice
 * sent again by the outbox after a send that did go out shows once. Make a new one per render of a thread.
 */
export function paymentNoticeDeduper(): (m: { senderInboxId?: string; content?: unknown }) => boolean {
  const seen = new Set<string>();
  return (m) => {
    const c = typeof m.content === 'string' ? m.content : '';
    if (!c.startsWith('{"type":"hl.payment"')) return true;
    const p = parsePaymentMessage(c);
    if (!p || p.type !== 'hl.payment') return true;
    const k = `${m.senderInboxId ?? ''}|${lower(p.txHash)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  };
}
