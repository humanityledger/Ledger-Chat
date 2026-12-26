/**
 * lib/crypto/pq-envelope/session.ts: post-quantum conversations over XMTP/MLS (F1 of
 * docs/plan/PROMPT_PUERTA_INTERNA_SIN_AUDITORIA.md). Built on envelope.ts (chains, AES-256-GCM) and
 * an injected X-Wing (xwing.ts; ML-KEM-768 + X25519). This file never imports lib/crypto/ml-kem.
 *
 * Why: MLS in XMTP agrees keys with X25519. Someone who records the traffic today could read it once
 * X25519 falls to a quantum computer. This layer adds a secret that only an X-Wing decapsulation
 * recovers, inside MLS, so the message is never weaker than today and is safe against that attack.
 *
 * Messages (JSON text inside the existing DM, fixed key order so the chat recognises them):
 *   hl.pq_prekey   {"type","version","from","pk","expires"}  one installation's X-Wing public key
 *   hl.pq_session  {"type","version","from","epoch","check","wraps"}  a fresh 32-byte secret S, wrapped for
 *                  every installation of every member (X-Wing ct + AES-GCM box of S). `check` is a value only S
 *                  gives. A device whose wrap holds another S refuses it
 *   hl.pq          envelope.ts                                one message under the session's chain. It says the
 *                  `check` too, so it opens under one secret and no other: two devices read the same, or one
 *                  reads nothing
 *
 *   K_pq = deriveConversationKey(S, transcriptHash(session message, and the inbox that sent it)). A session
 *   has one writer, the installation that made it: every key comes from a secret drawn on the device that
 *   uses it. It rotates every SESSION_TTL_MS, and as soon as an installation appears that it does not cover
 *   or one that it covers is gone (a revoked phone does not keep the secret of what comes next).
 *
 * Authentication: MLS authenticates the inbox that sends each message, and everything here is kept by that
 * inbox and bound to it: whatever installation a member names in `from`, it only names their own keys. No
 * list of devices is needed to read, so what a phone wrote before it was revoked is still read.
 *
 * What stays on the device: S is wiped as soon as its chain exists, on both sides, and a chain only moves
 * forward. The seed that opens a session is another matter: it is changed each week by writing, and the old one
 * is kept for OLD_SEED_DAYS more days of use, for what arrives late, and never past what the network keeps.
 * Until it goes, whoever copies the device and has the messages of the network can open them again: two weeks
 * for somebody who writes every day, up to SESSION_KEEP_MS for somebody who only reads. The text of what was
 * read is kept apart (PqStore.putPlain), until the message is deleted (forgetPqTexts).
 *
 * Compatibility: a first session is only started when every installation of every member has published a
 * prekey, so an app that does not know these types never receives an envelope it would show as raw text.
 * Devices that join later show "not available on this device" until they publish theirs.
 *
 * Two pages on one device: the state has a revision, and a page that would save over another's change
 * starts again from it (StaleStateError), so no two pages ever seal with the same key.
 *
 * Persistence order on send: encrypt, save the advanced chain, THEN return the envelope to be sent. A crash
 * after saving loses nothing; a failed save throws and nothing is sent, so an index is never used twice. A
 * prekey or a session is kept as `pending` until the caller says that it left (posted()), and given again
 * until then: a session that nobody received would make every message after it unreadable.
 *
 * Version 2 (26 Dec 2026, docs/ADR/011-una-sesion-un-aparato.md). Version 1 never left the tests.
 */
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { utf8ToBytes } from '@noble/hashes/utils';
import {
  ENVELOPE_TYPE,
  MAX_ENVELOPE_BYTES,
  ReceivingChain,
  SendingChain,
  deriveConversationKey,
  initialChainKey,
  parseEnvelope,
  type AdContext,
  type ChainSnapshot,
  type ReceivingSnapshot,
} from './envelope';
import { XWING_SIZES, type XWing } from './xwing';

export const PREKEY_TYPE = 'hl.pq_prekey';
export const SESSION_TYPE = 'hl.pq_session';
export const PREKEY_TTL_MS = 7 * 24 * 3600_000;
/** A prekey is renewed when less than this is left. */
export const PREKEY_RENEW_MS = 24 * 3600_000;
/** An own seed that was replaced is kept for these many days on which the device is used: a phone that is off reads nothing. */
export const OLD_SEED_DAYS = 7;
/** A device that has been off is still written to with its last prekey: it keeps the seed. */
export const PREKEY_LATE_MS = 90 * 24 * 3600_000;
/** Prekeys kept for each person: XMTP allows ten devices. */
const MAX_PREKEYS = 32;
export const SESSION_TTL_MS = 7 * 24 * 3600_000;
/** Most installations a session wraps to (XMTP keeps a few per inbox; two members). */
export const MAX_WRAPS = 32;
/** A prekey that says it lasts longer is not taken: it would never be renewed. The day is for clocks that differ. */
export const PREKEY_MAX_AHEAD_MS = PREKEY_TTL_MS + 24 * 3600_000;
/** Sessions kept to read what is late: longer than the network keeps messages (90 days), and never more than these for each person. */
export const SESSION_KEEP_MS = 100 * 24 * 3600_000;
export const MAX_SESSIONS = 128;
/** Keys of messages that have not arrived, kept for each person: nobody can fill the device with gaps. */
export const MAX_SKIPPED = 3000;
/** From one day of use to the next, at least. */
const USE_DAY_MS = 20 * 3600_000;

const ID = /^[A-Za-z0-9_-]{8,128}$/;
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const WRAP_BOX_BYTES = 32 + 16;

// ── bytes ────────────────────────────────────────────────────────────────────

function lp(s: string): Uint8Array {
  const b = utf8ToBytes(s);
  const out = new Uint8Array(4 + b.length);
  new DataView(out.buffer).setUint32(0, b.length);
  out.set(b, 4);
  return out;
}
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return globalThis.btoa(s);
}
function fromB64(s: string): Uint8Array {
  const bin = globalThis.atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function b64Len(s: unknown, n: number): Uint8Array | null {
  if (typeof s !== 'string' || !BASE64.test(s)) return null;
  const b = fromB64(s);
  return b.length === n ? b : null;
}
function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}
function randomEpoch(): number {
  const b = randomBytes(6);
  let v = 0;
  for (const x of b) v = v * 256 + x;
  return v === 0 ? 1 : v;
}
async function aesGcm(mode: 'encrypt' | 'decrypt', key: Uint8Array, iv: Uint8Array, data: Uint8Array, ad: Uint8Array): Promise<Uint8Array> {
  const k = await globalThis.crypto.subtle.importKey('raw', key, { name: 'AES-GCM' }, false, [mode]);
  return new Uint8Array(await globalThis.crypto.subtle[mode]({ name: 'AES-GCM', iv, additionalData: ad, tagLength: 128 }, k, data));
}
const norm = (id: string) => id.toLowerCase().replace(/^0x/, '');

/** JSON.parse that refuses prototype keys and non-objects. */
function parseObject(content: unknown, type: string, maxBytes: number): Record<string, unknown> | null {
  if (typeof content !== 'string' || content.length > maxBytes || !content.startsWith(`{"type":"${type}"`)) return null;
  let bad = false;
  let o: unknown;
  try {
    o = JSON.parse(content, (k, v) => {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') bad = true;
      return v;
    });
  } catch {
    return null;
  }
  if (bad || !o || typeof o !== 'object' || Array.isArray(o)) return null;
  return o as Record<string, unknown>;
}

// ── wire formats ─────────────────────────────────────────────────────────────

export interface Prekey {
  type: typeof PREKEY_TYPE;
  version: 1;
  from: string;
  pk: string;
  expires: number;
}

export function parsePrekey(content: unknown): Prekey | null {
  const o = parseObject(content, PREKEY_TYPE, 4096);
  if (!o || Object.keys(o).sort().join(',') !== 'expires,from,pk,type,version') return null;
  if (o.version !== 1 || typeof o.from !== 'string' || !ID.test(o.from)) return null;
  if (!Number.isSafeInteger(o.expires) || (o.expires as number) <= 0) return null;
  if (!b64Len(o.pk, XWING_SIZES.publicKey)) return null;
  return { type: PREKEY_TYPE, version: 1, from: o.from, pk: o.pk as string, expires: o.expires as number };
}

export interface Wrap {
  to: string;
  ct: string;
  box: string;
}

export interface SessionMessage {
  type: typeof SESSION_TYPE;
  version: 2;
  from: string;
  epoch: number;
  check: string;
  wraps: Wrap[];
}

export function parseSession(content: unknown): SessionMessage | null {
  const o = parseObject(content, SESSION_TYPE, 96 * 1024);
  if (!o || Object.keys(o).sort().join(',') !== 'check,epoch,from,type,version,wraps') return null;
  if (o.version !== 2 || !b64Len(o.check, 32) || typeof o.from !== 'string' || !ID.test(o.from)) return null;
  if (!Number.isSafeInteger(o.epoch) || (o.epoch as number) <= 0) return null;
  if (!Array.isArray(o.wraps) || o.wraps.length === 0 || o.wraps.length > MAX_WRAPS) return null;
  const seen = new Set<string>();
  const wraps: Wrap[] = [];
  for (const w of o.wraps as unknown[]) {
    if (!w || typeof w !== 'object' || Array.isArray(w)) return null;
    const r = w as Record<string, unknown>;
    if (Object.keys(r).sort().join(',') !== 'box,ct,to') return null;
    if (typeof r.to !== 'string' || !ID.test(r.to) || seen.has(norm(r.to))) return null;
    if (!b64Len(r.ct, XWING_SIZES.cipherText) || !b64Len(r.box, WRAP_BOX_BYTES)) return null;
    seen.add(norm(r.to));
    wraps.push({ to: r.to, ct: r.ct as string, box: r.box as string });
  }
  return { type: SESSION_TYPE, version: 2, from: o.from, epoch: o.epoch as number, check: o.check as string, wraps };
}

/** True for every message of this layer: the chat never shows these as text. */
export function isPqMessage(content: unknown): boolean {
  if (typeof content !== 'string') return false;
  const s = content.trimStart();
  return s.startsWith(`{"type":"${ENVELOPE_TYPE}"`) || s.startsWith(`{"type":"${PREKEY_TYPE}"`) || s.startsWith(`{"type":"${SESSION_TYPE}"`);
}

/** Cache key for a sealed envelope, so this device reads its own message even before XMTP gives it an id. */
export function envelopeCacheKey(content: string): string {
  const h = sha256(utf8ToBytes(content));
  let hex = '';
  for (let i = 0; i < 16; i++) hex += h[i].toString(16).padStart(2, '0');
  return `env:${hex}`;
}

/** The inbox is the one MLS says that sent it: the same message sent again by somebody else gives other keys. */
function transcriptHash(conversation: string, inbox: string, m: Pick<SessionMessage, 'from' | 'epoch' | 'check' | 'wraps'>): Uint8Array {
  const parts: Uint8Array[] = [lp('hl.pq.session.v2'), lp(conversation), lp(norm(inbox)), lp(norm(m.from)), lp(String(m.epoch)), lp(m.check)];
  for (const w of [...m.wraps].sort((a, b) => (norm(a.to) < norm(b.to) ? -1 : 1))) parts.push(lp(norm(w.to)), lp(w.ct), lp(w.box));
  return sha256(concat(...parts));
}

/** AES-GCM opens one text with one key and another with another. With this, a session has one secret for everybody. */
const checkOf = (S: Uint8Array): string => toB64(hkdf(sha256, S, undefined, utf8ToBytes('hl.pq.check'), 32));

function wrapKey(ss: Uint8Array, conversation: string, inbox: string, from: string, to: string, epoch: number): { key: Uint8Array; iv: Uint8Array; ad: Uint8Array } {
  const ad = concat(lp('hl.pq.wrap.v2'), lp(conversation), lp(norm(inbox)), lp(norm(from)), lp(norm(to)), lp(String(epoch)));
  const m = hkdf(sha256, ss, sha256(utf8ToBytes(conversation)), ad, 44);
  return { key: m.slice(0, 32), iv: m.slice(32, 44), ad };
}

// ── state ────────────────────────────────────────────────────────────────────

export interface PqState {
  v: 2;
  /** Of this row, and the one it replaces: rev - 1 (StaleStateError). */
  rev: number;
  enabled: boolean;
  /** The installation this was made for, and the ones this browser had before. */
  me: string;
  wasMe: string[];
  own: { seed: string; pk: string; expires: number } | null;
  oldSeeds: Array<{ seed: string; expires: number; days: number }>;
  /** By `inbox|installation`. */
  prekeys: Record<string, { pk: string; expires: number }>;
  /** By `epoch:inbox:installation:check`: who made it and which secret. `covers`: the installations it was wrapped to. */
  sessions: Record<string, { at: number; covers: string[] }>;
  send: { epoch: number; check: string; chain: ChainSnapshot } | null;
  /** This device has sealed here since the person turned it on: from then on nothing goes out in clear, whatever is missing. */
  started: boolean;
  /** By the same name as the session. */
  recv: Record<string, ReceivingSnapshot>;
  /** True once the peer has used the layer: a plain message after that is marked. */
  peerUsedPq: boolean;
  /** Since when (the time XMTP gives the message): what they wrote before that was not a step back. */
  peerSince?: number;
  /** When the last day of use began. */
  lastAt: number;
  /** Made here and not known to have left yet. */
  pending: { prekey?: string; session?: string };
}

export const emptyState = (): PqState => ({ v: 2, rev: 0, enabled: false, me: '', wasMe: [], own: null, oldSeeds: [], prekeys: {}, sessions: {}, send: null, started: false, recv: {}, peerUsedPq: false, lastAt: 0, pending: {} });

/** The state was changed by another page since it was read. Nothing was saved. */
export class StaleStateError extends Error {
  constructor() { super('pq-session: the state changed in another page.'); this.name = 'StaleStateError'; }
}

export interface PqStore {
  load(conversation: string): Promise<PqState | null>;
  /** Must throw StaleStateError, and keep what is there, unless what is there has revision `state.rev - 1`. */
  save(conversation: string, state: PqState): Promise<void>;
  getPlain(conversation: string, messageId: string): Promise<string | null>;
  putPlain(conversation: string, messageId: string, text: string): Promise<void>;
  /** The text of an own envelope, once it is kept under the message's id. */
  dropPlain?(conversation: string, messageId: string): Promise<void>;
}

export interface PqDeps {
  xwing: XWing;
  store: PqStore;
  selfInboxId: string;
  selfInstallationId: string;
  /** Inbox ids of the conversation's members, self included. */
  members(): Promise<string[]>;
  /** The installations XMTP lists for an inbox. Empty or an error: not known. */
  installationsOf(inboxId: string): Promise<string[]>;
  now?(): number;
}

export type Incoming =
  | { kind: 'text'; text: string; pq: true }
  | { kind: 'plain'; text: string; warn: boolean }
  | { kind: 'control' }
  | { kind: 'unavailable'; reason: string };

export type PqStatus =
  | { state: 'off' }
  /** `sealed`: it was on already, so messages wait instead of going out in clear. */
  | { state: 'waiting'; missing: number; sealed?: true }
  | { state: 'active'; epoch: number };

/** A chain nobody has read from yet. */
function firstLink(kPq: Uint8Array, installation: string): ReceivingSnapshot {
  const ck = initialChainKey(kPq, installation);
  const snap = { ck: toB64(ck), next: 0, skipped: [] };
  ck.fill(0);
  return snap;
}

// ── conversation ─────────────────────────────────────────────────────────────

/** One conversation's layer. Calls are serialised: state changes never interleave. */
export class PqConversation {
  private state: PqState | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly now: () => number;

  constructor(private readonly conversation: string, private readonly deps: PqDeps) {
    if (!conversation || conversation.length > 256) throw new Error('pq-session: invalid conversation id.');
    if (!ID.test(deps.selfInstallationId)) throw new Error('pq-session: invalid installation id.');
    this.now = deps.now ?? Date.now;
  }

  /** One at a time. When another page got there first, its state is read and the task starts again: nothing had left. */
  private serial<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      for (let tries = 0; ; tries++) {
        try { return await task(); } catch (e) {
          if (!(e instanceof StaleStateError) || tries >= 5) throw e;
          this.state = null;
        }
      }
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async st(): Promise<PqState> {
    const s = (this.state ??= (await this.deps.store.load(this.conversation)) ?? emptyState());
    const now = this.now();
    const self = norm(this.deps.selfInstallationId);
    if (s.me !== self) {
      // This browser is another device now (its messages were started again): it says so, with a key of its own.
      if (s.me) s.wasMe = [...s.wasMe.filter((i) => i !== self), s.me].slice(-10);
      if (s.own) s.oldSeeds.push({ seed: s.own.seed, expires: s.own.expires, days: 0 });
      Object.assign(s, { me: self, own: null, send: null, pending: {} });
    }
    if (now - s.lastAt >= USE_DAY_MS) {
      s.lastAt = now;
      for (const o of s.oldSeeds) o.days++;
      // Counted in days of use: a phone that was off for weeks still has to read what was sealed to it. Past what
      // the network keeps, nothing more can arrive.
      s.oldSeeds = s.oldSeeds.filter((o) => (o.days <= OLD_SEED_DAYS || o.expires > now) && o.expires + SESSION_KEEP_MS > now);
      if (s.enabled) await this.save().catch((e) => { if (e instanceof StaleStateError) throw e; });
    }
    return s;
  }

  private peerIsOn(s: PqState, m: { senderInboxId: string; sentAt?: number }): void {
    if (norm(m.senderInboxId) === norm(this.deps.selfInboxId)) return;
    s.peerSince = Math.min(s.peerSince ?? Infinity, m.sentAt ?? this.now());
    s.peerUsedPq = true;
  }

  private keyOf(S: Uint8Array, th: Uint8Array): Uint8Array {
    const k = deriveConversationKey(S, th);
    S.fill(0);
    return k;
  }

  private async save(): Promise<void> {
    const s = this.state!;
    await this.deps.store.save(this.conversation, { ...s, rev: s.rev + 1 });
    s.rev++;
  }

  private ctx(of: { epoch: number; check: string }): AdContext {
    return { conversation: this.conversation, epoch: of.epoch, check: of.check };
  }

  private sessionName(of: { epoch: number; check: string }, inbox: string, from: string): string {
    return `${of.epoch}:${norm(inbox)}:${norm(from)}:${of.check}`;
  }

  private mySession(of: { epoch: number; check: string }): string {
    return this.sessionName(of, this.deps.selfInboxId, this.deps.selfInstallationId);
  }

  /** Every installation of every member, by inbox, as XMTP lists them. Null when somebody's list is not known:
   *  going on without it would make a session that leaves that person out. */
  private async roster(): Promise<Array<{ inbox: string; installation: string }> | null> {
    const out: Array<{ inbox: string; installation: string }> = [];
    for (const inbox of await this.deps.members()) {
      const list = await this.deps.installationsOf(inbox).catch(() => [] as string[]);
      if (list.length === 0) return null;
      for (const installation of list) out.push({ inbox, installation: norm(installation) });
    }
    return out;
  }

  /**
   * Turns the layer on for this conversation and returns the prekey to post, or null when the
   * current one is still fresh. Call it on enable and periodically (renewal).
   */
  prekey(): Promise<string | null> {
    return this.serial(async () => {
      const s = await this.st();
      const now = this.now();
      if (s.enabled && s.own && s.own.expires - now > PREKEY_RENEW_MS) return s.pending.prekey ?? null;
      if (s.own) s.oldSeeds.push({ seed: s.own.seed, expires: s.own.expires, days: 0 });
      const seed = randomBytes(32);
      const { publicKey } = this.deps.xwing.keygen(seed);
      const expires = now + PREKEY_TTL_MS;
      s.own = { seed: toB64(seed), pk: toB64(publicKey), expires };
      seed.fill(0);
      s.enabled = true;
      const msg: Prekey = { type: PREKEY_TYPE, version: 1, from: this.deps.selfInstallationId, pk: s.own.pk, expires };
      const out = JSON.stringify(msg);
      s.pending = { ...s.pending, prekey: out };
      await this.save();
      return out;
    });
  }

  /** The caller put this prekey or session in the conversation: it is not given again. */
  posted(content: string): Promise<void> {
    return this.serial(async () => {
      if (this.forgetPending(await this.st(), content)) await this.save();
    });
  }

  private forgetPending(s: PqState, content: string): boolean {
    if (s.pending.prekey === content) delete s.pending.prekey;
    else if (s.pending.session === content) delete s.pending.session;
    else return false;
    return true;
  }

  /** Turns the layer off for sending. Existing sessions stay so history still reads. */
  disable(): Promise<void> {
    return this.serial(async () => {
      const s = await this.st();
      s.enabled = false;
      s.started = false;
      s.send = null;
      s.pending = {};
      await this.save();
    });
  }

  status(): Promise<PqStatus> {
    return this.serial(async () => {
      const s = await this.st();
      if (!s.enabled) return { state: 'off' };
      const missing = (await this.uncovered(s)).missing.length;
      if (s.send && missing === 0) return { state: 'active', epoch: s.send.epoch };
      return s.started ? { state: 'waiting', missing, sealed: true } : { state: 'waiting', missing };
    });
  }

  /** Who a session made now would be for, who has published no prekey, and whether the one in use will not do. */
  private async uncovered(s: PqState): Promise<{ missing: string[]; stale: boolean; targets: Array<{ installation: string; pk: string }> }> {
    const now = this.now();
    const self = norm(this.deps.selfInstallationId);
    const roster = await this.roster();
    if (!roster) return { missing: s.send ? [] : ['unknown'], stale: false, targets: [] };
    const missing: string[] = [];
    const targets: Array<{ installation: string; pk: string }> = [];
    for (const r of roster) {
      if (r.installation === self) continue;
      const p = s.prekeys[`${norm(r.inbox)}|${r.installation}`];
      if (!p || p.expires + PREKEY_LATE_MS <= now) missing.push(r.installation);
      else targets.push({ installation: r.installation, pk: p.pk });
    }
    const cur = s.send ? s.sessions[this.mySession(s.send)] : undefined;
    const stale =
      !cur ||
      now - cur.at > SESSION_TTL_MS ||
      targets.some((t) => !cur.covers.includes(t.installation)) ||
      cur.covers.some((c) => !roster.some((r) => r.installation === c));
    return { missing, stale, targets };
  }

  /**
   * A new session to post when one is needed and possible (every installation has a fresh prekey),
   * otherwise null. Call it before sending and after a prekey arrives.
   */
  maybeStartSession(): Promise<string | null> {
    return this.serial(async () => {
      const s = await this.st();
      if (!s.enabled || !s.own) return null;
      const { missing, stale, targets } = await this.uncovered(s);
      // To begin with, everybody. Once it is on, one device that has said nothing does not stop the others from changing keys.
      const wait = !s.started && missing.length > 0;
      // Not a new one: the one in use, if it has not left this device yet.
      if (wait || !stale || targets.length === 0 || targets.length > MAX_WRAPS) return s.pending.session ?? null;
      const S = randomBytes(32);
      const epoch = randomEpoch();
      const from = this.deps.selfInstallationId;
      const wraps: Wrap[] = [];
      for (const t of targets) {
        const { cipherText, sharedSecret } = this.deps.xwing.encapsulate(fromB64(t.pk));
        const w = wrapKey(sharedSecret, this.conversation, this.deps.selfInboxId, from, t.installation, epoch);
        const box = await aesGcm('encrypt', w.key, w.iv, S, w.ad);
        sharedSecret.fill(0);
        w.key.fill(0);
        wraps.push({ to: t.installation, ct: toB64(cipherText), box: toB64(box) });
      }
      const check = checkOf(S);
      const msg: SessionMessage = { type: SESSION_TYPE, version: 2, from, epoch, check, wraps };
      const th = transcriptHash(this.conversation, this.deps.selfInboxId, msg);
      s.sessions[this.mySession({ epoch, check })] = { at: this.now(), covers: targets.map((t) => t.installation) };
      const k = this.keyOf(S, th);
      const chain = new SendingChain(k, from, this.ctx({ epoch, check }));
      k.fill(0);
      s.send = { epoch, check, chain: await chain.snapshot() };
      s.started = true;
      const out = JSON.stringify(msg);
      s.pending = { ...s.pending, session: out };
      this.prune(s, this.deps.selfInboxId);
      await this.save();
      return out;
    });
  }

  /** Whoever is in the conversation can post without end, and all of it is written again with each message: a share for each. */
  private prune(s: PqState, inbox: string): void {
    const now = this.now();
    const mine = s.send ? this.mySession(s.send) : '';
    const theirs = Object.keys(s.sessions).filter((n) => n.split(':')[1] === norm(inbox) && n !== mine).sort((a, b) => s.sessions[b].at - s.sessions[a].at);
    theirs.forEach((n, i) => {
      if (i < MAX_SESSIONS - 1 && now - s.sessions[n].at <= SESSION_KEEP_MS) return;
      delete s.sessions[n];
      delete s.recv[n];
    });
    const keys = theirs.flatMap((n) => (s.recv[n]?.skipped ?? []).map((k) => ({ n, i: k[0], at: k[3] })));
    if (keys.length <= MAX_SKIPPED) return;
    keys.sort((a, b) => b.at - a.at || b.i - a.i);
    const gone = new Set(keys.slice(MAX_SKIPPED).map((k) => `${k.n}#${k.i}`));
    for (const n of theirs) if (s.recv[n]) s.recv[n].skipped = s.recv[n].skipped.filter((k) => !gone.has(`${n}#${k[0]}`));
  }

  /** A key that X-Wing refuses (altered, or of low order) would stop every message to this person. */
  private usable(pk: string): boolean {
    try { this.deps.xwing.encapsulate(fromB64(pk)); return true; } catch { return false; }
  }

  /** The envelope to send in place of `text`. Throws when the layer is not active. */
  seal(text: string): Promise<string> {
    return this.serial(async () => {
      const s = await this.st();
      if (!s.enabled || !s.send) throw new Error('pq-session: no active session in this conversation.');
      const chain = SendingChain.restore(s.send.chain, this.deps.selfInstallationId, this.ctx(s.send));
      const env = await chain.encrypt(utf8ToBytes(text));
      if (env.length > MAX_ENVELOPE_BYTES) throw new Error('pq-session: message too large for the envelope.');
      s.send = { ...s.send, chain: await chain.snapshot() };
      await this.save();
      await this.deps.store.putPlain(this.conversation, envelopeCacheKey(env), text);
      return env;
    });
  }

  /** Remembers the plaintext of a message this installation sent, once XMTP gives it an id. */
  async rememberSent(messageId: string, text: string, envelope?: string): Promise<void> {
    await this.deps.store.putPlain(this.conversation, messageId, text);
    if (envelope) await this.deps.store.dropPlain?.(this.conversation, envelopeCacheKey(envelope));
  }

  /** Whether the person turned the layer on here (sending may still wait for the other devices). */
  enabled(): Promise<boolean> {
    return this.serial(async () => {
      if ((await this.st()).enabled) return true;
      // Another page may have turned it on since: asked again before anything goes out in clear.
      this.state = null;
      return (await this.st()).enabled;
    });
  }

  /** On, and it has already sealed here: if it cannot now, the message waits. */
  mustSeal(): Promise<boolean> {
    return this.serial(async () => {
      const s = await this.st();
      return s.enabled && s.started;
    });
  }

  /** Whether this conversation should send through the layer now. */
  active(): Promise<boolean> {
    return this.serial(async () => {
      const s = await this.st();
      return s.enabled && !!s.send;
    });
  }

  /**
   * Handles one incoming message (also history and this installation's own messages synced back).
   * `senderInboxId` is the inbox MLS authenticated; `id` is the XMTP message id.
   */
  open(m: { id: string; content: unknown; senderInboxId: string; sentAt?: number }): Promise<Incoming> {
    return this.serial(async () => {
      const s = await this.st();
      const content = m.content;
      if (!isPqMessage(content)) {
        const fromPeer = norm(m.senderInboxId) !== norm(this.deps.selfInboxId);
        return { kind: 'plain', text: typeof content === 'string' ? content : '', warn: fromPeer && s.peerUsedPq && (m.sentAt === undefined || m.sentAt > (s.peerSince ?? 0)) };
      }
      const own = norm(m.senderInboxId) === norm(this.deps.selfInboxId);
      let cached = await this.deps.store.getPlain(this.conversation, m.id);
      if (cached === null && own && typeof content === 'string' && parseEnvelope(content)) {
        // By its content only when it is ours: the other person can send our own envelope back, and it is not something they said.
        cached = await this.deps.store.getPlain(this.conversation, envelopeCacheKey(content));
        // From now on under its id, so that deleting the message deletes this.
        if (cached !== null) await this.rememberSent(m.id, cached, content);
      }
      // Deleted on this device: its key is gone too, so it must not come back as a message that cannot be opened.
      if (cached !== null) await this.useUp(s, m.senderInboxId, content);
      if (cached === '') return { kind: 'control' };
      if (cached !== null) return { kind: 'text', text: cached, pq: true };

      const pre = parsePrekey(content);
      if (pre) {
        if (own && norm(pre.from) === norm(this.deps.selfInstallationId)) return { kind: 'control' };
        const name = `${norm(m.senderInboxId)}|${norm(pre.from)}`;
        const cur = s.prekeys[name];
        if (cur && cur.expires >= pre.expires) return { kind: 'control' };
        if (pre.expires > this.now() + PREKEY_MAX_AHEAD_MS || !this.usable(pre.pk)) return { kind: 'control' };
        s.prekeys[name] = { pk: pre.pk, expires: pre.expires };
        const theirs = Object.keys(s.prekeys).filter((k) => k.startsWith(`${norm(m.senderInboxId)}|`)).sort((a, b) => s.prekeys[b].expires - s.prekeys[a].expires);
        for (const k of theirs.slice(MAX_PREKEYS)) delete s.prekeys[k];
        this.peerIsOn(s, m);
        await this.save();
        return { kind: 'control' };
      }

      const ses = parseSession(content);
      if (ses) {
        const name = this.sessionName(ses, m.senderInboxId, ses.from);
        if (s.sessions[name]) return { kind: 'control' };
        const S = await this.unwrap(s, ses, m.senderInboxId);
        if (!S) return { kind: 'control' };
        const k = this.keyOf(S, transcriptHash(this.conversation, m.senderInboxId, ses));
        s.sessions[name] = { at: this.now(), covers: ses.wraps.map((w) => norm(w.to)) };
        s.recv[name] = firstLink(k, ses.from);
        k.fill(0);
        this.prune(s, m.senderInboxId);
        this.peerIsOn(s, m);
        await this.save();
        return { kind: 'control' };
      }

      // A malformed prekey or session is dropped like a valid one: never shown, never used.
      if (typeof content === 'string' && !content.trimStart().startsWith(`{"type":"${ENVELOPE_TYPE}"`)) return { kind: 'control' };
      const env = parseEnvelope(content);
      if (!env) return { kind: 'unavailable', reason: 'malformed' };
      if (own && norm(env.from) === norm(this.deps.selfInstallationId)) return { kind: 'unavailable', reason: 'sent-from-this-device-not-cached' };
      const name = this.sessionName(env, m.senderInboxId, env.from);
      if (!s.recv[name]) {
        // Somebody writing on a session of another person or device is not who they say.
        const known = Object.keys(s.sessions).some((n) => n.startsWith(`${env.epoch}:`));
        return { kind: 'unavailable', reason: known ? 'wrong-sender' : 'no-session' };
      }
      const chain = ReceivingChain.restore(s.recv[name], env.from, this.ctx(env), this.now);
      const r = await chain.decrypt(content);
      if (!r.ok) return { kind: 'unavailable', reason: r.reason };
      const text = new TextDecoder('utf-8', { fatal: false }).decode(r.plaintext);
      r.plaintext.fill(0);
      // The text first: its key is gone once the chain is saved, and a cut in between would lose the message.
      await this.deps.store.putPlain(this.conversation, m.id, text);
      s.recv[name] = await chain.snapshot();
      this.prune(s, m.senderInboxId);
      this.peerIsOn(s, m);
      await this.save();
      return { kind: 'text', text, pq: true };
    });
  }

  /** A cut, or another page, came between keeping the text and moving the chain: its key must not stay. */
  private async useUp(s: PqState, inbox: string, content: unknown): Promise<void> {
    const env = parseEnvelope(content);
    const name = env ? this.sessionName(env, inbox, env.from) : '';
    const r = s.recv[name];
    if (!env || !r || (env.i < r.next && !r.skipped.some((k) => k[0] === env.i))) return;
    const chain = ReceivingChain.restore(r, env.from, this.ctx(env), this.now);
    if (!(await chain.decrypt(content)).ok) return;
    s.recv[name] = await chain.snapshot();
    await this.save();
  }

  /** The secret of a session, from the wrap for this device (or for the one this browser was before). */
  private async unwrap(s: PqState, ses: SessionMessage, inbox: string): Promise<Uint8Array | null> {
    const me = [norm(this.deps.selfInstallationId), ...s.wasMe];
    const seeds = [s.own?.seed, ...s.oldSeeds.map((o) => o.seed)].filter((x): x is string => !!x);
    for (const w of ses.wraps.filter((x) => me.includes(norm(x.to)))) {
      for (const seedB64 of seeds) {
        const seed = fromB64(seedB64);
        const ss = this.deps.xwing.decapsulate(fromB64(w.ct), seed);
        seed.fill(0);
        const k = wrapKey(ss, this.conversation, inbox, ses.from, w.to, ses.epoch);
        ss.fill(0);
        try {
          const S = await aesGcm('decrypt', k.key, k.iv, fromB64(w.box), k.ad);
          // Not the one the others were told of: somebody wants this device to read something else.
          return S.length === 32 && checkOf(S) === ses.check ? S : null;
        } catch {
          // Not this seed: X-Wing decapsulation never fails, the box tells.
        } finally {
          k.key.fill(0);
        }
      }
    }
    return null;
  }
}

/** Words for a message this device cannot read; never the envelope itself. */
export function unavailableText(reason: string): string {
  if (reason === 'no-session') return 'Post-quantum message not available on this device.';
  if (reason === 'wrong-sender') return 'A post-quantum message failed its sender check and is hidden.';
  return 'This post-quantum message could not be opened.';
}
