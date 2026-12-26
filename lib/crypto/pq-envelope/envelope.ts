/**
 * lib/crypto/pq-envelope/envelope.ts: a post-quantum layer over the content of a DM, inside MLS
 * (PROMPT_PAGOS_SOLVENCIA_Y_POSTCUANTICO D.3; 17 Dec 2026).
 *
 * STATUS (26 Dec 2026): wired to the chat (lib/xmtp/pq-bridge.ts) behind NEXT_PUBLIC_PQ_DM, which is off, so
 * no message is sealed with it yet. session.ts builds conversations on top of this file (ADR 011). No external
 * review is sought (ADR 007). test/unit/crypto/pq-envelope.test.ts keeps the list of who may import this folder.
 *
 * Keys
 *   K_pq   = HKDF-SHA256(ikm = ss || mlsSecret?, salt = transcriptHash, info = "hl.pq.v1")
 *            ss from X-Wing; mlsSecret is an MLS exporter secret of the epoch when the XMTP SDK
 *            exposes one (then an attacker must break both); without it, K_pq comes from ss alone
 *            and the layer is still inside MLS, so it is never weaker than today.
 *   CK_0   = HKDF(K_pq, info = "hl.pq.chain" || len || installationId), one chain per sending
 *            installation: a person writing from a phone and a laptop at once never reuses a key.
 *   message i:  (key, iv) = HKDF(CK_i, info = "hl.pq.msg", 44 bytes); CK_{i+1} = HKDF(CK_i, "hl.pq.next")
 *   Each key encrypts exactly one message (AES-256-GCM, WebCrypto), and is wiped after use.
 *
 * Wiring rule (for whoever connects this): the chain is chosen by the installation that XMTP/MLS
 * authenticated as the sender, never by the envelope's own `from` field, and `from` must equal it.
 * Anyone in the conversation can make the receiver derive up to MAX_SKIP keys with a forged
 * envelope before authentication fails (no state changes); only conversation members can send.
 *
 * Receiving
 *   Out of order: up to MAX_SKIP skipped keys per chain, kept at most MAX_SKIP_AGE_MS. Further
 *   ahead than MAX_SKIP is refused, so a huge counter cannot burn CPU or memory. A message is
 *   accepted once; a replay is refused. A message that fails to decrypt changes no state.
 */
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { utf8ToBytes } from '@noble/hashes/utils';

export const ENVELOPE_TYPE = 'hl.pq';
export const MAX_SKIP = 1000;
/** As long as the network can still deliver what was skipped (90 days): the end of a long chat loads first. */
export const MAX_SKIP_AGE_MS = 100 * 24 * 3600_000;
/** Largest envelope read: the chat's own content limit plus base64 and framing. */
export const MAX_ENVELOPE_BYTES = 128 * 1024;

const ID = /^[A-Za-z0-9_-]{8,128}$/;
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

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

export function deriveConversationKey(ss: Uint8Array, transcriptHash: Uint8Array, mlsSecret?: Uint8Array): Uint8Array {
  if (ss.length !== 32) throw new Error('pq-envelope: the shared secret is 32 bytes.');
  if (transcriptHash.length !== 32) throw new Error('pq-envelope: the transcript hash is 32 bytes.');
  const ikm = mlsSecret ? concat(ss, mlsSecret) : Uint8Array.from(ss);
  const k = hkdf(sha256, ikm, transcriptHash, utf8ToBytes('hl.pq.v1'), 32);
  ikm.fill(0);
  return k;
}

export function initialChainKey(kPq: Uint8Array, installationId: string): Uint8Array {
  if (!ID.test(installationId)) throw new Error('pq-envelope: invalid installation id.');
  return hkdf(sha256, kPq, undefined, concat(utf8ToBytes('hl.pq.chain'), lp(installationId)), 32);
}

interface Step {
  key: Uint8Array;
  iv: Uint8Array;
  next: Uint8Array;
}

function step(ck: Uint8Array): Step {
  const m = hkdf(sha256, ck, undefined, utf8ToBytes('hl.pq.msg'), 44);
  const next = hkdf(sha256, ck, undefined, utf8ToBytes('hl.pq.next'), 32);
  return { key: m.slice(0, 32), iv: m.slice(32, 44), next };
}

export interface AdContext {
  conversation: string;
  epoch: number;
  /** Which secret the message is under: the `check` of its session (session.ts), 32 bytes in base64. It goes in the envelope. */
  check: string;
}

function adFor(ctx: AdContext, installationId: string, index: number): Uint8Array {
  return concat(lp('hl.pq.v2'), lp(ctx.conversation), lp(installationId), lp(String(index)), lp(String(ctx.epoch)), lp(ctx.check));
}

async function aesGcm(mode: 'encrypt' | 'decrypt', key: Uint8Array, iv: Uint8Array, data: Uint8Array, ad: Uint8Array): Promise<Uint8Array> {
  const k = await globalThis.crypto.subtle.importKey('raw', key, { name: 'AES-GCM' }, false, [mode]);
  const out = await globalThis.crypto.subtle[mode]({ name: 'AES-GCM', iv, additionalData: ad, tagLength: 128 }, k, data);
  return new Uint8Array(out);
}

/** Base64 with the browser's own btoa/atob (also in Node 16+), no Buffer polyfill needed. */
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

export interface Envelope {
  type: typeof ENVELOPE_TYPE;
  version: 2;
  from: string;
  epoch: number;
  check: string;
  i: number;
  ct: string;
}

/** A well-formed envelope, or null. Never throws. */
export function parseEnvelope(content: unknown): Envelope | null {
  if (typeof content !== 'string' || content.length > MAX_ENVELOPE_BYTES) return null;
  if (!content.startsWith(`{"type":"${ENVELOPE_TYPE}"`)) return null;
  let o: unknown;
  try {
    let bad = false;
    o = JSON.parse(content, (k, v) => {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') bad = true;
      return v;
    });
    if (bad) return null;
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const e = o as Record<string, unknown>;
  const keys = Object.keys(e).sort().join(',');
  if (keys !== 'check,ct,epoch,from,i,type,version') return null;
  if (e.type !== ENVELOPE_TYPE || e.version !== 2) return null;
  if (typeof e.check !== 'string' || e.check.length !== 44 || !BASE64.test(e.check)) return null;
  if (typeof e.from !== 'string' || !ID.test(e.from)) return null;
  if (!Number.isSafeInteger(e.epoch) || (e.epoch as number) < 0) return null;
  if (!Number.isSafeInteger(e.i) || (e.i as number) < 0) return null;
  if (typeof e.ct !== 'string' || e.ct.length < 24 || !BASE64.test(e.ct)) return null;
  return { type: ENVELOPE_TYPE, version: 2, from: e.from, epoch: e.epoch as number, check: e.check, i: e.i as number, ct: e.ct };
}

/** One installation's outgoing chain. Not shared between devices: each has its own installationId. */
export class SendingChain {
  private ck: Uint8Array;
  private index = 0;
  private busy: Promise<unknown> = Promise.resolve();

  constructor(kPq: Uint8Array, private readonly installationId: string, private readonly ctx: AdContext) {
    this.ck = initialChainKey(kPq, installationId);
  }

  /**
   * State to persist after each encrypt and BEFORE the envelope is sent, so a reload never reuses an
   * index (session.ts saves it, then returns the envelope). The copy is the caller's to wipe.
   */
  async snapshot(): Promise<ChainSnapshot> {
    await this.busy;
    return { ck: toB64(this.ck), index: this.index };
  }

  static restore(snap: ChainSnapshot, installationId: string, ctx: AdContext): SendingChain {
    const c = new SendingChain(new Uint8Array(32), installationId, ctx);
    c.ck.fill(0);
    c.ck = checkedKey(snap.ck);
    if (!Number.isSafeInteger(snap.index) || snap.index < 0) throw new Error('pq-envelope: invalid chain index.');
    c.index = snap.index;
    return c;
  }

  /** Encrypts one message; calls are serialised so two sends never take the same index. */
  encrypt(plaintext: Uint8Array): Promise<string> {
    const run = this.busy.then(async () => {
      const i = this.index;
      const s = step(this.ck);
      this.ck.fill(0);
      this.ck = s.next;
      this.index = i + 1;
      try {
        const ct = await aesGcm('encrypt', s.key, s.iv, plaintext, adFor(this.ctx, this.installationId, i));
        const env: Envelope = { type: ENVELOPE_TYPE, version: 2, from: this.installationId, epoch: this.ctx.epoch, check: this.ctx.check, i, ct: toB64(ct) };
        return JSON.stringify(env);
      } finally {
        s.key.fill(0);
        s.iv.fill(0);
      }
    });
    this.busy = run.catch(() => undefined);
    return run;
  }
}

export interface ChainSnapshot {
  ck: string;
  index: number;
}

export interface ReceivingSnapshot {
  ck: string;
  next: number;
  skipped: Array<[number, string, string, number]>;
}

function checkedKey(b64: string): Uint8Array {
  if (typeof b64 !== 'string' || !BASE64.test(b64)) throw new Error('pq-envelope: invalid chain key.');
  const k = fromB64(b64);
  if (k.length !== 32) throw new Error('pq-envelope: invalid chain key.');
  return k;
}

export type DecryptResult =
  | { ok: true; plaintext: Uint8Array }
  | { ok: false; reason: 'malformed' | 'wrong-sender' | 'wrong-epoch' | 'too-far-ahead' | 'replay' | 'auth' };

/** One remote installation's chain, as seen by the receiver. */
export class ReceivingChain {
  private ck: Uint8Array;
  private next = 0;
  private skipped = new Map<number, { key: Uint8Array; iv: Uint8Array; at: number }>();
  private busy: Promise<unknown> = Promise.resolve();

  constructor(kPq: Uint8Array, private readonly installationId: string, private readonly ctx: AdContext, private readonly clock: () => number = Date.now) {
    this.ck = initialChainKey(kPq, installationId);
  }

  get skippedCount(): number {
    return this.skipped.size;
  }

  async snapshot(): Promise<ReceivingSnapshot> {
    await this.busy;
    return {
      ck: toB64(this.ck),
      next: this.next,
      skipped: [...this.skipped].map(([i, v]) => [i, toB64(v.key), toB64(v.iv), v.at]),
    };
  }

  static restore(snap: ReceivingSnapshot, installationId: string, ctx: AdContext, clock: () => number = Date.now): ReceivingChain {
    const c = new ReceivingChain(new Uint8Array(32), installationId, ctx, clock);
    c.ck.fill(0);
    c.ck = checkedKey(snap.ck);
    if (!Number.isSafeInteger(snap.next) || snap.next < 0) throw new Error('pq-envelope: invalid chain index.');
    c.next = snap.next;
    if (!Array.isArray(snap.skipped) || snap.skipped.length > MAX_SKIP) throw new Error('pq-envelope: invalid skipped keys.');
    for (const [i, key, iv, at] of snap.skipped) {
      if (!Number.isSafeInteger(i) || i < 0 || i >= c.next || !Number.isFinite(at)) throw new Error('pq-envelope: invalid skipped keys.');
      const k = checkedKey(key);
      const v = fromB64(iv);
      if (v.length !== 12) throw new Error('pq-envelope: invalid skipped keys.');
      c.skipped.set(i, { key: k, iv: v, at });
    }
    return c;
  }

  private prune(now: number) {
    for (const [i, v] of this.skipped) {
      if (now - v.at > MAX_SKIP_AGE_MS) {
        v.key.fill(0);
        v.iv.fill(0);
        this.skipped.delete(i);
      }
    }
  }

  decrypt(content: unknown): Promise<DecryptResult> {
    const run = this.busy.then(() => this.decryptNow(content));
    this.busy = run.catch(() => undefined);
    return run;
  }

  private async decryptNow(content: unknown): Promise<DecryptResult> {
    const env = parseEnvelope(content);
    if (!env) return { ok: false, reason: 'malformed' };
    if (env.from !== this.installationId) return { ok: false, reason: 'wrong-sender' };
    if (env.epoch !== this.ctx.epoch || env.check !== this.ctx.check) return { ok: false, reason: 'wrong-epoch' };
    const now = this.clock();
    this.prune(now);
    const ad = adFor(this.ctx, this.installationId, env.i);
    const data = fromB64(env.ct);

    if (env.i < this.next) {
      const k = this.skipped.get(env.i);
      if (!k) return { ok: false, reason: 'replay' };
      try {
        const plaintext = await aesGcm('decrypt', k.key, k.iv, data, ad);
        k.key.fill(0);
        k.iv.fill(0);
        this.skipped.delete(env.i);
        return { ok: true, plaintext };
      } catch {
        return { ok: false, reason: 'auth' };
      }
    }

    const gap = env.i - this.next;
    if (gap > MAX_SKIP || this.skipped.size + gap > MAX_SKIP) return { ok: false, reason: 'too-far-ahead' };

    // Work on copies; commit only if the message authenticates, so a forged message changes nothing.
    let ck = Uint8Array.from(this.ck);
    const pending: Array<[number, Step]> = [];
    for (let j = this.next; j < env.i; j++) {
      const s = step(ck);
      pending.push([j, s]);
      ck = s.next;
    }
    const cur = step(ck);
    try {
      const plaintext = await aesGcm('decrypt', cur.key, cur.iv, data, ad);
      for (const [j, s] of pending) {
        this.skipped.set(j, { key: s.key, iv: s.iv, at: now });
        if (s.next !== cur.next) s.next.fill(0);
      }
      this.ck.fill(0);
      this.ck = cur.next;
      this.next = env.i + 1;
      return { ok: true, plaintext };
    } catch {
      for (const [, s] of pending) {
        s.key.fill(0);
        s.iv.fill(0);
        s.next.fill(0);
      }
      cur.next.fill(0);
      return { ok: false, reason: 'auth' };
    } finally {
      cur.key.fill(0);
      cur.iv.fill(0);
    }
  }
}

/**
 * Downgrade check: once a conversation has the layer on (both sides announced it), a message
 * without an envelope is shown with a warning, never as normal.
 */
export function classifyIncoming(content: unknown, pqRequired: boolean): 'pq' | 'plain' | 'plain-after-pq' {
  if (parseEnvelope(content)) return 'pq';
  return pqRequired ? 'plain-after-pq' : 'plain';
}
