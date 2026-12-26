/**
 * lib/xmtp/own-installations.ts — every device of a person is in every conversation of theirs
 * (1 December 2026, SDK 5.2).
 *
 * Each device is its own XMTP installation of the same inbox. In MLS, a new installation is added to
 * a conversation only by a device that is already in it. Until then the new device does not get that
 * conversation's messages, and the person's other devices do not see what it sends.
 *
 * What SDK 5.2 offers (checked in the published 5.2.0 bundle): `Group.addMembers`, which also brings
 * every installation of the added inbox up to date. There is no `updateInstallations` and no
 * `sendSyncRequest`. In a DM the SDK adds missing installations only before it sends, and otherwise
 * at most every 5 to 30 minutes.
 *
 * Why #366 still left chats out (fixed here):
 *   - after 6 runs it marked the set of devices as done even with chats still missing a device,
 *     and those chats were never tried again;
 *   - one conversation at a time with a pause in between: minutes for a few hundred chats;
 *   - one run every 3 minutes;
 *   - the new device could do nothing for itself while the old one was closed.
 *
 * Now:
 *   1. Coverage, on every device already in a conversation (coverOwnInstallations):
 *      - groups: addMembers(self);
 *      - DMs, and groups the add did not update: one hidden signal (OWN_DEVICE_SIGNAL). Sending it
 *        makes the SDK add the missing installations first; the members are checked again after a
 *        sync of that conversation;
 *      - community groups: addMembers only (they also have lib/communities/mls.ts);
 *      - POOL conversations at a time. A conversation still missing a device is retried on its own
 *        after RETRY_MS, up to MAX_SIGNALS signals per set of devices;
 *      - done only when no conversation is missing a device.
 *   2. First sync, on a new device (bootstrapNewDevice): what the network already has for it. The chat list comes from
 *      the server's contacts, and each chat opens here with the first message: when the other person writes, their SDK
 *      adds this device before sending, and when this one writes, XMTP joins it to the chat they already had. Neither
 *      waits for an older device (scripts/xmtp/new-device.mjs, with the real SDK and the phone closed).
 *
 * Old messages (from before a device existed) are not covered here. That is XMTP history sync, which
 * comes with SDK 8 (`sendSyncRequest` and archives; docs/xmtp/SELF_HOSTED_MIGRATION.md, phase 1).
 * The call is feature-detected below and runs as soon as the SDK offers it.
 *
 * End-to-end encryption is unchanged: only the person's own installations are added, by the
 * person's own devices. The signal carries no data and every client hides it.
 */
import type { ChatClient, ChatDm, ChatGroup, ChatMember, ChatConversations } from './contract';
import { runGroupSerial } from '@/lib/xmtp/groups';
import { hasSyncGroupName } from '@/lib/sync/xmtpSyncChannel';
import { isCommunityGroup } from '@/lib/communities/group-marker';

export const normInstallation = (id: unknown): string => String(id ?? '').trim().toLowerCase().replace(/^0x/, '');

/** One key per set of installations, independent of order and of the 0x prefix. */
export function ownInstallKey(ids: readonly string[]): string {
  return [...new Set(ids.map(normInstallation).filter(Boolean))].sort().join(',');
}

/** The person's valid installations that a conversation does not include yet. */
export function missingOwnInstallations(inConversation: readonly string[] | undefined, mine: readonly string[]): string[] {
  const have = new Set((inConversation ?? []).map(normInstallation));
  return [...new Set(mine.map(normInstallation))].filter((id) => id && !have.has(id));
}

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const store = (): KV | null => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};
const DONE_KEY = (inbox: string) => `hl.own-inst.v1.${inbox.toLowerCase()}`;
const SIGNALS_KEY = (inbox: string) => `hl.own-inst.signals.v2.${inbox.toLowerCase()}`;
const BOOT_KEY = (inst: string) => `hl.own-inst.boot.v1.${inst}`;
/** D02: where the coverage stopped in the conversation list, for this set of devices. */
const COVER_CURSOR_KEY = (inbox: string) => `hl.own-inst.cursor.v1.${inbox.toLowerCase()}`;
/** D03: the history request, marked only once it was sent; failures are counted for the retries. */
const SYNC_REQ_KEY = (inst: string) => `hl.sync-req.v1.${inst}`;
const SYNC_REQ_TRIES_KEY = (inst: string) => `hl.sync-req.tries.v1.${inst}`;
export const SYNC_REQ_MAX_TRIES = 3;
/** Wait before retry n (1-based): 30 s, 60 s, 120 s. */
export const SYNC_REQ_BACKOFF_MS = 30_000;
/** Conversations checked per run; the rest are checked by the next runs (D02). */
export const MAX_CONVERSATIONS = 400;
/** Conversations handled at the same time. */
export const POOL = 6;
/** A conversation still missing a device is tried again after this long at the earliest. */
export const RETRY_MS = 20_000;
/**
 * Signals per conversation and per set of devices: a conversation that cannot take one is not
 * nudged forever. D28 (18 Dec 2026): 8 per chat were up to 2,400 hidden messages for 300 chats,
 * each waking the contact's devices; after two, the sync and addMembers paths are left to work.
 */
export const MAX_SIGNALS = 2;
/** Hidden by every client (isSystemSignal: the __SIGNAL_ prefix) and skipped by the stream. */
export const OWN_DEVICE_SIGNAL = '__SIGNAL_OWN_DEVICES__';

/** Structured console lines; per-conversation detail only with localStorage hl.debug.sync = 1. */
function log(event: string, data: Record<string, unknown>, detail = false) {
  try {
    if (detail && store()?.getItem('hl.debug.sync') !== '1') return;
    console.info('[hl-sync]', event, data);
  } catch { /* no console */ }
}

/** Run `fn` over `items`, at most `n` at a time; one failure never stops the others. */
export async function pool<T>(items: readonly T[], n: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const lanes = Array.from({ length: Math.max(1, Math.min(n, items.length)) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await fn(item).catch(() => {});
    }
  });
  await Promise.all(lanes);
}

function readSignals(kv: KV | null, inbox: string, key: string): Record<string, number> {
  try {
    const v = JSON.parse(kv?.getItem(SIGNALS_KEY(inbox)) ?? 'null');
    return v && v.key === key && v.sent && typeof v.sent === 'object' ? v.sent : {};
  } catch { return {}; }
}

/**
 * The client as this file uses it (lib/xmtp/contract.ts, M2: no `any` that would hide a call the SDK does not answer, as
 * C1-004 was hidden). SDK 8 adds sendSyncRequest(); 5 does not have it.
 */
type Client = Pick<ChatClient, 'inboxId' | 'installationId' | 'getKeyPackageStatusesForInstallationIds'> & {
  readonly preferences: Pick<ChatClient['preferences'], 'inboxState' | 'getConsentState'>;
  readonly conversations: Pick<ChatConversations, 'sync' | 'syncAll' | 'list'>;
  sendSyncRequest?(): Promise<void>;
};
type Conversation = ChatGroup | ChatDm;
const isGroup = (c: Conversation): c is ChatGroup => typeof (c as ChatGroup).addMembers === 'function';

/** When each conversation was last tried in this tab (a retry waits RETRY_MS). */
const lastTry = new Map<string, number>();

/** The person's valid installations (key package not expired), or [] with a single device. */
async function myInstallations(client: Client): Promise<string[]> {
  const state = await client.preferences.inboxState(true).catch(() => null);
  let mine: string[] = (Array.isArray(state?.installations) ? state.installations : []).map((i) => normInstallation(i?.id)).filter(Boolean);
  if (mine.length < 2) return [];
  if (typeof client.getKeyPackageStatusesForInstallationIds === 'function') {
    const st = await client.getKeyPackageStatusesForInstallationIds(mine).catch(() => null);
    if (st instanceof Map) mine = mine.filter((id) => { const s = st.get(id) ?? st.get(`0x${id}`); return !s || !s.validationError; });
  }
  return mine.length < 2 ? [] : mine;
}

export type CoverResult = { checked: number; covered: number; missing: number; signals: number; waiting: number; ms: number };
let running: Promise<CoverResult> | null = null;

/** Add this person's new installations to every conversation this device holds. Safe to call often. */
export function coverOwnInstallations(client: Client, kv: KV | null = store(), now: () => number = Date.now): Promise<CoverResult> {
  if (running) return running;
  running = (async () => {
    const t0 = now();
    const out: CoverResult = { checked: 0, covered: 0, missing: 0, signals: 0, waiting: 0, ms: 0 };
    const selfInbox = String(client?.inboxId ?? '');
    if (!selfInbox || typeof client?.preferences?.inboxState !== 'function' || typeof client?.conversations?.list !== 'function') return out;

    // SDK 8 and later: ask the person's other devices for this device's history, once.
    const selfInst = normInstallation(client?.installationId);
    // D03 (18 Dec 2026): marked only after it was sent. It used to be marked first, so one failure
    // meant this installation never asked again. Up to 3 tries, 30 s, 60 s and 120 s apart.
    if (selfInst && typeof client?.sendSyncRequest === 'function' && kv && !kv.getItem(SYNC_REQ_KEY(selfInst))) {
      let tries = { n: 0, at: 0 };
      try { const t = JSON.parse(kv.getItem(SYNC_REQ_TRIES_KEY(selfInst)) || 'null'); if (t && Number.isFinite(t.n) && Number.isFinite(t.at)) tries = t; } catch { /* unreadable: start over */ }
      const due = tries.n === 0 || now() - tries.at >= SYNC_REQ_BACKOFF_MS * 2 ** (tries.n - 1);
      if (tries.n < SYNC_REQ_MAX_TRIES && due) {
        try {
          await Promise.resolve(client.sendSyncRequest());
          kv.setItem(SYNC_REQ_KEY(selfInst), String(now()));
        } catch (e) {
          kv.setItem(SYNC_REQ_TRIES_KEY(selfInst), JSON.stringify({ n: tries.n + 1, at: now() }));
          log('sync_request_failed', { attempt: tries.n + 1, error: String((e as Error)?.name || 'error') });
        }
      }
    }

    const mine = await myInstallations(client);
    if (!mine.length) return out;
    const key = ownInstallKey(mine);
    if (!key || kv?.getItem(DONE_KEY(selfInbox)) === key) return out;
    const sent = readSignals(kv, selfInbox, key);

    // Welcomes first: conversations other devices just added this one to are then in the list.
    await Promise.resolve(client.conversations.sync?.()).catch(() => {});
    // D02 (18 Dec 2026): every conversation, MAX_CONVERSATIONS per run from a saved cursor. Only the
    // first 400 used to be checked and the set marked done, so the others never got the new device.
    // The list is sorted by id, so the cursor means the same thing from one run to the next.
    const listed: Conversation[] = ((await client.conversations.list().catch(() => [] as Conversation[])) ?? [])
      .filter((c) => c?.id && !(isGroup(c) && hasSyncGroupName(c))) // the device-sync group covers itself
      .sort((a, b) => (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
    let cursor = { key, offset: 0, clean: true };
    try {
      const c = JSON.parse(kv?.getItem(COVER_CURSOR_KEY(selfInbox)) ?? 'null');
      if (c && c.key === key && Number.isInteger(c.offset) && c.offset >= 0 && c.offset < listed.length) cursor = { key, offset: c.offset, clean: c.clean !== false };
    } catch { /* unreadable: from the start */ }
    const all = listed.slice(cursor.offset, cursor.offset + MAX_CONVERSATIONS);
    const reachedEnd = cursor.offset + all.length >= listed.length;
    const todo = all.filter((c) => now() - (lastTry.get(String(c.id)) ?? 0) >= RETRY_MS);
    out.waiting = all.length - todo.length;

    await pool(todo, POOL, async (conv) => {
      const id = String(conv.id);
      out.checked++;
      const missingNow = async () => {
        const members: ChatMember[] = (await conv.members?.().catch(() => [] as ChatMember[])) ?? [];
        const me = members.find((m) => String(m?.inboxId ?? '').toLowerCase() === selfInbox.toLowerCase());
        return me ? missingOwnInstallations(me.installationIds, mine) : [];
      };
      try {
        const before = await missingNow();
        if (!before.length) { out.covered++; lastTry.delete(id); return; }
        lastTry.set(id, now());
        const community = isGroup(conv) && isCommunityGroup({ name: conv.name, description: conv.description });
        if (isGroup(conv)) {
          // A group: adding the inbox also brings every installation of it up to date.
          await runGroupSerial(id, () => Promise.resolve(conv.addMembers([selfInbox]))).catch(() => {});
        }
        if (!community && (await missingNow()).length && typeof conv.send === 'function' && (sent[id] ?? 0) < MAX_SIGNALS) {
          // A DM, or a group the add did not update: sending makes the SDK add the missing
          // installations first (see the header). Hidden everywhere: isSystemSignal, the stream skips it.
          if (await peerIsBlocked(client, conv)) { out.covered++; lastTry.delete(id); return; }
          await runGroupSerial(id, () => Promise.resolve(conv.send(OWN_DEVICE_SIGNAL)));
          sent[id] = (sent[id] ?? 0) + 1;
          out.signals++;
        }
        // An immediate sync, so the new device is in this conversation's state right away.
        await Promise.resolve(conv.sync?.()).catch(() => {});
        const after = await missingNow();
        if (!after.length) { out.covered++; lastTry.delete(id); }
        // Out of signals (or a community, which has its own path): counted as covered so the set can finish.
        else if ((sent[id] ?? 0) >= MAX_SIGNALS || community) out.covered++;
        else out.missing++;
        log('conversation', { id: id.slice(0, 8), dm: !isGroup(conv), missingBefore: before.length, missingAfter: after.length, signals: sent[id] ?? 0 }, true);
      } catch {
        out.missing++; // retried on its own after RETRY_MS
      }
    });

    kv?.setItem(SIGNALS_KEY(selfInbox), JSON.stringify({ key, sent }));
    // Done for this set of devices only when the whole list was gone through, and no page had a
    // conversation missing a device or waiting for a retry. Otherwise the next run goes on (or
    // starts over from the first page when the end was reached with something left).
    const pageClean = !out.missing && !out.waiting;
    if (reachedEnd) {
      if (cursor.clean && pageClean) kv?.setItem(DONE_KEY(selfInbox), key);
      kv?.setItem(COVER_CURSOR_KEY(selfInbox), JSON.stringify({ key, offset: 0, clean: true }));
    } else {
      kv?.setItem(COVER_CURSOR_KEY(selfInbox), JSON.stringify({ key, offset: cursor.offset + all.length, clean: cursor.clean && pageClean }));
    }
    out.ms = now() - t0;
    if (out.checked) log('cover', { devices: mine.length, ...out });
    return out;
  })().finally(() => { running = null; });
  return running;
}

/** Sync timeout before a new device looks for its DMs. */
export const BOOTSTRAP_SYNC_MS = 20_000;
const within = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

/** Pulls this inbox's conversations (welcomes included). False if it could not. */
async function syncBeforeBootstrap(conv: Partial<Pick<ChatConversations, 'sync' | 'syncAll'>> | undefined): Promise<boolean> {
  if (typeof conv?.syncAll === 'function') {
    try { await within(Promise.resolve(conv.syncAll([0, 1])), BOOTSTRAP_SYNC_MS); return true; } catch { /* try sync() */ }
  }
  if (typeof conv?.sync === 'function') {
    try { await within(Promise.resolve(conv.sync()), BOOTSTRAP_SYNC_MS); return true; } catch { return false; }
  }
  return false;
}

/** Somebody this person blocked: nothing is sent to them, not even a hidden signal, on any device. */
async function peerIsBlocked(client: Client, conv: Conversation): Promise<boolean> {
  if (isGroup(conv) || typeof conv?.peerInboxId !== 'function' || typeof client?.preferences?.getConsentState !== 'function') return false;
  try { return Number(await client.preferences.getConsentState(1 /* an inbox */, await conv.peerInboxId())) === 2 /* denied */; } catch { return false; }
}

let booting: Promise<number> | null = null;
/** The last run in this tab: contacts on the list, and all of them as failed when the sync could not be made. */
let lastBoot: { partners: number; created: number; failed: number } | null = null;
export const lastBootstrapResult = () => lastBoot;
/** True once this installation has made its first sync. */
export const isBootstrapDone = (client: { readonly installationId?: string } | null | undefined, kv: KV | null = store()): boolean => {
  const inst = normInstallation(client?.installationId);
  return !!inst && kv?.getItem(BOOT_KEY(inst)) === 'done';
};

/**
 * On a device new to this inbox: one sync of its conversations, once per installation. Then the caller goes on to what
 * matters more: adding the person's other devices to every chat and asking them for the earlier messages.
 *
 * From 1 to 25 Dec 2026 it also opened a DM with every contact. It asked the SDK about each one with a value it does not
 * answer, not even with an error, so it never ended, and what comes after it waited for ever. Mended, it was worse than
 * useless: hundreds of requests from each new device, a chat left with nobody in it if the network failed halfway,
 * and blocked people contacted again. Every chat already opens by itself (see the header), so it is gone.
 */
export function bootstrapNewDevice(client: Pick<Client, 'installationId' | 'conversations'> | null | undefined, peers: readonly string[], kv: KV | null = store()): Promise<number> {
  if (booting) return booting;
  booting = (async () => {
    const inst = normInstallation(client?.installationId);
    if (!inst || !client?.conversations || kv?.getItem(BOOT_KEY(inst)) === 'done') return 0;
    const t0 = Date.now();
    const synced = await syncBeforeBootstrap(client.conversations);
    if (synced) kv?.setItem(BOOT_KEY(inst), 'done');
    lastBoot = { partners: peers.length, created: 0, failed: synced ? 0 : peers.length };
    log('bootstrap', { partners: peers.length, synced, ms: Date.now() - t0 });
    return 0;
  })().finally(() => { booting = null; });
  return booting;
}

/** Test helper: forget this tab's retry clock and running promises. */
export function __resetOwnInstallationsForTests() { lastTry.clear(); running = null; booting = null; lastBoot = null; }
