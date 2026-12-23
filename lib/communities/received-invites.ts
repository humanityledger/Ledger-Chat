/**
 * lib/communities/received-invites.ts: invitations to communities you received (design 142, 23 Dec 2026).
 *
 * Ficha docs/plan/fichas/142-invitaciones-recibidas.md. There are no named invitations: a community is
 * invited with its link, <origin>/join/<code> (communityInviteUrl in lib/ui/format.ts), sent wherever the
 * admin likes, usually in a chat. This list is made on this device from those links: a link to one of our
 * domains in a message that someone else sent you in a private chat. Nothing is sent anywhere to build it,
 * and nothing about it is synced; the community learns nothing until you join.
 *
 * Pure helpers plus a small localStorage store (try/catch: a broken or blocked store is an empty list).
 */
import { PRIMARY_DOMAIN } from '@/lib/auth/site-domains';

export interface ReceivedInvite {
  /** The join code, upper case, as the join route reads it. */
  code: string;
  /** Who sent it: the other person of the private chat, lower case. */
  from: string;
  /** When the newest message with this link was sent (ms). */
  at: number;
}

export interface ReceivedInvitesState {
  invites: ReceivedInvite[];
  /** Codes removed from the list by the person, or joined: they do not come back. */
  dismissed: string[];
}

export const RECEIVED_INVITES_MAX = 50;
export const DISMISSED_INVITES_MAX = 100;
/** Fired on window when the list changes, so an open Communities tab reads it again. */
export const RECEIVED_INVITES_EVENT = 'hl:received-invites';

const ADDR = /^0x[0-9a-f]{40}$/;
const CODE = /^[A-Z0-9_-]{3,64}$/;
// A link to /join/<code>, ending at a space, a query, a fragment, a slash or punctuation. No lookbehind.
const LINK = /https?:\/\/([^\s/?#]+)\/join\/([A-Za-z0-9_-]{3,64})(?=$|[\s?#/.,;:!)\]>'"])/g;

const empty = (): ReceivedInvitesState => ({ invites: [], dismissed: [] });

const hostOf = (v: string | null | undefined): string | null => {
  const s = String(v ?? '').trim();
  if (!s) return null;
  try { return new URL(s.includes('://') ? s : `https://${s}`).host.toLowerCase() || null; } catch { return null; }
};

/**
 * The hosts whose /join/ links count as ours: ledgerchat.org, its www. name, the configured app URL and
 * the page that is open (a staging or local build). Ports are kept: localhost:3000 is not localhost:4000.
 */
export function ownInviteHosts(extra: ReadonlyArray<string | null | undefined> = []): Set<string> {
  const out = new Set<string>([PRIMARY_DOMAIN, `www.${PRIMARY_DOMAIN}`]);
  for (const v of extra) { const h = hostOf(v); if (h) out.add(h); }
  return out;
}

/** The join codes in a text, upper case, once each, from links to one of the given hosts only. */
export function inviteCodesIn(text: unknown, hosts: ReadonlySet<string>): string[] {
  if (typeof text !== 'string' || !text.includes('/join/')) return [];
  const out: string[] = [];
  LINK.lastIndex = 0;
  for (let m = LINK.exec(text); m; m = LINK.exec(text)) {
    const host = m[1].toLowerCase();
    const code = m[2].toUpperCase();
    if (hosts.has(host) && CODE.test(code) && !out.includes(code)) out.push(code);
  }
  return out;
}

/** A message time in ms: the app keeps some in ms and some in ns. Anything else is "now". */
export function messageMs(v: unknown, now = Date.now()): number {
  const n = typeof v === 'bigint' ? Number(v) : typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
  if (!Number.isFinite(n) || n <= 0) return now;
  if (n > 1e17) return Math.floor(n / 1e6); // ns
  if (n > 1e14) return Math.floor(n / 1e3); // µs
  return Math.floor(n);
}

export interface ScannableMessage {
  conversationId?: unknown;
  senderAddress?: unknown;
  content?: unknown;
  sentAtNs?: unknown;
}

/**
 * The invitations in messages that someone else sent you in a private chat (conversation "dm-<address>",
 * sender = that address, never you). Group and community messages, your own and special payloads
 * ("__…", such as calls, articles or meetings) are skipped.
 */
export function invitesInMessages(messages: ReadonlyArray<ScannableMessage>, me: string, hosts: ReadonlySet<string>, now = Date.now()): ReceivedInvite[] {
  const self = String(me || '').toLowerCase();
  const out: ReceivedInvite[] = [];
  for (const m of messages) {
    if (!m || typeof m.content !== 'string' || m.content.startsWith('__') || !m.content.includes('/join/')) continue;
    const conv = String(m.conversationId ?? '').toLowerCase();
    if (!conv.startsWith('dm-')) continue;
    const peer = conv.slice(3);
    const sender = String(m.senderAddress ?? '').toLowerCase();
    if (!ADDR.test(peer) || sender !== peer || peer === self) continue;
    const at = messageMs(m.sentAtNs, now);
    for (const code of inviteCodesIn(m.content, hosts)) out.push({ code, from: peer, at });
  }
  return out;
}

/** Adds what was found: one row per code, with the newest sender and time; removed codes stay out. */
export function mergeInvites(state: ReceivedInvitesState, found: ReadonlyArray<ReceivedInvite>): { state: ReceivedInvitesState; changed: boolean } {
  if (found.length === 0) return { state, changed: false };
  const dismissed = new Set(state.dismissed);
  const byCode = new Map(state.invites.map((i) => [i.code, i] as const));
  let changed = false;
  for (const f of found) {
    if (dismissed.has(f.code)) continue;
    const had = byCode.get(f.code);
    if (!had) { byCode.set(f.code, f); changed = true; }
    else if (f.at > had.at) { byCode.set(f.code, { ...f }); changed = true; }
  }
  if (!changed) return { state, changed: false };
  const invites = [...byCode.values()].sort((a, b) => b.at - a.at).slice(0, RECEIVED_INVITES_MAX);
  return { state: { invites, dismissed: state.dismissed }, changed: true };
}

/** Takes a code off the list for good (removed by the person, or joined). */
export function dismissInvite(state: ReceivedInvitesState, code: string): ReceivedInvitesState {
  const c = String(code || '').trim().toUpperCase();
  if (!CODE.test(c)) return state;
  const dismissed = [c, ...state.dismissed.filter((d) => d !== c)].slice(0, DISMISSED_INVITES_MAX);
  return { invites: state.invites.filter((i) => i.code !== c), dismissed };
}

/** The invitations still to show: not to a community you are in (when its code is known to you). */
export function pendingInvites(state: ReceivedInvitesState, knownCodes: Iterable<string | null | undefined> = []): ReceivedInvite[] {
  const known = new Set<string>();
  for (const k of knownCodes) if (k) known.add(String(k).toUpperCase());
  return state.invites.filter((i) => !known.has(i.code));
}

/** The store's key, one per account on this device. */
export const receivedInvitesKey = (owner: string) => `hl.communities.received-invites.v1:${String(owner || '').toLowerCase()}`;

function store(s?: Storage | null): Storage | null {
  if (s !== undefined) return s;
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** Reads the list; anything malformed is dropped, a broken store is an empty list. */
export function loadReceivedInvites(owner: string, storage?: Storage | null): ReceivedInvitesState {
  const s = store(storage);
  if (!s || !owner) return empty();
  try {
    const raw = JSON.parse(s.getItem(receivedInvitesKey(owner)) || 'null');
    if (!raw || typeof raw !== 'object') return empty();
    const invites: ReceivedInvite[] = [];
    for (const i of (Array.isArray(raw.invites) ? raw.invites : []) as Array<Partial<Record<keyof ReceivedInvite, unknown>> | null>) {
      if (invites.length >= RECEIVED_INVITES_MAX) break;
      if (!i || typeof i.code !== 'string' || !CODE.test(i.code) || typeof i.from !== 'string' || !ADDR.test(i.from)) continue;
      if (typeof i.at !== 'number' || !Number.isFinite(i.at)) continue;
      invites.push({ code: i.code, from: i.from, at: i.at });
    }
    const dismissed = (Array.isArray(raw.dismissed) ? raw.dismissed : [])
      .filter((d: unknown): d is string => typeof d === 'string' && CODE.test(d))
      .slice(0, DISMISSED_INVITES_MAX);
    return { invites, dismissed };
  } catch { return empty(); }
}

/** Writes the list and tells an open Communities tab. Returns false when the store refused it. */
export function saveReceivedInvites(owner: string, state: ReceivedInvitesState, storage?: Storage | null): boolean {
  const s = store(storage);
  if (!s || !owner) return false;
  try {
    s.setItem(receivedInvitesKey(owner), JSON.stringify({ invites: state.invites.slice(0, RECEIVED_INVITES_MAX), dismissed: state.dismissed.slice(0, DISMISSED_INVITES_MAX) }));
  } catch { return false; }
  try { if (typeof window !== 'undefined') window.dispatchEvent(new Event(RECEIVED_INVITES_EVENT)); } catch { /* no window */ }
  return true;
}

/** Collects the invitations in these messages into the store. True when the list changed. */
export function rememberInvitesFrom(owner: string, messages: ReadonlyArray<ScannableMessage>, hosts: ReadonlySet<string>, storage?: Storage | null, now = Date.now()): boolean {
  const found = invitesInMessages(messages, owner, hosts, now);
  if (found.length === 0) return false;
  const { state, changed } = mergeInvites(loadReceivedInvites(owner, storage), found);
  return changed ? saveReceivedInvites(owner, state, storage) : false;
}

/** Forgets one code (after joining with it, or "Remove from the list"). */
export function forgetReceivedInvite(owner: string, code: string, storage?: Storage | null): boolean {
  const before = loadReceivedInvites(owner, storage);
  const next = dismissInvite(before, code);
  if (next === before) return false;
  return saveReceivedInvites(owner, next, storage);
}
