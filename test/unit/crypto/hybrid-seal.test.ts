/**
 * lib/crypto/hybrid-seal.ts, used by "add a device" and "link a computer". What matters is what an
 * attacker who already broke part of it still cannot do, so each case hands the attacker real secrets.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { x25519 } from '@noble/curves/ed25519';
import { sha3_256, shake256 } from '@noble/hashes/sha3';
import { hybridReceive, hybridSend, HYBRID_ENC_BYTES, HYBRID_ENC_RE, HYBRID_PUB_BYTES, HYBRID_PUB_RE, newHybridKeyPair, openSealed, sealBytes } from '@/lib/crypto/hybrid-seal';
import { b64u, newDeviceKeyPair, openRoot, pairingCode, sealRoot } from '@/lib/g8/deviceKey';
import { keygenInternal, mlKem768 } from '@/lib/crypto/ml-kem/ml-kem-768';

const S = 'test/hybrid/v1';
const secret = new Uint8Array(32).map((_, i) => i);
const wasm = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
const bytes = (...p: Uint8Array[]) => new Uint8Array(p.flatMap((x) => Array.from(x)));

async function sealed() {
  const kp = await newHybridKeyPair();
  const s = await hybridSend(S, kp.pub, 'ctx');
  return { kp, enc: s.enc, box: await sealBytes(s.key, 'aad', secret) };
}

/** The key schedule written a second time, from the formula in the file header, for an attacker who holds the parts. */
async function schedule(ssKem: Uint8Array, ssEc: Uint8Array, pub: Uint8Array, enc: Uint8Array) {
  const h = async (u: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', wasm(u)));
  const t = (s: string) => new TextEncoder().encode(s);
  const ikm = await crypto.subtle.importKey('raw', wasm(bytes(ssKem, ssEc)), 'HKDF', false, ['deriveKey']);
  const info = bytes(t(S), new Uint8Array(1), await h(pub), await h(enc), await h(t('ctx')));
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: wasm(t(S)), info: wasm(info) }, ikm, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}
/** Everything a party with all the private keys can compute, in parts. */
async function parts(kp: Awaited<ReturnType<typeof newHybridKeyPair>>, enc: Uint8Array) {
  const peer = await crypto.subtle.importKey('raw', wasm(enc.subarray(0, 65)), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const p256 = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, kp.p256, 256));
  const e = shake256(kp.seed, { dkLen: 96 });
  const ctM = enc.slice(65, 65 + 1088), ctX = enc.slice(65 + 1088);
  const kem = mlKem768.decapsulate(ctM, keygenInternal(e.slice(0, 32), e.slice(32, 64)).secretKey);
  const x = x25519.getSharedSecret(e.slice(64), ctX);
  const xwing = (m: Uint8Array, k: Uint8Array) => sha3_256(bytes(m, k, ctX, kp.pub.slice(65 + 1184), new Uint8Array([0x5c, 0x2e, 0x2f, 0x2f, 0x5e, 0x5c])));
  return { p256, kem, x, xwing };
}

describe('hybrid seal', () => {
  it('both sides derive the same key; sizes are exact in base64url', async () => {
    const { kp, enc, box } = await sealed();
    expect(kp.pub).toHaveLength(HYBRID_PUB_BYTES);
    expect(enc).toHaveLength(HYBRID_ENC_BYTES);
    expect(b64u(kp.pub)).toMatch(HYBRID_PUB_RE);
    expect(b64u(enc)).toMatch(HYBRID_ENC_RE);
    expect(await openSealed(await hybridReceive(S, kp, enc, 'ctx'), 'aad', box.iv, box.ct)).toEqual(secret);
    expect(kp.p256.extractable).toBe(false);
  });

  it('A25, A26: with any one agreement broken, and even two of the three, the seal stays shut', async () => {
    const { kp, enc, box } = await sealed();
    const p = await parts(kp, enc);
    const zero = new Uint8Array(32);
    const open = async (kem: Uint8Array, x: Uint8Array, ec: Uint8Array) => openSealed(await schedule(p.xwing(kem, x), ec, kp.pub, enc), 'aad', box.iv, box.ct);
    // Control: with all three, this second implementation opens it, so the refusals below mean something.
    expect(await open(p.kem, p.x, p.p256)).toEqual(secret);
    await expect(open(zero, p.x, p.p256)).rejects.toThrow(); // both curves broken, ML-KEM stands
    await expect(open(p.kem, zero, p.p256)).rejects.toThrow(); // ML-KEM and P-256 broken, X25519 stands
    await expect(open(p.kem, p.x, zero)).rejects.toThrow(); // our whole X-Wing broken, P-256 stands: never weaker than before
  });

  it('A29: another context, scheme, key pair or a changed byte anywhere gives another key', async () => {
    const { kp, enc, box } = await sealed();
    const tryOpen = async (scheme: string, pair: typeof kp, e: Uint8Array, ctx: string) => openSealed(await hybridReceive(scheme, pair, e, ctx), 'aad', box.iv, box.ct);
    await expect(tryOpen(S, kp, enc, 'other')).rejects.toThrow();
    await expect(tryOpen('test/hybrid/v2', kp, enc, 'ctx')).rejects.toThrow();
    await expect(tryOpen(S, await newHybridKeyPair(), enc, 'ctx')).rejects.toThrow();
    for (const at of [10, 65, 700, 65 + 1088, HYBRID_ENC_BYTES - 1]) {
      const bad = Uint8Array.from(enc);
      bad[at] ^= 1;
      await expect(tryOpen(S, kp, bad, 'ctx')).rejects.toThrow();
    }
    await expect(tryOpen(S, kp, enc.slice(0, -1), 'ctx')).rejects.toThrow('BAD_ANSWER');
    await expect(hybridSend(S, kp.pub.slice(0, 65), 'ctx')).rejects.toThrow('BAD_DEVICE_KEY'); // the old, P-256-only key
  });

  it('A28: a device answer in the old format is refused, not retried', async () => {
    const kp = await newDeviceKeyPair();
    const ctx = { id: 'dk1-' + '1'.repeat(32), wallet: '0x' + 'ab'.repeat(20) };
    const good = await sealRoot(secret, kp.pub, ctx);
    expect(await openRoot(kp, good, ctx)).toEqual(secret);
    await expect(openRoot(kp, { ...good, v: 1 } as any, ctx)).rejects.toThrow('BAD_ANSWER');
    await expect(openRoot(kp, { ephPub: 'A'.repeat(87), iv: good.iv, ct: good.ct } as any, ctx)).rejects.toThrow('BAD_ANSWER');
  });

  it('A27: the pairing code covers every part of the key', async () => {
    const { pub } = await newDeviceKeyPair();
    const code = await pairingCode(pub);
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
    for (const at of [1, 64, 65, 900, HYBRID_PUB_BYTES - 1]) {
      const other = Uint8Array.from(pub);
      other[at] ^= 1;
      expect(await pairingCode(other)).not.toBe(code);
    }
  });

  it('no secret of an account is sealed with a curve alone any more', () => {
    for (const f of ['lib/g8/deviceKey.ts', 'lib/link/pairing.ts', 'lib/link/channel.ts', 'lib/scan/sessionHandshake.ts', 'lib/web-crypto.ts', 'components/landing/ConnectPage.tsx']) {
      expect(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), f).not.toMatch(/namedCurve|name: ?['"](ECDH|X25519)/);
    }
  });
});
