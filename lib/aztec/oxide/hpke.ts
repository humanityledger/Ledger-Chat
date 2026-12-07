/**
 * lib/aztec/oxide/hpke.ts — HPKE (RFC 9180), base mode, for the one suite Oxide's enclave uses:
 * DHKEM(P-256, HKDF-SHA256) 0x0010, HKDF-SHA256 0x0001, AES-128-GCM 0x0001.
 *
 * Our own implementation on @noble/curves, @noble/hashes and the platform's WebCrypto (AES-GCM),
 * so the wallet needs no new package. It is checked against the RFC's test vector A.3.1
 * (test/unit/aztec/oxide/hpke.test.ts). Single-shot senders only: one message per context, which is
 * how Oxide uses it (one request, then an exported key for the one response).
 */
import { p256 } from '@noble/curves/nist';
import { sha256 } from '@noble/hashes/sha2';
import { expand, extract } from '@noble/hashes/hkdf';
import { bytesToBigInt, concatBytes, utf8 } from './bytes';

const KEM_ID = 0x0010;
const KDF_ID = 0x0001;
const AEAD_ID = 0x0001;
const NK = 16;
const NN = 12;
const NH = 32;
const NSECRET = 32;

const i2osp = (n: number, w: number) => {
  const out = new Uint8Array(w);
  for (let i = w - 1, v = n; i >= 0; i--, v = Math.floor(v / 256)) out[i] = v & 0xff;
  return out;
};
const HPKE_V1 = utf8('HPKE-v1');
const KEM_SUITE = concatBytes(utf8('KEM'), i2osp(KEM_ID, 2));
const HPKE_SUITE = concatBytes(utf8('HPKE'), i2osp(KEM_ID, 2), i2osp(KDF_ID, 2), i2osp(AEAD_ID, 2));
const EMPTY = new Uint8Array(0);

function labeledExtract(suite: Uint8Array, salt: Uint8Array, label: string, ikm: Uint8Array): Uint8Array {
  return extract(sha256, concatBytes(HPKE_V1, suite, utf8(label), ikm), salt.length ? salt : undefined);
}

function labeledExpand(suite: Uint8Array, prk: Uint8Array, label: string, info: Uint8Array, len: number): Uint8Array {
  return expand(sha256, prk, concatBytes(i2osp(len, 2), HPKE_V1, suite, utf8(label), info), len);
}

function dh(sk: Uint8Array, pk: Uint8Array): Uint8Array {
  // x-coordinate of the shared point (RFC 9180 §7.1.1 for the NIST curves).
  return p256.getSharedSecret(sk, pk, true).subarray(1);
}

function checkPublicKey(pk: Uint8Array): void {
  if (pk.length !== 65 || pk[0] !== 4) throw new Error('HPKE recipient key must be an uncompressed P-256 point.');
  p256.ProjectivePoint.fromHex(pk).assertValidity();
}

/** DeriveKeyPair (RFC 9180 §7.1.3), used for the test vector and never for production keys. */
export function deriveKeyPair(ikm: Uint8Array): { sk: Uint8Array; pk: Uint8Array } {
  const prk = labeledExtract(KEM_SUITE, EMPTY, 'dkp_prk', ikm);
  const n = p256.CURVE.n;
  for (let counter = 0; counter < 256; counter++) {
    const bytes = labeledExpand(KEM_SUITE, prk, 'candidate', i2osp(counter, 1), 32);
    const sk = bytesToBigInt(bytes);
    if (sk !== 0n && sk < n) return { sk: bytes, pk: p256.getPublicKey(bytes, false) };
  }
  throw new Error('DeriveKeyPair failed.');
}

function extractAndExpand(dhBytes: Uint8Array, kemContext: Uint8Array): Uint8Array {
  const prk = labeledExtract(KEM_SUITE, EMPTY, 'eae_prk', dhBytes);
  return labeledExpand(KEM_SUITE, prk, 'shared_secret', kemContext, NSECRET);
}

export interface HpkeContext {
  /** Encapsulated key: the sender's ephemeral public key, 65 bytes. */
  enc: Uint8Array;
  key: Uint8Array;
  baseNonce: Uint8Array;
  exporterSecret: Uint8Array;
  sharedSecret: Uint8Array;
}

function keySchedule(sharedSecret: Uint8Array, info: Uint8Array): Omit<HpkeContext, 'enc' | 'sharedSecret'> {
  const pskIdHash = labeledExtract(HPKE_SUITE, EMPTY, 'psk_id_hash', EMPTY);
  const infoHash = labeledExtract(HPKE_SUITE, EMPTY, 'info_hash', info);
  const ctx = concatBytes(Uint8Array.of(0x00), pskIdHash, infoHash);
  const secret = labeledExtract(HPKE_SUITE, sharedSecret, 'secret', EMPTY);
  return {
    key: labeledExpand(HPKE_SUITE, secret, 'key', ctx, NK),
    baseNonce: labeledExpand(HPKE_SUITE, secret, 'base_nonce', ctx, NN),
    exporterSecret: labeledExpand(HPKE_SUITE, secret, 'exp', ctx, NH),
  };
}

/** SetupBaseS. `ikmE` fixes the ephemeral key, for test vectors only. */
export function setupBaseS(pkR: Uint8Array, info: Uint8Array = EMPTY, ikmE?: Uint8Array): HpkeContext {
  checkPublicKey(pkR);
  const eph = ikmE ? deriveKeyPair(ikmE) : (() => {
    const sk = p256.utils.randomPrivateKey();
    return { sk, pk: p256.getPublicKey(sk, false) };
  })();
  const sharedSecret = extractAndExpand(dh(eph.sk, pkR), concatBytes(eph.pk, pkR));
  return { enc: eph.pk, sharedSecret, ...keySchedule(sharedSecret, info) };
}

/** SetupBaseR: the recipient's side (tests and our own enclave double). */
export function setupBaseR(enc: Uint8Array, skR: Uint8Array, info: Uint8Array = EMPTY): HpkeContext {
  checkPublicKey(enc);
  const pkR = p256.getPublicKey(skR, false);
  const sharedSecret = extractAndExpand(dh(skR, enc), concatBytes(enc, pkR));
  return { enc, sharedSecret, ...keySchedule(sharedSecret, info) };
}

function nonceFor(base: Uint8Array, seq: number): Uint8Array {
  const out = base.slice();
  const s = i2osp(seq, NN);
  for (let i = 0; i < NN; i++) out[i] ^= s[i];
  return out;
}

async function aesKey(raw: Uint8Array): Promise<CryptoKey> {
  return globalThis.crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function aesGcmSeal(key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, pt: Uint8Array): Promise<Uint8Array> {
  const ct = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad, tagLength: 128 }, await aesKey(key), pt);
  return new Uint8Array(ct);
}

export async function aesGcmOpen(key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, ct: Uint8Array): Promise<Uint8Array> {
  const pt = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad, tagLength: 128 }, await aesKey(key), ct);
  return new Uint8Array(pt);
}

/** Seal with sequence number `seq` (0 for a single-shot context). */
export function sealWith(ctx: HpkeContext, aad: Uint8Array, pt: Uint8Array, seq = 0): Promise<Uint8Array> {
  return aesGcmSeal(ctx.key, nonceFor(ctx.baseNonce, seq), aad, pt);
}

export function openWith(ctx: HpkeContext, aad: Uint8Array, ct: Uint8Array, seq = 0): Promise<Uint8Array> {
  return aesGcmOpen(ctx.key, nonceFor(ctx.baseNonce, seq), aad, ct);
}

/** Secret export (RFC 9180 §5.3). */
export function exportSecret(ctx: HpkeContext, exporterContext: Uint8Array, len: number): Uint8Array {
  return labeledExpand(HPKE_SUITE, ctx.exporterSecret, 'sec', exporterContext, len);
}
