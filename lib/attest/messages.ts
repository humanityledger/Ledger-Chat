/**
 * lib/attest/messages.ts: the two messages of a proof asked for and given inside a conversation
 * (PROMPT_PAGOS_SOLVENCIA_Y_POSTCUANTICO, part B; 17 Dec 2026).
 *
 *   hl.attestation_request  sent by the person who wants to know something
 *     { type, version: 1, id, claims, nonce, expiresAt }
 *   hl.attestation          sent by the person who proves it, answering one request
 *     { type, version: 1, id, requestId, claims, context, proof }
 *
 * STATUS: protocol only. Nothing in the chat sends, shows or verifies these yet (class (d), our
 * proposal). Before wiring them in, lib/aztec/agreement-message.ts must learn them with a size
 * limit that fits a proof (its MAX_BYTES is 4096, a response is larger), or the chat would show a
 * response as raw JSON.
 *
 * Rules, all enforced here and tested in test/unit/attest/messages.test.ts:
 *  - everything that arrives is hostile: exact type prefix, known version, closed sets of claims,
 *    fixed-shape fields, no unknown keys, no free text anywhere (so nothing to inject or spoof);
 *  - JSON keys that could reach an object prototype (__proto__, constructor, prototype) are refused;
 *  - a response counts only for a request that I sent in this conversation, with its nonce, before
 *    it expired, from the other participant, for claims I asked for, and only once
 *    (matchResponse). The request is looked up in the conversation's own history, so an answer
 *    opened on another of my devices is checked the same way;
 *  - the other side's clock is never trusted to accept, only to refuse.
 *
 * A valid match says the response is well formed and answers my request. It does not say the proof
 * is valid: that is the verifier's job (UltraHonk over BN254 today, see /docs/bn254).
 */
import { sha256 } from '@noble/hashes/sha2';
import { utf8ToBytes, bytesToHex } from '@noble/hashes/utils';

export const REQUEST_TYPE = 'hl.attestation_request';
export const RESPONSE_TYPE = 'hl.attestation';

/** A request is short: a few claims and a nonce. */
export const MAX_REQUEST_BYTES = 2048;
/**
 * A response carries a proof. Provisional ceiling, to be replaced by the measured size of the
 * largest proof plus margin once the circuits exist (prompt §12A); anything above is refused.
 */
export const MAX_RESPONSE_BYTES = 65_536;
export const MAX_PROOF_BYTES = 49_152;
export const MAX_PUBLIC_INPUTS = 64;
export const MAX_CLAIMS = 4;
/** How far ahead a request may expire. */
export const MAX_REQUEST_TTL_MS = 10 * 60_000;
/** Tolerance for the other device's clock when refusing (never when accepting). */
export const CLOCK_SKEW_MS = 2 * 60_000;

/** Balance thresholds come only from this ladder, in whole tokens (defence against binary search, C.3). */
export const BALANCE_LADDER = ['10', '100', '1000', '10000'] as const;
export const NATIONALITY_SETS = ['EU', 'EEA'] as const;
export const PROOF_SYSTEMS = ['zkpassport-ultrahonk', 'solvency-v1-ultrahonk'] as const;

export type Claim =
  | { kind: 'personhood' }
  | { kind: 'age_gte'; value: number }
  | { kind: 'nationality_in'; set: (typeof NATIONALITY_SETS)[number] }
  | { kind: 'document_valid' }
  | { kind: 'balance_gte'; token: string; threshold: (typeof BALANCE_LADDER)[number] };

export interface AttestationRequest {
  type: typeof REQUEST_TYPE;
  version: 1;
  id: string;
  claims: Claim[];
  /** 32 random bytes, lowercase hex with 0x. */
  nonce: string;
  /** ISO date-time. */
  expiresAt: string;
}

export interface AttestationContext {
  conversation: string;
  prover: string;
  verifier: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
}

export interface AttestationProof {
  system: (typeof PROOF_SYSTEMS)[number];
  curve: 'bn254';
  vkHash: string;
  publicInputs: string[];
  /** Standard base64. */
  bytes: string;
}

export interface AttestationResponse {
  type: typeof RESPONSE_TYPE;
  version: 1;
  id: string;
  requestId: string;
  claims: Claim[];
  context: AttestationContext;
  proof: AttestationProof;
}

const ID = /^[A-Za-z0-9_-]{8,64}$/;
const NONCE = /^0x[0-9a-f]{64}$/;
const HEX32 = /^0x[0-9a-fA-F]{64}$/;
/** XMTP inbox ids and conversation ids: hex or base-like ids, no spaces or controls. */
const OPAQUE_ID = /^[A-Za-z0-9_-]{8,128}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

type Obj = Record<string, unknown>;

/**
 * Parses JSON and refuses any key that could reach a prototype, anywhere in the tree. A second line
 * of defence: the closed key lists below already refuse such keys where they are read.
 */
export function safeParse(text: string): unknown {
  let bad = false;
  const v = JSON.parse(text, (key, value) => {
    if (FORBIDDEN_KEYS.has(key)) bad = true;
    return value;
  });
  return bad ? undefined : v;
}

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** True when the object has exactly these keys (optional ones may be absent). */
function hasOnlyKeys(o: Obj, required: readonly string[], optional: readonly string[] = []): boolean {
  const keys = Object.keys(o);
  if (!required.every((k) => Object.prototype.hasOwnProperty.call(o, k))) return false;
  return keys.every((k) => required.includes(k) || optional.includes(k));
}

function readIso(v: unknown): number | null {
  if (typeof v !== 'string' || !ISO.test(v)) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

function readClaim(v: unknown): Claim | null {
  if (!isObj(v) || typeof v.kind !== 'string') return null;
  switch (v.kind) {
    case 'personhood':
    case 'document_valid':
      return hasOnlyKeys(v, ['kind']) ? { kind: v.kind } : null;
    case 'age_gte':
      return hasOnlyKeys(v, ['kind', 'value']) && Number.isInteger(v.value) && (v.value as number) >= 13 && (v.value as number) <= 99
        ? { kind: 'age_gte', value: v.value as number }
        : null;
    case 'nationality_in':
      return hasOnlyKeys(v, ['kind', 'set']) && (NATIONALITY_SETS as readonly unknown[]).includes(v.set)
        ? { kind: 'nationality_in', set: v.set as (typeof NATIONALITY_SETS)[number] }
        : null;
    case 'balance_gte':
      return hasOnlyKeys(v, ['kind', 'token', 'threshold']) && typeof v.token === 'string' && HEX32.test(v.token)
        && (BALANCE_LADDER as readonly unknown[]).includes(v.threshold)
        ? { kind: 'balance_gte', token: v.token.toLowerCase(), threshold: v.threshold as (typeof BALANCE_LADDER)[number] }
        : null;
    default:
      return null;
  }
}

/** One canonical string per claim, to compare claims and to refuse duplicates. */
export function claimKey(c: Claim): string {
  switch (c.kind) {
    case 'age_gte': return `age_gte:${c.value}`;
    case 'nationality_in': return `nationality_in:${c.set}`;
    case 'balance_gte': return `balance_gte:${c.token.toLowerCase()}:${c.threshold}`;
    default: return c.kind;
  }
}

function readClaims(v: unknown): Claim[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_CLAIMS) return null;
  const out: Claim[] = [];
  const seen = new Set<string>();
  for (const item of v) {
    const c = readClaim(item);
    if (!c) return null;
    const k = claimKey(c);
    if (seen.has(k)) return null;
    seen.add(k);
    out.push(c);
  }
  return out;
}

function readTop(content: unknown, type: string, maxBytes: number): Obj | null {
  if (typeof content !== 'string' || content.length > maxBytes) return null;
  const s = content.trimStart();
  if (!s.startsWith(`{"type":"${type}"`)) return null;
  try {
    const v = safeParse(s);
    return isObj(v) ? v : null;
  } catch {
    return null;
  }
}

/** A well-formed request, or null. Never throws. */
export function parseAttestationRequest(content: unknown): AttestationRequest | null {
  const o = readTop(content, REQUEST_TYPE, MAX_REQUEST_BYTES);
  if (!o || !hasOnlyKeys(o, ['type', 'version', 'id', 'claims', 'nonce', 'expiresAt'])) return null;
  if (o.type !== REQUEST_TYPE || o.version !== 1) return null;
  if (typeof o.id !== 'string' || !ID.test(o.id)) return null;
  if (typeof o.nonce !== 'string' || !NONCE.test(o.nonce)) return null;
  if (readIso(o.expiresAt) === null) return null;
  const claims = readClaims(o.claims);
  if (!claims) return null;
  return { type: REQUEST_TYPE, version: 1, id: o.id, claims, nonce: o.nonce, expiresAt: o.expiresAt as string };
}

function readContext(v: unknown): AttestationContext | null {
  if (!isObj(v) || !hasOnlyKeys(v, ['conversation', 'prover', 'verifier', 'nonce', 'issuedAt', 'expiresAt'])) return null;
  const { conversation, prover, verifier, nonce, issuedAt, expiresAt } = v;
  if (typeof conversation !== 'string' || !OPAQUE_ID.test(conversation)) return null;
  if (typeof prover !== 'string' || !OPAQUE_ID.test(prover)) return null;
  if (typeof verifier !== 'string' || !OPAQUE_ID.test(verifier)) return null;
  if (prover === verifier) return null;
  if (typeof nonce !== 'string' || !NONCE.test(nonce)) return null;
  const iss = readIso(issuedAt);
  const exp = readIso(expiresAt);
  if (iss === null || exp === null || exp <= iss) return null;
  return { conversation, prover, verifier, nonce, issuedAt: issuedAt as string, expiresAt: expiresAt as string };
}

function readProof(v: unknown): AttestationProof | null {
  if (!isObj(v) || !hasOnlyKeys(v, ['system', 'curve', 'vkHash', 'publicInputs', 'bytes'])) return null;
  if (!(PROOF_SYSTEMS as readonly unknown[]).includes(v.system)) return null;
  if (v.curve !== 'bn254') return null;
  if (typeof v.vkHash !== 'string' || !HEX32.test(v.vkHash)) return null;
  if (!Array.isArray(v.publicInputs) || v.publicInputs.length > MAX_PUBLIC_INPUTS) return null;
  if (!v.publicInputs.every((x) => typeof x === 'string' && HEX32.test(x))) return null;
  if (typeof v.bytes !== 'string' || v.bytes.length === 0 || v.bytes.length > Math.ceil(MAX_PROOF_BYTES / 3) * 4) return null;
  if (!BASE64.test(v.bytes)) return null;
  return {
    system: v.system as AttestationProof['system'],
    curve: 'bn254',
    vkHash: v.vkHash.toLowerCase(),
    publicInputs: (v.publicInputs as string[]).map((x) => x.toLowerCase()),
    bytes: v.bytes,
  };
}

/** A well-formed response, or null. Never throws. Says nothing about whether the proof is valid. */
export function parseAttestationResponse(content: unknown): AttestationResponse | null {
  const o = readTop(content, RESPONSE_TYPE, MAX_RESPONSE_BYTES);
  if (!o || !hasOnlyKeys(o, ['type', 'version', 'id', 'requestId', 'claims', 'context', 'proof'])) return null;
  if (o.type !== RESPONSE_TYPE || o.version !== 1) return null;
  if (typeof o.id !== 'string' || !ID.test(o.id)) return null;
  if (typeof o.requestId !== 'string' || !ID.test(o.requestId)) return null;
  const claims = readClaims(o.claims);
  const context = readContext(o.context);
  const proof = readProof(o.proof);
  if (!claims || !context || !proof) return null;
  return { type: RESPONSE_TYPE, version: 1, id: o.id, requestId: o.requestId, claims, context, proof };
}

function randomHex(bytes: number): string {
  const b = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(b);
  return bytesToHex(b);
}

/** Builds a request that parses back to itself. Throws on claims this protocol does not offer. */
export function buildAttestationRequest(claims: Claim[], now: number, ttlMs = 5 * 60_000): string {
  if (ttlMs <= 0 || ttlMs > MAX_REQUEST_TTL_MS) throw new Error('A request expires within 10 minutes.');
  const checked = readClaims(claims);
  if (!checked) throw new Error('Unsupported or repeated claims.');
  const msg: AttestationRequest = {
    type: REQUEST_TYPE,
    version: 1,
    id: randomHex(16),
    claims: checked,
    nonce: `0x${randomHex(32)}`,
    expiresAt: new Date(now + ttlMs).toISOString(),
  };
  return JSON.stringify(msg);
}

/**
 * Domain-separated, length-prefixed bytes of the context, so no two different contexts encode the
 * same. The circuits will bind the proof to a field-element digest of these fields (Poseidon2,
 * part C); this SHA-256 digest is what the app compares and logs, never the fields themselves.
 */
export function contextDigest(ctx: AttestationContext): string {
  const parts = ['hl.attestation.v1', ctx.conversation, ctx.prover, ctx.verifier, ctx.nonce, ctx.issuedAt, ctx.expiresAt];
  const encoded = parts.map((p) => `${utf8ToBytes(p).length}:${p}`).join('|');
  return `0x${bytesToHex(sha256(utf8ToBytes(encoded)))}`;
}

export interface HistoryMessage {
  senderInboxId: string;
  content: unknown;
}

export type MatchResult =
  | { ok: true; request: AttestationRequest }
  | { ok: false; reason: 'malformed' | 'no-request' | 'not-mine' | 'wrong-conversation' | 'wrong-people' | 'nonce' | 'expired' | 'not-asked' | 'duplicate' };

/**
 * Whether a response answers a request of mine in this conversation, and may be shown (after its
 * proof verifies). `history` is this conversation's messages; `accepted` holds the request ids that
 * already have an accepted answer on this device.
 */
export function matchResponse(p: {
  response: unknown;
  /**
   * Who sent the response message, as XMTP authenticated it. The `prover` inside the message is
   * written by the sender and proves nothing by itself; both must be the other participant.
   */
  responseSenderInboxId: string;
  history: readonly HistoryMessage[];
  myInboxId: string;
  peerInboxId: string;
  conversationId: string;
  now: number;
  accepted: ReadonlySet<string>;
}): MatchResult {
  const r = typeof p.response === 'string' ? parseAttestationResponse(p.response) : null;
  if (!r) return { ok: false, reason: 'malformed' };
  let request: AttestationRequest | null = null;
  let mine = false;
  for (const m of p.history) {
    const q = parseAttestationRequest(m.content);
    if (q && q.id === r.requestId) {
      if (m.senderInboxId === p.myInboxId) {
        request = q;
        mine = true;
        break;
      }
      request = q;
    }
  }
  if (!request) return { ok: false, reason: 'no-request' };
  if (!mine) return { ok: false, reason: 'not-mine' };
  if (r.context.conversation !== p.conversationId) return { ok: false, reason: 'wrong-conversation' };
  if (p.responseSenderInboxId !== p.peerInboxId) return { ok: false, reason: 'wrong-people' };
  if (r.context.verifier !== p.myInboxId || r.context.prover !== p.peerInboxId) return { ok: false, reason: 'wrong-people' };
  if (r.context.nonce !== request.nonce) return { ok: false, reason: 'nonce' };
  const reqExp = Date.parse(request.expiresAt);
  const ctxExp = Date.parse(r.context.expiresAt);
  // My own clock decides; the other side's dates can only make it stricter.
  if (p.now > reqExp || p.now > ctxExp + CLOCK_SKEW_MS) return { ok: false, reason: 'expired' };
  if (Date.parse(r.context.issuedAt) > p.now + CLOCK_SKEW_MS) return { ok: false, reason: 'expired' };
  const asked = new Set(request.claims.map(claimKey));
  if (!r.claims.every((c) => asked.has(claimKey(c)))) return { ok: false, reason: 'not-asked' };
  if (p.accepted.has(request.id)) return { ok: false, reason: 'duplicate' };
  return { ok: true, request };
}

/** Words for previews and notifications: never the claims, never the proof. */
export function attestationPreview(kind: 'request' | 'response'): string {
  return kind === 'request' ? 'Asked for a proof' : 'Shared a proof';
}
