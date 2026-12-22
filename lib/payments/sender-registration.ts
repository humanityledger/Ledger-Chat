/**
 * W09 (prompt "100 errores nuevos", 18 Dec 2026): which payers this wallet registers as senders.
 *
 * A payment message carries the payer's Aztec address, and the card registered it in the PXE so
 * the wallet finds the note (E-401). Any message did it, with any address: someone could send many
 * payment messages with random addresses, each registered for good, and every sync then searched
 * notes for all of them, slower each time. Now at most 3 payer addresses per chat contact (their
 * XMTP inbox) and 200 in all, remembered per wallet.
 */
export const MAX_SENDERS_PER_CONTACT = 3;
export const MAX_SENDERS_TOTAL = 200;

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const KEY = (wallet: string) => `hl.payments.senders.v1.${wallet.toLowerCase()}`;

type Record_ = Record<string, string[]>; // contact inbox -> payer Aztec addresses

function read(kv: KV, wallet: string): Record_ {
  try {
    const v: unknown = JSON.parse(kv.getItem(KEY(wallet)) ?? '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: Record_ = {};
    for (const [k, list] of Object.entries(v as Record<string, unknown>)) {
      if (Array.isArray(list)) out[k] = list.filter((x): x is string => typeof x === 'string');
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Whether `payer` may be registered for a payment message from `contact`, and records it when it
 * may. A payer already registered for this contact is allowed again (no new registration cost).
 */
export function admitSender(kv: KV | null, wallet: string, contact: string | undefined, payer: string): boolean {
  if (!kv || !wallet || !payer) return false;
  const c = (contact || 'unknown').toLowerCase();
  const p = payer.toLowerCase();
  const rec = read(kv, wallet);
  const mine = rec[c] ?? [];
  if (mine.includes(p)) return true;
  if (mine.length >= MAX_SENDERS_PER_CONTACT) return false;
  const total = Object.values(rec).reduce((n, l) => n + l.length, 0);
  if (total >= MAX_SENDERS_TOTAL) return false;
  rec[c] = [...mine, p];
  try { kv.setItem(KEY(wallet), JSON.stringify(rec)); } catch { return false; }
  return true;
}

/**
 * A payer that came in a /wallet?payer=0x… link (22 Dec 2026). Opening the link registers the address
 * for good, and nothing limited it: whoever got someone to open many links made every sync slower.
 * A payer already admitted, from a chat or a link, passes; new ones from links stop at MAX_LINK_SENDERS.
 */
export const MAX_LINK_SENDERS = 20;
const LINK = 'link:payer';
export function admitLinkSender(kv: KV | null, wallet: string, payer: string): boolean {
  if (!kv || !wallet || !payer) return false;
  const p = payer.toLowerCase();
  const rec = read(kv, wallet);
  const lists = Object.values(rec);
  if (lists.some((l) => l.includes(p))) return true;
  const mine = rec[LINK] ?? [];
  if (mine.length >= MAX_LINK_SENDERS || lists.reduce((n, l) => n + l.length, 0) >= MAX_SENDERS_TOTAL) return false;
  rec[LINK] = [...mine, p];
  try { kv.setItem(KEY(wallet), JSON.stringify(rec)); } catch { return false; }
  return true;
}
