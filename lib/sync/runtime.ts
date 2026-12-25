/**
 * lib/sync/runtime.ts
 *
 * Device sync, wired together: one DeviceStateStore per account (usable as
 * soon as the account is known), plus an XMTP sync channel once the XMTP
 * client is ready.
 *
 * UI code uses three functions:
 *   setSynced(account, { 'muted:0x..': true })   change a value everywhere
 *   getSynced(account, 'muted:0x..')             read the current value
 *   window 'hl:device-sync' event                 something changed
 *
 * The chat stream hands every message to handleDeviceSyncMessage() first;
 * it returns true when the message belonged to device sync (and must not be
 * shown as a chat bubble).
 */

import type { ChatClient as Client } from '@/lib/xmtp/contract';
import { DeviceStateStore, getOrCreateDeviceId, type KV } from './deviceState';
import { XmtpSyncChannel } from './xmtpSyncChannel';
import { chunkOps, decodeMessage, encodeMessage, isSyncContent, nextTime, type SyncOp, type SyncValue } from './lww';
import { onLocalSettingsChange } from './bus';
import { registerSyncBridge, registerSyncKeysReader } from './syncBridge';
import { coverOwnInstallations, normInstallation } from '@/lib/xmtp/own-installations';
import { handleProbe, installProbeConsole, isProbeContent } from './latency-probe';
import { HISTORY_APPROVAL_TIMEOUT_MS, isDevHistContent } from './history-relay';
import { historyConsent } from './history-consent';
import { HistoryRelay, HISTORY_RELAYED_EVENT, HISTORY_REQUEST_EVENT, type HistoryRelayDeps, type HistoryRequestDetail } from './history-relay-runtime';
import { reportSyncCode } from './telemetry-report';
import { clearedAtMs, deletedAtMs } from '@/lib/chat/cleared-chats';
import { isHidden } from '@/lib/chat/deleted-messages';

// Ensure local writers (contacts, calls, meetings, scheduled, call favorites) can
// record sync ops into DeviceStateStore immediately, even before XMTP finishes starting.
if (typeof window !== 'undefined') {
  registerSyncBridge((account, changes) => setSynced(account, changes));
  registerSyncKeysReader((account, prefix) =>
    (getDeviceStore(account)?.snapshot(Number.MAX_SAFE_INTEGER) ?? []).filter((op) => op[0].startsWith(prefix) && op[1] !== null).map((op) => op[0]));
}
import {
  applyRemoteNote,
  applyRemoteNoteDelete,
  applyRemoteNotesClear,
  exportNotesForSync,
  serializeNoteForSync,
  serializeNoteForSyncWithMedia,
  type Note,
} from '@/lib/chat/private-notes';

export const DEVICE_SYNC_EVENT = 'hl:device-sync';
export interface DeviceSyncEventDetail {
  account: string;
  keys: string[];
  source: 'local' | 'remote';
}

type RemoteSettingsSink = (account: string, changes: Record<string, unknown>) => void;

const stores = new Map<string, DeviceStateStore>();
/** Memory-only queue for non-null `note:` ops so plaintext private notes are never persisted unencrypted in localStorage. */
const pendingPrivateNoteOps = new Map<string, SyncOp[]>();
let runtime: SyncRuntime | null = null;
let settingsSink: RemoteSettingsSink | null = null;

function storage(): KV | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

function randomId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/** The store for an account, created on first use. Null outside the browser. */
export function getDeviceStore(account: string): DeviceStateStore | null {
  const kv = storage();
  if (!kv || !account) return null;
  const key = account.toLowerCase();
  let store = stores.get(key);
  if (!store) {
    // Pass the account as spelled by the caller: legacy keys embed it verbatim.
    store = new DeviceStateStore(account, getOrCreateDeviceId(kv, randomId), kv);
    store.onChange((keys, source) => {
      try {
        window.dispatchEvent(new CustomEvent<DeviceSyncEventDetail>(DEVICE_SYNC_EVENT, {
          detail: { account: key, keys, source },
        }));
      } catch { /* no window */ }
      if (source === 'remote') forwardRemoteSettings(key, keys);
    });
    stores.set(key, store);
  }
  return store;
}

export function getSynced(account: string, key: string): SyncValue | undefined {
  return getDeviceStore(account)?.get(key);
}

/**
 * Change synced values. Applies locally right away (including the legacy
 * localStorage keys) and sends to the other devices when the channel is up;
 * changes made before that go out with the first snapshot.
 */
export function setSynced(account: string, changes: Record<string, SyncValue>): void {
  const store = getDeviceStore(account);
  if (!store) return;
  const storeChanges: Record<string, SyncValue> = {};
  const noteOps: SyncOp[] = [];
  for (const [k, v] of Object.entries(changes)) {
    if (k.startsWith('note:') && v !== null) {
      const ts = nextTime(store.timeOf(k));
      noteOps.push([k, v, ts, store.deviceId]);
    } else {
      storeChanges[k] = v;
    }
  }
  const ops = Object.keys(storeChanges).length ? store.set(storeChanges) : [];
  if (noteOps.length) {
    if (runtime && runtime.account === store.account) {
      ops.push(...noteOps);
    } else {
      const q = pendingPrivateNoteOps.get(store.account) ?? [];
      q.push(...noteOps);
      pendingPrivateNoteOps.set(store.account, q);
    }
  }
  if (ops.length && runtime && runtime.account === store.account) runtime.queue(ops);
}

/**
 * Push a created or edited private note end-to-end encrypted over XMTP `hl.device-sync.v1`.
 * Never writes note contents to unencrypted localStorage.
 */
export async function syncPrivateNoteOp(
  account: string,
  note: Note,
  opts?: { skipMediaUpload?: boolean },
): Promise<void> {
  const store = getDeviceStore(account);
  if (!store) return;
  const payload = opts?.skipMediaUpload || !note.blob || note.blob.size === 0
    ? serializeNoteForSync(note)
    : await serializeNoteForSyncWithMedia(note);
  const key = `note:${note.id}`;
  const ts = Math.max(Date.now(), note.updatedAt, store.timeOf(key) + 1);
  const op: SyncOp = [key, payload, ts, store.deviceId];
  if (runtime && runtime.account === store.account) {
    runtime.queue([op]);
  } else {
    const q = pendingPrivateNoteOps.get(store.account) ?? [];
    q.push(op);
    pendingPrivateNoteOps.set(store.account, q);
  }
}

export function syncPrivateNoteDelete(account: string, id: string): void {
  setSynced(account, { [`note:${id}`]: null });
}

export function syncPrivateNotesClear(account: string, clearedAt = Date.now()): void {
  setSynced(account, { notes_clear: clearedAt });
}

/** The settings engine registers here to receive settings from other devices. */
export function registerRemoteSettingsSink(fn: RemoteSettingsSink): void {
  settingsSink = fn;
}

function forwardRemoteSettings(account: string, keys: string[]) {
  if (!settingsSink) return;
  const store = stores.get(account);
  if (!store) return;
  const changes: Record<string, unknown> = {};
  for (const k of keys) {
    if (!k.startsWith('pref:')) continue;
    const v = store.get(k);
    if (v !== null && v !== undefined) changes[k.slice(5)] = v;
  }
  if (Object.keys(changes).length) {
    try { settingsSink(account, changes); } catch (e) { console.warn('[device-sync] settings sink failed', e); }
  }
}

// ── Runtime (needs the XMTP client) ─────────────────────────────────────────

const ANSWER_COOLDOWN_MS = 5_000;
const SEEN_MSG_CAP = 1000;
/**
 * Burst mode (1 Dec 2026): after a change on this device or from another one, this device also
 * pulls the sync channel every 1.5 s for 45 s while the tab is visible. A draft deleted on the
 * phone then clears on the computer within about 2 s even when the live stream has dropped. The
 * normal 10 s poll stays as it was.
 */
export const BURST_EVERY_MS = 1_500;
export const BURST_FOR_MS = 45_000;

/** Conversation keys ("dm-…") the account lists on this device (LedgerChatV2 persistToLocal). */
function listedConversations(account: string): Set<string> {
  const out = new Set<string>();
  const kv = storage();
  if (!kv) return out;
  for (const key of new Set([`ledger_chat_history_${account}`, `ledger_chat_history_${account.toLowerCase()}`])) {
    try {
      const raw = JSON.parse(kv.getItem(key) || 'null');
      for (const c of Array.isArray(raw?.conversations) ? raw.conversations : []) {
        const peer = typeof c?.peerAddress === 'string' ? c.peerAddress.trim().toLowerCase() : '';
        if (peer) out.add(`dm-${peer}`);
      }
    } catch { /* unreadable list: only conversations with the account's own messages are sent */ }
  }
  return out;
}

/** What the history relay needs from this browser (lib/sync/history-relay-runtime.ts). */
function historyRelayDeps(client: Client, account: string, send: (text: string) => Promise<void>): HistoryRelayDeps {
  const owners = [account, account.toLowerCase()];
  const db = () => import('@/lib/chat/indexeddb').then((m) => m.chatDB);
  return {
    send,
    installationId: normInstallation((client as any).installationId),
    account: account.toLowerCase(),
    selfInboxId: String((client as any).inboxId ?? '').toLowerCase(),
    kv: storage(),
    now: () => Date.now(),
    random: (n) => crypto.getRandomValues(new Uint8Array(n)),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    loadRecords: async () => (await db()).getAll('messages'),
    listed: () => listedConversations(account),
    visible: (rec) => {
      const peer = rec.conversationId.slice(3);
      const cut = Math.max(clearedAtMs(peer, owners), deletedAtMs(peer, owners));
      if (cut > 0 && rec.sentAtNs <= cut) return false;
      return !isHidden(peer, rec.id);
    },
    // Said while letting that computer in, with the same Face ID (lib/sync/history-consent.ts): not asked twice.
    // Otherwise the person approves on this device (components/link/HistoryRequestSheet.tsx shows the question). No answer in time, or no
    // screen listening: no.
    approve: (req) => new Promise<boolean>((resolve) => {
      const said = historyConsent(account, req.inst);
      if (said !== null) { resolve(said); return; }
      let settled = false;
      const done = (ok: boolean) => { if (!settled) { settled = true; clearTimeout(timer); resolve(ok); } };
      const timer = setTimeout(() => done(false), HISTORY_APPROVAL_TIMEOUT_MS);
      try {
        window.dispatchEvent(new CustomEvent<HistoryRequestDetail>(HISTORY_REQUEST_EVENT, { detail: { inst: req.inst, at: req.at, respond: done } }));
      } catch { done(false); }
    }),
    nativeFloor: async (convs) => {
      const d = await db();
      const out = new Map<string, number>();
      for (const c of convs) { const t = await d.earliestNativeAt(c); if (t > 0) out.set(c, t); }
      return out;
    },
    saveIfAbsent: async (recs) => (await db()).saveMessagesIfAbsent(recs),
    emit: (detail) => {
      try { window.dispatchEvent(new CustomEvent(HISTORY_RELAYED_EVENT, { detail })); } catch { /* no window */ }
    },
    report: (code) => reportSyncCode(code),
  };
}

class SyncRuntime {
  readonly channel: XmtpSyncChannel;
  /** 23 Dec 2026: the person's own devices hand each other the chat history (lib/sync/history-relay.ts). */
  readonly history: HistoryRelay;
  private pending: SyncOp[] = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private answeredAt = new Map<string, number>();
  private seenIds = new Set<string>();
  private stopped = false;
  private unsubSettings: () => void;
  private retryMs = 1000;
  private syncInFlight: Promise<void> | null = null;
  private needsInitialSnapshot = false;
  private lastSnapshotAt = 0;
  private burstUntil = 0;
  private burstTimer: ReturnType<typeof setTimeout> | null = null;
  private pullInFlight: Promise<void> | null = null;
  private onVisible = () => { if (typeof document !== 'undefined' && document.visibilityState === 'visible') this.burst(); };
  started = false;
  startPromise: Promise<void> | null = null;

  constructor(readonly client: Client, readonly account: string, readonly store: DeviceStateStore) {
    this.channel = new XmtpSyncChannel(client);
    this.history = new HistoryRelay(historyRelayDeps(client, account, (text) => this.channel.send(text)));
    this.unsubSettings = onLocalSettingsChange(({ account: acc, changes }) => {
      if (acc !== this.account) return;
      const prefs: Record<string, SyncValue> = {};
      for (const [k, v] of Object.entries(changes)) {
        if (/^[a-z][A-Za-z0-9_]{0,63}$/.test(k) && (v === null || ['string', 'number', 'boolean'].includes(typeof v))) {
          prefs[`pref:${k}`] = v as SyncValue;
        }
      }
      if (Object.keys(prefs).length) setSynced(this.account, prefs);
    });
    // Coming back to this tab (the person was just on another device): catch up fast.
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisible);
  }

  private markSeen(id: string | undefined): boolean {
    if (!id) return false;
    if (this.seenIds.has(id)) return true;
    this.seenIds.add(id);
    if (this.seenIds.size > SEEN_MSG_CAP) {
      const oldest = this.seenIds.values().next().value;
      if (oldest !== undefined) this.seenIds.delete(oldest);
    }
    return false;
  }

  async ensureStarted(): Promise<void> {
    if (this.started || this.stopped) return;
    if (this.startPromise) return this.startPromise;
    const p = this.start().finally(() => {
      if (this.startPromise === p) this.startPromise = null;
    });
    this.startPromise = p;
    return p;
  }

  async start() {
    await this.channel.open();
    if (this.stopped) return;
    await this.pull(false);
    if (this.stopped) return;
    const preQueued = pendingPrivateNoteOps.get(this.account);
    if (preQueued?.length) {
      pendingPrivateNoteOps.delete(this.account);
      this.pending.push(...preQueued);
    }
    this.channel.consumeDiscovery();
    this.started = true;
    try {
      await this.sendSnapshot(true);
    } catch {
      this.needsInitialSnapshot = true;
    }
    if (this.pending.length) void this.flush();
    // A device that has not received its history yet asks the person's other devices for it.
    void this.history.maybeRequest().catch(() => {});
  }

  stop() {
    this.stopped = true;
    this.unsubSettings();
    if (this.flushTimer) clearTimeout(this.flushTimer);
    if (this.burstTimer) clearTimeout(this.burstTimer);
    this.burstTimer = null;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisible);
  }

  /** Pull every BURST_EVERY_MS for the next BURST_FOR_MS (extended by each new change). */
  burst(now = Date.now()) {
    if (this.stopped) return;
    this.burstUntil = now + BURST_FOR_MS;
    if (this.burstTimer) return;
    const tick = () => {
      this.burstTimer = null;
      if (this.stopped || Date.now() > this.burstUntil) return;
      const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
      if (visible && this.started) void this.pull(true).catch(() => {});
      this.burstTimer = setTimeout(tick, BURST_EVERY_MS);
    };
    this.burstTimer = setTimeout(tick, BURST_EVERY_MS);
  }

  private async applyRemoteOps(ops: SyncOp[]): Promise<void> {
    const storeOps: SyncOp[] = [];
    const notePayloads: SyncOp[] = [];
    for (const op of ops) {
      if (op[0].startsWith('note:') && op[1] !== null) notePayloads.push(op);
      else storeOps.push(op);
    }
    const changed = storeOps.length ? this.store.applyRemote(storeOps) : [];
    const clearTs = Number(this.store.get('notes_clear') || 0);
    if (changed.includes('notes_clear') && clearTs > 0) {
      await applyRemoteNotesClear(this.account, clearTs);
    }
    for (const k of changed) {
      if (k.startsWith('note:') && this.store.get(k) === null) {
        await applyRemoteNoteDelete(this.account, k.slice(5), this.store.timeOf(k));
      }
    }
    for (const [k, v, t] of notePayloads) {
      const tombTs = this.store.get(k) === null ? this.store.timeOf(k) : 0;
      if (t <= clearTs || t <= tombTs) continue;
      if (typeof v === 'string') await applyRemoteNote(this.account, v);
    }
  }

  private async processIncoming(
    msg: { id?: string; content?: unknown; conversationId?: string; convoId?: string; conversation?: { id?: string }; senderInboxId?: string },
    askPeers?: Set<string>,
    allowAnswer = true,
  ): Promise<boolean> {
    if (msg.id && this.seenIds.has(String(msg.id))) return false;
    if (!this.channel.accepts(msg)) {
      if ((msg.senderInboxId || '').toLowerCase() !== this.channel.selfInboxId.toLowerCase()) return false;
      await this.channel.refresh();
      if (!this.channel.accepts(msg)) return false;
    }
    // Marked only once it is accepted (24 Dec 2026): a message from the sync group a new device has just
    // opened can arrive before this device lists that group. Marked before the check, it was dropped here
    // and again by every later pull, and the new device's request for the history was never answered.
    if (msg.id && this.markSeen(String(msg.id))) return false;
    // History relay (requests and capsules): handled on the side, so a pull or a start never waits for
    // an answer to be built and sent. Only from this person's own sync group (checked above).
    if (isDevHistContent(msg.content)) {
      void this.history.handle(msg.content).catch((e) => console.warn('[device-sync] history relay failed', e));
      return true;
    }
    const m = decodeMessage(msg.content);
    if (!m || m.from === this.store.deviceId) return false;
    await this.applyRemoteOps(m.ops);
    if (m.ops.length) this.burst();
    if (allowAnswer && m.k === 'snap' && m.ask) {
      const now = Date.now();
      const prevAnswer = this.answeredAt.get(m.from) ?? 0;
      if (now - prevAnswer > ANSWER_COOLDOWN_MS) {
        this.answeredAt.set(m.from, now);
        if (askPeers) {
          askPeers.add(m.from);
        } else {
          await this.sendSnapshot(false).catch(() => {});
        }
      }
    }
    return true;
  }

  /** Pull missed sync ops/snapshots from XMTP sync groups (offline convergence). */
  async pull(answerAsks = true): Promise<void> {
    if (this.stopped) return;
    // One pull at a time: the burst timer and the regular poll can meet.
    if (this.pullInFlight) return this.pullInFlight;
    const run = this.pullOnce(answerAsks).finally(() => { if (this.pullInFlight === run) this.pullInFlight = null; });
    this.pullInFlight = run;
    return run;
  }

  private async pullOnce(answerAsks: boolean): Promise<void> {
    const msgs = await this.channel.pullMessages(150);
    const askPeers = new Set<string>();
    for (const msg of msgs) {
      if (this.stopped) return;
      await this.processIncoming(msg, askPeers, answerAsks);
    }
    if (askPeers.size > 0 && !this.stopped) {
      await this.sendSnapshot(false).catch(() => {});
    }
  }

  /** Refresh sync groups (when `full`), pull missed messages, and flush queued local ops. */
  async syncNow(full = true): Promise<void> {
    if (this.stopped) return;
    if (this.syncInFlight) return this.syncInFlight;
    const run = (async () => {
      if (!this.started) {
        await this.ensureStarted();
        return;
      }
      if (full) await this.channel.refresh();
      await this.pull(true);
      // Asked again only when the last request is old and nothing complete came (localStorage check).
      void this.history.maybeRequest().catch(() => {});
      const discovered = this.channel.consumeDiscovery();
      // A new device of this person appeared: add it to every conversation this device holds now,
      // not at the next scheduled check (lib/xmtp/own-installations.ts runs once per set).
      if (discovered) void coverOwnInstallations(this.client).catch(() => null);
      const recentlySent = Date.now() - this.lastSnapshotAt < 500;
      if (this.needsInitialSnapshot || (discovered && !recentlySent)) {
        try {
          await this.sendSnapshot(this.needsInitialSnapshot);
          this.needsInitialSnapshot = false;
        } catch {
          this.needsInitialSnapshot = true;
        }
      }
      if (this.pending.length) await this.flush();
    })().finally(() => {
      if (this.syncInFlight === run) this.syncInFlight = null;
    });
    this.syncInFlight = run;
    return run;
  }

  queue(ops: SyncOp[]) {
    this.pending.push(...ops);
    this.burst();
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => { this.flushTimer = null; void this.flush(); }, 250);
  }

  private async flush() {
    if (this.stopped || !this.pending.length) return;
    const ops = this.pending;
    this.pending = [];
    try {
      for (const text of chunkOps(ops, batch => ({ k: 'ops', from: this.store.deviceId, ops: batch }))) {
        await this.channel.send(text);
      }
      this.retryMs = 1000;
    } catch (e) {
      // Offline or XMTP hiccup: keep the ops and try again later. Order does
      // not matter (last-writer-wins), so re-queuing is safe.
      this.pending = ops.concat(this.pending);
      console.warn('[device-sync] send failed, retrying', e);
      this.flushTimer = setTimeout(() => { this.flushTimer = null; void this.flush(); }, this.retryMs);
      this.retryMs = Math.min(this.retryMs * 2, 60_000);
    }
  }

  private async sendSnapshot(ask: boolean) {
    const ops = this.store.snapshot();
    const clearTs = Number(this.store.get('notes_clear') || 0);
    const notes = await exportNotesForSync(this.account);
    for (const n of notes) {
      const k = `note:${n.id}`;
      const tombTs = this.store.get(k) === null ? this.store.timeOf(k) : 0;
      if (n.updatedAt <= clearTs || n.updatedAt <= tombTs) continue;
      ops.push([k, n.payload, n.updatedAt, this.store.deviceId]);
    }
    // An empty snapshot is still sent when asking, so other devices answer.
    const texts = ops.length
      ? chunkOps(ops, batch => ({ k: 'snap', from: this.store.deviceId, ops: batch, ask }))
      : [encodeMessage({ k: 'snap', from: this.store.deviceId, ops: [], ask })];
    for (const t of texts) await this.channel.send(t);
    this.lastSnapshotAt = Date.now();
  }

  async handle(msg: { id?: string; content?: unknown; conversationId?: string; convoId?: string; conversation?: { id?: string }; senderInboxId?: string }): Promise<void> {
    await this.processIncoming(msg);
  }

  /** B4 latency probe: raw text into the own sync group(s) (lib/sync/latency-probe.ts). */
  sendRaw(text: string): Promise<void> {
    return this.channel.send(text);
  }
}

/** Start device sync for an account once its XMTP client exists. Idempotent, retries on failure or client rotation. */
export async function startDeviceSync(client: Client, account: string): Promise<void> {
  // Register the sync bridge so local writers (contacts, calls, meetings, etc.)
  // can push changes without importing the full runtime.
  registerSyncBridge(setSynced);
  const store = getDeviceStore(account);
  if (!store) return;
  if (runtime && runtime.account === store.account && runtime.client === client) {
    try {
      await runtime.ensureStarted();
    } catch (e) {
      console.warn('[device-sync] could not start; changes stay on this device until next sync', e);
    }
    return;
  }
  runtime?.stop();
  runtime = new SyncRuntime(client, store.account, store);
  installProbeConsole(sendDeviceSyncRaw); // debug only (hl.debug.sync = 1)
  try {
    await runtime.ensureStarted();
  } catch (e) {
    console.warn('[device-sync] could not start; changes stay on this device until next sync', e);
  }
}

/** Pull missed device-sync messages and flush any queued local ops. Safe to call on resume/poll. */
export async function syncDeviceSync(full = true): Promise<void> {
  if (!runtime) return;
  try {
    await runtime.syncNow(full);
  } catch (e) {
    console.warn('[device-sync] syncNow failed', e);
  }
}

export function stopDeviceSync(): void {
  runtime?.stop();
  runtime = null;
}

/**
 * Give a streamed XMTP message to device sync. Returns true when it was a
 * device-sync message, which the caller must then skip (never render it).
 */
export function handleDeviceSyncMessage(msg: { id?: string; content?: unknown; conversationId?: string; convoId?: string; conversation?: { id?: string }; senderInboxId?: string }): boolean {
  // B4 latency probe: only from this person's own sync group; never rendered.
  if (isProbeContent(msg.content)) {
    const rt = runtime;
    if (rt?.started && rt.channel.accepts(msg)) handleProbe(msg.content, (t) => rt.sendRaw(t));
    return true;
  }
  if (!isSyncContent(msg.content) && !isDevHistContent(msg.content)) return false;
  if (runtime) void runtime.handle(msg).catch(e => console.warn('[device-sync] apply failed', e));
  return true;
}

export { isSyncContent };

/** Raw text into the own device-sync group (B4 probe). False when device sync is not running. */
export async function sendDeviceSyncRaw(text: string): Promise<boolean> {
  const rt = runtime;
  if (!rt?.started) return false;
  await rt.sendRaw(text);
  return true;
}
