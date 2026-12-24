/**
 * lib/sync/history-consent.ts — what the person said about sending the earlier messages to a device
 * they were letting in, on the same screen and with the same Face ID (24 Dec 2026).
 *
 * The history relay (lib/sync/history-relay-runtime.ts) never sends anything without a yes on this
 * device. Before, that yes was a second question, seconds after "Approve", in a notice that was easy
 * to miss: closing it was a no, and the computer showed every chat empty. Now the approval of a computer
 * carries the choice, in view, and it is kept here for exactly the installation the person signed for
 * (the id XMTP names in the signed text), for this account, for one day. Any other device still asks.
 * On this device only; ids and a yes or no, never a message.
 */
export const HISTORY_CONSENT_KEY = 'hl.devhist.consent.v1';
export const HISTORY_CONSENT_MS = 24 * 60 * 60 * 1000;
const KEEP = 20;

interface Consent { account: string; inst: string; ok: boolean; at: number }
type KV = Pick<Storage, 'getItem' | 'setItem'>;

const local = (): KV | null => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };
const id = (v: string) => v.trim().toLowerCase().replace(/^0x/, '');

function read(kv: KV | null): Consent[] {
  try {
    const v = JSON.parse(kv?.getItem(HISTORY_CONSENT_KEY) || '[]');
    return Array.isArray(v) ? v.filter((c) => c && typeof c.account === 'string' && typeof c.inst === 'string' && typeof c.ok === 'boolean' && typeof c.at === 'number') : [];
  } catch { return []; }
}

export function noteHistoryConsent(account: string, installations: readonly string[], ok: boolean, now = Date.now(), kv: KV | null = local()): void {
  const me = account.toLowerCase();
  const ids = new Set(installations.map(id).filter(Boolean));
  if (!me || !ids.size) return;
  const rest = read(kv).filter((c) => !(c.account === me && ids.has(c.inst)));
  try { kv?.setItem(HISTORY_CONSENT_KEY, JSON.stringify([...[...ids].map((inst) => ({ account: me, inst, ok, at: now })), ...rest].slice(0, KEEP))); } catch { /* storage blocked: the question is asked */ }
}

/** true or false: the person already said. null: ask. */
export function historyConsent(account: string, installation: string, now = Date.now(), kv: KV | null = local()): boolean | null {
  const c = read(kv).find((x) => x.account === account.toLowerCase() && x.inst === id(installation));
  return c && now >= c.at && now - c.at < HISTORY_CONSENT_MS ? c.ok : null;
}
