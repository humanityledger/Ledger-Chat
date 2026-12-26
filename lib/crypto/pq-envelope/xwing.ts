/**
 * lib/crypto/pq-envelope/xwing.ts: X-Wing, the hybrid KEM of ML-KEM-768 and X25519, following
 * draft-connolly-cfrg-xwing-kem-06 (the draft XMTP pins as XWING_MLKEM_768_DRAFT_6). 17 Dec 2026.
 *
 * Use: `const xw = createXWing(mlkem)`; then xw.keygen, xw.encapsulate, xw.decapsulate.
 *
 * STATUS (17 Dec 2026): passes the three official known-answer vectors of draft-06, Appendix C
 * (test/unit/crypto/pq-envelope.test.ts), with lib/crypto/ml-kem as the ML-KEM-768 underneath.
 * The operator decided the same day that no external review is required before wiring
 * (docs/ADR/007-sin-auditoria-externa.md). Wired on 24 Dec 2026 to adding a device and linking a
 * computer (lib/crypto/hybrid-seal.ts), always together with ECDH on P-256; it has had no external review.
 *
 * Construction (draft-06 §5):
 *   keygen:  expanded = SHAKE256(seed32, 96); (pkM, skM) = ML-KEM.KeyGen(expanded[0:32], expanded[32:64]);
 *            skX = expanded[64:96]; pkX = X25519(skX, 9); pk = pkM || pkX (1216 bytes)
 *   encaps:  eseed (64 bytes); (ssM, ctM) = ML-KEM.Encaps(pkM, eseed[0:32]); ekX = eseed[32:64];
 *            ctX = X25519(ekX, 9); ssX = X25519(ekX, pkX); ct = ctM || ctX (1120 bytes)
 *   decaps:  ssM = ML-KEM.Decaps(skM, ctM); ssX = X25519(skX, ctX)
 *   ss = SHA3-256(ssM || ssX || ctX || pkX || XWingLabel), XWingLabel = "\.//^\" (6 bytes)
 */
import { shake256, sha3_256 } from '@noble/hashes/sha3';
import { x25519 } from '@noble/curves/ed25519';

/**
 * The ML-KEM-768 operations X-Wing needs, passed in rather than imported, so that the one underneath can be
 * replaced in one place (runtime.ts). Which one, and why: docs/ADR/010-una-sola-ml-kem.md.
 */
export interface MlKem768 {
  keygenInternal(d: Uint8Array, z: Uint8Array): { publicKey: Uint8Array; secretKey: Uint8Array };
  encapsulateInternal(publicKey: Uint8Array, m: Uint8Array): { cipherText: Uint8Array; sharedSecret: Uint8Array };
  decapsulate(cipherText: Uint8Array, secretKey: Uint8Array): Uint8Array;
}

export const XWING_SIZES = {
  seed: 32,
  publicKey: 1216,
  cipherText: 1120,
  sharedSecret: 32,
} as const;

const PK_M = 1184;
const CT_M = 1088;
const LABEL = new Uint8Array([0x5c, 0x2e, 0x2f, 0x2f, 0x5e, 0x5c]);

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}

export function createXWing(kem: MlKem768) {
  function expand(seed: Uint8Array) {
    if (!(seed instanceof Uint8Array) || seed.length !== XWING_SIZES.seed) throw new Error('X-Wing: the secret key is a 32-byte seed.');
    const e = shake256(seed, { dkLen: 96 });
    const { publicKey: pkM, secretKey: skM } = kem.keygenInternal(e.subarray(0, 32), e.subarray(32, 64));
    const skX = e.slice(64, 96);
    const pkX = x25519.getPublicKey(skX);
    e.fill(0);
    return { pkM, skM, skX, pkX };
  }

  function combiner(ssM: Uint8Array, ssX: Uint8Array, ctX: Uint8Array, pkX: Uint8Array): Uint8Array {
    return sha3_256(concat(ssM, ssX, ctX, pkX, LABEL));
  }

  /** A key pair. The secret key is the 32-byte seed; keep it in the device vault, never in plain storage. */
  function keygen(seed?: Uint8Array): { publicKey: Uint8Array; secretKey: Uint8Array } {
    const sk = seed ? Uint8Array.from(seed) : randomBytes(XWING_SIZES.seed);
    const { pkM, skM, skX, pkX } = expand(sk);
    skM.fill(0);
    skX.fill(0);
    return { publicKey: concat(pkM, pkX), secretKey: sk };
  }

  /** A ciphertext and a 32-byte shared secret for `publicKey`. `eseed` only for tests. */
  function encapsulate(publicKey: Uint8Array, eseed?: Uint8Array): { cipherText: Uint8Array; sharedSecret: Uint8Array } {
    if (!(publicKey instanceof Uint8Array) || publicKey.length !== XWING_SIZES.publicKey) throw new Error('X-Wing: invalid public key length.');
    const es = eseed ?? randomBytes(64);
    if (es.length !== 64) throw new Error('X-Wing: eseed must be 64 bytes.');
    const pkM = publicKey.subarray(0, PK_M);
    const pkX = publicKey.subarray(PK_M);
    const { cipherText: ctM, sharedSecret: ssM } = kem.encapsulateInternal(pkM, es.subarray(0, 32));
    const ekX = es.slice(32, 64);
    const ctX = x25519.getPublicKey(ekX);
    const ssX = x25519.getSharedSecret(ekX, pkX);
    const sharedSecret = combiner(ssM, ssX, ctX, pkX);
    ekX.fill(0);
    ssM.fill(0);
    ssX.fill(0);
    if (!eseed) es.fill(0);
    return { cipherText: concat(ctM, ctX), sharedSecret };
  }

  /**
   * The shared secret. An altered ML-KEM part yields an unrelated key (implicit rejection), never an error. An X25519 part of low
   * order is refused with an error: the hybrid would be left with ML-KEM alone.
   */
  function decapsulate(cipherText: Uint8Array, secretKey: Uint8Array): Uint8Array {
    if (!(cipherText instanceof Uint8Array) || cipherText.length !== XWING_SIZES.cipherText) throw new Error('X-Wing: invalid ciphertext length.');
    const { skM, skX, pkX } = expand(secretKey);
    const ctM = cipherText.subarray(0, CT_M);
    const ctX = cipherText.subarray(CT_M);
    const ssM = kem.decapsulate(ctM, skM);
    const ssX = x25519.getSharedSecret(skX, ctX);
    const out = combiner(ssM, ssX, ctX, pkX);
    skM.fill(0);
    skX.fill(0);
    ssM.fill(0);
    ssX.fill(0);
    return out;
  }

  return { keygen, encapsulate, decapsulate };
}

export type XWing = ReturnType<typeof createXWing>;
