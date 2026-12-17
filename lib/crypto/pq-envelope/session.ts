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
 *   hl.pq_session  {"type","version","from","epoch","wraps"}  a fresh 32-byte secret S, wrapped for
 *                  every installation of every member (X-Wing ct + AES-GCM box of S)
 *   hl.pq          envelope.ts                                one message under the session's chains
 *
 *   K_pq = deriveConversationKey(S, transcriptHash(session message)); each sending installation has
 *   its own chain (envelope.ts). Sessions rotate every SESSION_TTL_MS and whenever an installation
 *   appears that the current one does not cover.
 *
 * Authentication: MLS authenticates the sending inbox. The installation an envelope, prekey or
 * session claims (`from`) must be one of that inbox's installations according to XMTP itself
 * (deps.installationsOf), so a member cannot speak as another member's device, even though both
 * hold K_pq.
 *
 * Compatibility: a session is only started when every installation of every member has published
 * a prekey, so an installation that does not know these types never receives an envelope it would
 * show as raw text. Newer installations that join later show "not available on this device".
 *
 * Persistence order on send: encrypt, save the advanced chain, THEN return the envelope to be sent.
 * A crash after saving loses nothing; a failed save throws and nothing is sent, so an index is never
 * used twice.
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
/** Old own seeds are kept this long after they expire, for sessions that arrive late. */
export const OLD_SEED_GRACE_MS = 7 * 24 * 3600_000;
export const SESSION_TTL_MS = 7 * 24 * 3600_000;
/** Most installations a session wraps to (XMTP keeps a few per inbox; two members). */
export const MAX_WRAPS = 32;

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
  version: 1;
  from: string;
  epoch: number;
  wraps: Wrap[];
}

export function parseSession(content: unknown): SessionMessage | null {
  const o = parseObject(content, SESSION_TYPE, 96 * 1024);
  if (!o || Object.keys(o).sort().join(',') !== 'epoch,from,type,version,wraps') return null;
  if (o.version !== 1 || typeof o.from !== 'string' || !ID.test(o.from)) return null;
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
  return { type: SESSION_TYPE, version: 1, from: o.from, epoch: o.epoch as number, wraps };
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

function transcriptHash(conversation: string, m: Pick<SessionMessage, 'from' | 'epoch' | 'wraps'>): Uint8Array {
  const parts: Uint8Array[] = [lp('hl.pq.session.v1'), lp(conversation), lp(norm(m.from)), lp(String(m.epoch))];
  for (const w of [...m.wraps].sort((a, b) => (norm(a.to) < norm(b.to) ? -1 : 1))) parts.push(lp(norm(w.to)), lp(w.ct), lp(w.box));
  return sha256(concat(...parts));
}

function wrapKey(ss: Uint8Array, conversation: string, from: string, to: string, epoch: number): { key: Uint8Array; iv: Uint8Array; ad: Uint8Array } {
  const ad = concat(lp('hl.pq.wrap.v1'), lp(conversation), lp(norm(from)), lp(norm(to)), lp(String(epoch)));
  const m = hkdf(sha256, ss, sha256(utf8ToBytes(conversation)), ad, 44);
  return { key: m.slice(0, 32), iv: m.slice(32, 44), ad };
}

// ── state ────────────────────────────────────────────────────────────────────

export interface PqState {
  v: 1;
  enabled: boolean;
  own: { seed: string; pk: string; expires: number } | null;
  oldSeeds: Array<{ seed: string; expires: number }>;
  /** Remote prekeys: installation → inbox, public key, expiry. */
  prekeys: Record<string, { inbox: string; pk: string; expires: number }>;
  sessions: Record<string, { s: string; th: string; from: string; inbox: string; at: number; covers: string[] }>;
  send: { epoch: number; chain: ChainSnapshot } | null;
  recv: Record<string, ReceivingSnapshot>;
  /** True once the peer has used the layer: a plain message after that is shown with a warning. */
  peerUsedPq: boolean;
}

export const emptyState = (): PqState => ({ v: 1, enabled: false, own: null, oldSeeds: [], prekeys: {}, sessions: {}, send: null, recv: {}, peerUsedPq: false });

export interface PqStore {
  load(conversation: string): Promise<PqState | null>;
  save(conversation: string, state: PqState): Promise<void>;
  getPlain(conversation: string, messageId: string): Promise<string | null>;
  putPlain(conversation: string, messageId: string, text: string): Promise<void>;
}

export interface PqDeps {
  xwing: XWing;
  store: PqStore;
  selfInboxId: string;
  selfInstallationId: string;
  /** Inbox ids of the conversation's members, self included. */
  members(): Promise<string[]>;
  /** The installations XMTP lists for an inbox (authoritative). */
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
  | { state: 'waiting'; missing: number }
  | { state: 'active'; epoch: number };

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

  private serial<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async st(): Promise<PqState> {
    if (!this.state) this.state = (await this.deps.store.load(this.conversation)) ?? emptyState();
    return this.state;
  }

  private save(): Promise<void> {
    return this.deps.store.save(this.conversation, this.state!);
  }

  private ctx(epoch: number): AdContext {
    return { conversation: this.conversation, epoch };
  }

  private async belongs(inbox: string, installation: string): Promise<boolean> {
    const list = await this.deps.installationsOf(inbox).catch(() => [] as string[]);
    return list.some((i) => norm(i) === norm(installation));
  }

  /** Every installation of every member, by inbox, as XMTP lists them. */
  private async roster(): Promise<Array<{ inbox: string; installation: string }>> {
    const out: Array<{ inbox: string; installation: string }> = [];
    for (const inbox of await this.deps.members()) {
      for (const installation of await this.deps.installationsOf(inbox)) out.push({ inbox, installation: norm(installation) });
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
      if (s.enabled && s.own && s.own.expires - now > PREKEY_RENEW_MS) return null;
      if (s.own) s.oldSeeds.push({ seed: s.own.seed, expires: s.own.expires });
      s.oldSeeds = s.oldSeeds.filter((o) => o.expires + OLD_SEED_GRACE_MS > now);
      const seed = randomBytes(32);
      const { publicKey } = this.deps.xwing.keygen(seed);
      const expires = now + PREKEY_TTL_MS;
      s.own = { seed: toB64(seed), pk: toB64(publicKey), expires };
      seed.fill(0);
      s.enabled = true;
      await this.save();
      const msg: Prekey = { type: PREKEY_TYPE, version: 1, from: this.deps.selfInstallationId, pk: s.own.pk, expires };
      return JSON.stringify(msg);
    });
  }

  /** Turns the layer off for sending. Existing sessions stay so history still reads. */
  disable(): Promise<void> {
    return this.serial(async () => {
      const s = await this.st();
      s.enabled = false;
      s.send = null;
      await this.save();
    });
  }

  status(): Promise<PqStatus> {
    return this.serial(async () => {
      const s = await this.st();
      if (!s.enabled) return { state: 'off' };
      const missing = (await this.uncovered(s)).missing.length;
      if (s.send && missing === 0) return { state: 'active', epoch: s.send.epoch };
      return { state: 'waiting', missing };
    });
  }

  /** Installations with no usable prekey, and whether the current session covers everyone. */
  private async uncovered(s: PqState): Promise<{ missing: string[]; stale: boolean; targets: Array<{ installation: string; pk: string }> }> {
    const now = this.now();
    const self = norm(this.deps.selfInstallationId);
    const roster = await this.roster();
    const missing: string[] = [];
    const targets: Array<{ installation: string; pk: string }> = [];
    for (const r of roster) {
      if (r.installation === self) continue;
      const p = s.prekeys[r.installation];
      if (!p || norm(p.inbox) !== norm(r.inbox) || p.expires <= now) missing.push(r.installation);
      else targets.push({ installation: r.installation, pk: p.pk });
    }
    const cur = s.send ? s.sessions[String(s.send.epoch)] : undefined;
    const stale =
      !cur || now - cur.at > SESSION_TTL_MS || roster.some((r) => r.installation !== self && !cur.covers.includes(r.installation));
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
      if (missing.length > 0 || !stale || targets.length === 0) return null;
      if (targets.length > MAX_WRAPS) return null;
      const S = randomBytes(32);
      const epoch = randomEpoch();
      const from = this.deps.selfInstallationId;
      const wraps: Wrap[] = [];
      for (const t of targets) {
        const { cipherText, sharedSecret } = this.deps.xwing.encapsulate(fromB64(t.pk));
        const w = wrapKey(sharedSecret, this.conversation, from, t.installation, epoch);
        const box = await aesGcm('encrypt', w.key, w.iv, S, w.ad);
        sharedSecret.fill(0);
        w.key.fill(0);
        wraps.push({ to: t.installation, ct: toB64(cipherText), box: toB64(box) });
      }
      const msg: SessionMessage = { type: SESSION_TYPE, version: 1, from, epoch, wraps };
      const th = transcriptHash(this.conversation, msg);
      s.sessions[String(epoch)] = { s: toB64(S), th: toB64(th), from: norm(from), inbox: norm(this.deps.selfInboxId), at: this.now(), covers: targets.map((t) => t.installation) };
      const k = deriveConversationKey(S, th);
      const chain = new SendingChain(k, from, this.ctx(epoch));
      k.fill(0);
      S.fill(0);
      s.send = { epoch, chain: await chain.snapshot() };
      await this.save();
      return JSON.stringify(msg);
    });
  }

  /** The envelope to send in place of `text`. Throws when the layer is not active. */
  seal(text: string): Promise<string> {
    return this.serial(async () => {
      const s = await this.st();
      if (!s.enabled || !s.send) throw new Error('pq-session: no active session in this conversation.');
      const sess = s.sessions[String(s.send.epoch)];
      if (!sess) throw new Error('pq-session: the sending session is missing.');
      const chain = SendingChain.restore(s.send.chain, this.deps.selfInstallationId, this.ctx(s.send.epoch));
      const env = await chain.encrypt(utf8ToBytes(text));
      if (env.length > MAX_ENVELOPE_BYTES) throw new Error('pq-session: message too large for the envelope.');
      s.send = { epoch: s.send.epoch, chain: await chain.snapshot() };
      await this.save();
      await this.deps.store.putPlain(this.conversation, envelopeCacheKey(env), text);
      return env;
    });
  }

  /** Remembers the plaintext of a message this installation sent, once XMTP gives it an id. */
  rememberSent(messageId: string, text: string): Promise<void> {
    return this.deps.store.putPlain(this.conversation, messageId, text);
  }

  /** Whether the person turned the layer on here (sending may still wait for the other devices). */
  enabled(): Promise<boolean> {
    return this.serial(async () => (await this.st()).enabled);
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
  open(m: { id: string; content: unknown; senderInboxId: string }): Promise<Incoming> {
    return this.serial(async () => {
      const s = await this.st();
      const content = m.content;
      if (!isPqMessage(content)) {
        const fromPeer = norm(m.senderInboxId) !== norm(this.deps.selfInboxId);
        return { kind: 'plain', text: typeof content === 'string' ? content : '', warn: fromPeer && s.peerUsedPq };
      }
      const cached =
        (await this.deps.store.getPlain(this.conversation, m.id)) ??
        (typeof content === 'string' && parseEnvelope(content) ? await this.deps.store.getPlain(this.conversation, envelopeCacheKey(content)) : null);
      if (cached !== null) return { kind: 'text', text: cached, pq: true };

      const pre = parsePrekey(content);
      if (pre) {
        if (norm(pre.from) === norm(this.deps.selfInstallationId)) return { kind: 'control' };
        if (!(await this.belongs(m.senderInboxId, pre.from))) return { kind: 'control' };
        const cur = s.prekeys[norm(pre.from)];
        if (!cur || cur.expires < pre.expires) s.prekeys[norm(pre.from)] = { inbox: norm(m.senderInboxId), pk: pre.pk, expires: pre.expires };
        if (norm(m.senderInboxId) !== norm(this.deps.selfInboxId)) s.peerUsedPq = true;
        await this.save();
        return { kind: 'control' };
      }

      const ses = parseSession(content);
      if (ses) {
        if (s.sessions[String(ses.epoch)]) return { kind: 'control' };
        if (!(await this.belongs(m.senderInboxId, ses.from))) return { kind: 'control' };
        const mine = ses.wraps.find((w) => norm(w.to) === norm(this.deps.selfInstallationId));
        if (!mine) return { kind: 'control' };
        const S = await this.unwrap(s, ses, mine);
        if (!S) return { kind: 'control' };
        const th = transcriptHash(this.conversation, ses);
        s.sessions[String(ses.epoch)] = {
          s: toB64(S),
          th: toB64(th),
          from: norm(ses.from),
          inbox: norm(m.senderInboxId),
          at: this.now(),
          covers: [norm(ses.from), ...ses.wraps.map((w) => norm(w.to))],
        };
        S.fill(0);
        if (norm(m.senderInboxId) !== norm(this.deps.selfInboxId)) s.peerUsedPq = true;
        // Send on the newest session we can read when we have none, so both sides converge.
        if (s.enabled && !s.send) {
          const k = this.key(s, ses.epoch)!;
          const chain = new SendingChain(k, this.deps.selfInstallationId, this.ctx(ses.epoch));
          k.fill(0);
          s.send = { epoch: ses.epoch, chain: await chain.snapshot() };
        }
        await this.save();
        return { kind: 'control' };
      }

      // A malformed prekey or session is dropped like a valid one: never shown, never used.
      if (typeof content === 'string' && !content.trimStart().startsWith(`{"type":"${ENVELOPE_TYPE}"`)) return { kind: 'control' };
      const env = parseEnvelope(content);
      if (!env) return { kind: 'unavailable', reason: 'malformed' };
      if (norm(env.from) === norm(this.deps.selfInstallationId)) return { kind: 'unavailable', reason: 'sent-from-this-device-not-cached' };
      if (!(await this.belongs(m.senderInboxId, env.from))) return { kind: 'unavailable', reason: 'wrong-sender' };
      const sess = s.sessions[String(env.epoch)];
      if (!sess) return { kind: 'unavailable', reason: 'no-session' };
      const rk = `${env.epoch}:${norm(env.from)}`;
      let chain: ReceivingChain;
      if (s.recv[rk]) chain = ReceivingChain.restore(s.recv[rk], env.from, this.ctx(env.epoch), this.now);
      else {
        const k = this.key(s, env.epoch)!;
        chain = new ReceivingChain(k, env.from, this.ctx(env.epoch), this.now);
        k.fill(0);
      }
      const r = await chain.decrypt(content);
      if (!r.ok) return { kind: 'unavailable', reason: r.reason };
      const text = new TextDecoder('utf-8', { fatal: false }).decode(r.plaintext);
      r.plaintext.fill(0);
      s.recv[rk] = await chain.snapshot();
      if (norm(m.senderInboxId) !== norm(this.deps.selfInboxId)) s.peerUsedPq = true;
      await this.save();
      await this.deps.store.putPlain(this.conversation, m.id, text);
      return { kind: 'text', text, pq: true };
    });
  }

  private key(s: PqState, epoch: number): Uint8Array | null {
    const sess = s.sessions[String(epoch)];
    if (!sess) return null;
    const S = fromB64(sess.s);
    const k = deriveConversationKey(S, fromB64(sess.th));
    S.fill(0);
    return k;
  }

  private async unwrap(s: PqState, ses: SessionMessage, w: Wrap): Promise<Uint8Array | null> {
    const seeds = [s.own?.seed, ...s.oldSeeds.map((o) => o.seed)].filter((x): x is string => !!x);
    const ct = fromB64(w.ct);
    const box = fromB64(w.box);
    for (const seedB64 of seeds) {
      const seed = fromB64(seedB64);
      const ss = this.deps.xwing.decapsulate(ct, seed);
      seed.fill(0);
      const k = wrapKey(ss, this.conversation, ses.from, w.to, ses.epoch);
      ss.fill(0);
      try {
        const S = await aesGcm('decrypt', k.key, k.iv, box, k.ad);
        if (S.length === 32) return S;
      } catch {
        // Not this seed: X-Wing decapsulation never fails, the box tells.
      } finally {
        k.key.fill(0);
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
