/**
 * D.3 (17 Dec 2026): the post-quantum envelope. X-Wing passes the draft-06 known-answer vectors
 * (below). Nothing may import this folder outside tests until it is wired on purpose.
 */
import { describe, expect, it } from 'vitest';
import { execSync } from 'child_process';
import path from 'path';
import { readFileSync } from 'fs';
import { releaseEntry } from '@/lib/protocol/internal-release';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha2';
import { utf8ToBytes, bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { XWING_SIZES, createXWing } from '@/lib/crypto/pq-envelope/xwing';
import { encapsulateInternal, keygenInternal, mlKem768 } from '@/lib/crypto/ml-kem/ml-kem-768';
import {
  MAX_SKIP,
  MAX_SKIP_AGE_MS,
  ReceivingChain,
  SendingChain,
  classifyIncoming,
  deriveConversationKey,
  initialChainKey,
  parseEnvelope,
} from '@/lib/crypto/pq-envelope/envelope';

const root = path.resolve(__dirname, '../../..');
const enc = new TextEncoder();
const dec = new TextDecoder();
const seed = (b: number) => new Uint8Array(32).fill(b);
const xw = createXWing({ keygenInternal, encapsulateInternal, decapsulate: mlKem768.decapsulate });
const xwingKeygen = xw.keygen;
const xwingEncapsulate = xw.encapsulate;
const xwingDecapsulate = xw.decapsulate;

describe('guard: importers are a closed list', () => {
  it('outside tests, only the importers of the internal release pq-envelope import lib/crypto/pq-envelope', () => {
    // Imports only (from '…pq-envelope…', import('…'), require('…')); a mention in docs or the inventory is fine.
    const pattern = "(from|import\\(|require\\()[[:space:]]*['\\\"][^'\\\"]*pq-envelope";
    const out = execSync(`git grep -l -E "${pattern}" -- app components lib hooks context middleware.ts relay scripts || true`, { cwd: root, encoding: 'utf8' });
    const mainnet = JSON.parse(readFileSync(path.join(root, 'deployments/aztec-mainnet.json'), 'utf8'));
    const allowed = new Set(releaseEntry(mainnet, 'pq-envelope')?.importers ?? []);
    const offenders = out.split('\n').filter(Boolean).filter((f) => !f.startsWith('lib/crypto/pq-envelope/') && !allowed.has(f));
    expect(offenders).toEqual([]);
  });
});

// Official known-answer vectors of draft-connolly-cfrg-xwing-kem-06, Appendix C (seed, eseed and
// shared secret; for vector 1 also the first and last bytes of pk and ct). Read on 17 Dec 2026 from
// https://www.ietf.org/archive/id/draft-connolly-cfrg-xwing-kem-06.txt
const KAT = [
  { seed: '7f9c2ba4e88f827d616045507605853ed73b8093f6efbc88eb1a6eacfa66ef26', eseed: '3cb1eea988004b93103cfb0aeefd2a686e01fa4a58e8a3639ca8a1e3f9ae57e235b8cc873c23dc62b8d260169afa2f75ab916a58d974918835d25e6a435085b2', ss: 'd2df0522128f09dd8e2c92b1e905c793d8f57a54c3da25861f10bf4ca613e384',
    pkTail: '859edb06eff389b27dce59844570216223593d4ba32d9abac8cd049040ef6534', ctHead: 'b83aa828d4d62b9a83ceffe1d3d3bb1ef31264643c070c5798927e41fb07914a', ctTail: 'e56f17576740ce2a32fc5145030145cfb97e63e0e41d354274a079d3e6fb2e15' },
  { seed: 'badfd6dfaac359a5efbb7bcc4b59d538df9a04302e10c8bc1cbf1a0b3a5120ea', eseed: '17cda7cfad765f5623474d368ccca8af0007cd9f5e4c849f167a580b14aabdefaee7eef47cb0fca9767be1fda69419dfb927e9df07348b196691abaeb580b32d', ss: 'f2e86241c64d60f6649fbc6c5b7d17180b780a3f34355e64a85749949c45f150' },
  { seed: 'ef58538b8d23f87732ea63b02b4fa0f4873360e2841928cd60dd4cee8cc0d4c9', eseed: '22a96188d032675c8ac850933c7aff1533b94c834adbb69c6115bad4692d8619f90b0cdf8a7b9c264029ac185b70b83f2801f2f4b3f70c593ea3aeeb613a7f1b', ss: '953f7f4e8c5b5049bdc771d1dffada0dd961477d1a2ae0988baa7ea6898d893f' },
];

describe('X-Wing: official draft-06 known-answer vectors', () => {
  it.each(KAT.map((v, i) => [i + 1, v] as const))('vector %i: keygen, derandomized encapsulation and decapsulation', (_n, v) => {
    const { publicKey, secretKey } = xwingKeygen(hexToBytes(v.seed));
    const { cipherText, sharedSecret } = xwingEncapsulate(publicKey, hexToBytes(v.eseed));
    expect(bytesToHex(sharedSecret)).toBe(v.ss);
    expect(bytesToHex(xwingDecapsulate(cipherText, secretKey))).toBe(v.ss);
    if ('pkTail' in v) {
      expect(bytesToHex(publicKey).slice(-64)).toBe(v.pkTail);
      expect(bytesToHex(cipherText).slice(0, 64)).toBe(v.ctHead);
      expect(bytesToHex(cipherText).slice(-64)).toBe(v.ctTail);
    }
  });
});

describe('X-Wing (draft-06 construction)', () => {
  it('has the draft sizes', () => {
    const { publicKey, secretKey } = xwingKeygen(seed(1));
    expect(publicKey.length).toBe(XWING_SIZES.publicKey);
    expect(secretKey.length).toBe(32);
    const { cipherText, sharedSecret } = xwingEncapsulate(publicKey);
    expect(cipherText.length).toBe(XWING_SIZES.cipherText);
    expect(sharedSecret.length).toBe(32);
  });

  it('both sides agree, and keygen is deterministic from the seed', () => {
    const a = xwingKeygen(seed(7));
    const b = xwingKeygen(seed(7));
    expect(bytesToHex(a.publicKey)).toBe(bytesToHex(b.publicKey));
    const { cipherText, sharedSecret } = xwingEncapsulate(a.publicKey);
    expect(bytesToHex(xwingDecapsulate(cipherText, a.secretKey))).toBe(bytesToHex(sharedSecret));
  });

  it('a different recipient, or an altered ciphertext, gives an unrelated secret', () => {
    const a = xwingKeygen(seed(2));
    const b = xwingKeygen(seed(3));
    const { cipherText, sharedSecret } = xwingEncapsulate(a.publicKey);
    expect(bytesToHex(xwingDecapsulate(cipherText, b.secretKey))).not.toBe(bytesToHex(sharedSecret));
    for (const at of [0, 500, 1087, 1088, 1119]) {
      const t = Uint8Array.from(cipherText);
      t[at] ^= 1;
      expect(bytesToHex(xwingDecapsulate(t, a.secretKey))).not.toBe(bytesToHex(sharedSecret));
    }
  });

  it('is deterministic for a fixed eseed (for vector tests) and fresh otherwise', () => {
    const a = xwingKeygen(seed(4));
    const e = new Uint8Array(64).fill(9);
    expect(bytesToHex(xwingEncapsulate(a.publicKey, e).sharedSecret)).toBe(bytesToHex(xwingEncapsulate(a.publicKey, e).sharedSecret));
    expect(bytesToHex(xwingEncapsulate(a.publicKey).cipherText)).not.toBe(bytesToHex(xwingEncapsulate(a.publicKey).cipherText));
  });

  it('refuses malicious public keys and ciphertexts (low-order X25519, ML-KEM modulus check)', () => {
    const a = xwingKeygen(seed(6));
    const lowOrder = Uint8Array.from(a.publicKey);
    lowOrder.fill(0, 1184);
    expect(() => xwingEncapsulate(lowOrder)).toThrow();
    const badM = Uint8Array.from(a.publicKey);
    badM[0] = 0xff;
    badM[1] = 0xff;
    expect(() => xwingEncapsulate(badM)).toThrow(/modulus/);
    // A ciphertext whose X25519 part is a low-order point throws instead of yielding a key:
    // callers must treat a throw as "no key" (the envelope never reaches this with peer input unchecked).
    const { cipherText } = xwingEncapsulate(a.publicKey);
    const badCt = Uint8Array.from(cipherText);
    badCt.fill(0, 1088);
    expect(() => xwingDecapsulate(badCt, a.secretKey)).toThrow();
  });

  it('refuses wrong lengths', () => {
    const a = xwingKeygen(seed(5));
    expect(() => xwingKeygen(new Uint8Array(31))).toThrow();
    expect(() => xwingEncapsulate(new Uint8Array(1215))).toThrow();
    expect(() => xwingDecapsulate(new Uint8Array(1119), a.secretKey)).toThrow();
  });
});

function keys() {
  const a = xwingKeygen(seed(11));
  const { cipherText, sharedSecret } = xwingEncapsulate(a.publicKey);
  const transcript = sha256(cipherText);
  return {
    sender: deriveConversationKey(sharedSecret, transcript),
    receiver: deriveConversationKey(xwingDecapsulate(cipherText, a.secretKey), transcript),
  };
}

const CHECK = Buffer.alloc(32, 7).toString('base64');
const CTX = { conversation: 'conversation-0001', epoch: 3, check: CHECK };
const PHONE = 'installPhone0001';
const LAPTOP = 'installLaptop001';

describe('envelope', () => {
  it('round-trips, and both sides derive the same conversation key', async () => {
    const k = keys();
    expect(bytesToHex(k.sender)).toBe(bytesToHex(k.receiver));
    const tx = new SendingChain(k.sender, PHONE, CTX);
    const rx = new ReceivingChain(k.receiver, PHONE, CTX);
    for (const text of ['hola', '', 'ünïcödé ✓', 'x'.repeat(10_000)]) {
      const r = await rx.decrypt(await tx.encrypt(enc.encode(text)));
      expect(r.ok && dec.decode(r.plaintext)).toBe(text);
    }
  });

  it('two installations of the same person never use the same (key, iv)', () => {
    const k = keys().sender;
    const seen = new Set<string>();
    for (const inst of [PHONE, LAPTOP]) {
      let ck = initialChainKey(k, inst);
      for (let i = 0; i < 500; i++) {
        const m = hkdf(sha256, ck, undefined, utf8ToBytes('hl.pq.msg'), 44);
        const id = bytesToHex(m);
        expect(seen.has(id)).toBe(false);
        seen.add(id);
        ck = hkdf(sha256, ck, undefined, utf8ToBytes('hl.pq.next'), 32);
      }
    }
    expect(seen.size).toBe(1000);
  });

  it('concurrent sends from one installation take distinct indexes', async () => {
    const k = keys();
    const tx = new SendingChain(k.sender, PHONE, CTX);
    const outs = await Promise.all(Array.from({ length: 20 }, (_, i) => tx.encrypt(enc.encode(String(i)))));
    const idx = outs.map((o) => parseEnvelope(o)!.i).sort((a, b) => a - b);
    expect(idx).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it('accepts out of order within MAX_SKIP, once each; refuses replays', async () => {
    const k = keys();
    const tx = new SendingChain(k.sender, PHONE, CTX);
    const rx = new ReceivingChain(k.receiver, PHONE, CTX);
    const msgs = await Promise.all([0, 1, 2, 3].map((i) => tx.encrypt(enc.encode('m' + i))));
    for (const i of [3, 0, 2, 1]) {
      const r = await rx.decrypt(msgs[i]);
      expect(r.ok && dec.decode(r.plaintext)).toBe('m' + i);
    }
    expect(rx.skippedCount).toBe(0);
    for (const m of msgs) {
      const r = await rx.decrypt(m);
      expect(r).toEqual({ ok: false, reason: 'replay' });
    }
  });

  it('concurrent decrypts on one chain each succeed once (no lost or doubled keys)', async () => {
    const k = keys();
    const tx = new SendingChain(k.sender, PHONE, CTX);
    const rx = new ReceivingChain(k.receiver, PHONE, CTX);
    const msgs = await Promise.all(Array.from({ length: 12 }, (_, i) => tx.encrypt(enc.encode('c' + i))));
    const order = [5, 0, 11, 3, 3, 7, 1, 2, 10, 4, 6, 9, 8, 0];
    const res = await Promise.all(order.map((i) => rx.decrypt(msgs[i])));
    const ok = res.filter((r) => r.ok).map((r) => (r.ok ? dec.decode(r.plaintext) : ''));
    expect(new Set(ok).size).toBe(12);
    expect(ok.length).toBe(12);
    expect(res.filter((r) => !r.ok).every((r) => !r.ok && r.reason === 'replay')).toBe(true);
    expect(rx.skippedCount).toBe(0);
  });

  it('refuses a counter further ahead than MAX_SKIP without deriving anything', async () => {
    const k = keys();
    const rx = new ReceivingChain(k.receiver, PHONE, CTX);
    const forged = JSON.stringify({ type: 'hl.pq', version: 2, from: PHONE, epoch: CTX.epoch, check: CHECK, i: MAX_SKIP + 1, ct: 'A'.repeat(32) });
    expect(await rx.decrypt(forged)).toEqual({ ok: false, reason: 'too-far-ahead' });
    const huge = JSON.stringify({ type: 'hl.pq', version: 2, from: PHONE, epoch: CTX.epoch, check: CHECK, i: Number.MAX_SAFE_INTEGER, ct: 'A'.repeat(32) });
    expect(await rx.decrypt(huge)).toEqual({ ok: false, reason: 'too-far-ahead' });
  });

  it('a forged or altered message changes no state', async () => {
    const k = keys();
    const tx = new SendingChain(k.sender, PHONE, CTX);
    const rx = new ReceivingChain(k.receiver, PHONE, CTX);
    const m0 = await tx.encrypt(enc.encode('first'));
    const e = parseEnvelope(m0)!;
    const bytes = Uint8Array.from(atob(e.ct), (c) => c.charCodeAt(0));
    bytes[0] ^= 1;
    const tampered = JSON.stringify({ ...e, ct: btoa(String.fromCharCode(...bytes)) });
    expect(await rx.decrypt(tampered)).toEqual({ ok: false, reason: 'auth' });
    // A forged index 5 must not create skipped keys or move the chain.
    const forged = JSON.stringify({ ...e, i: 5 });
    expect(await rx.decrypt(forged)).toEqual({ ok: false, reason: 'auth' });
    expect(rx.skippedCount).toBe(0);
    const r = await rx.decrypt(m0);
    expect(r.ok && dec.decode(r.plaintext)).toBe('first');
  });

  it('binds the conversation, the epoch and the sending installation', async () => {
    const k = keys();
    const tx = new SendingChain(k.sender, PHONE, CTX);
    const m = await tx.encrypt(enc.encode('x'));
    expect(await new ReceivingChain(k.receiver, PHONE, { ...CTX, conversation: 'conversation-0002' }).decrypt(m)).toEqual({ ok: false, reason: 'auth' });
    expect(await new ReceivingChain(k.receiver, PHONE, { ...CTX, epoch: 4 }).decrypt(m)).toEqual({ ok: false, reason: 'wrong-epoch' });
    expect(await new ReceivingChain(k.receiver, PHONE, { ...CTX, check: Buffer.alloc(32, 8).toString('base64') }).decrypt(m)).toEqual({ ok: false, reason: 'wrong-epoch' });
    expect(await new ReceivingChain(k.receiver, LAPTOP, CTX).decrypt(m)).toEqual({ ok: false, reason: 'wrong-sender' });
    // The laptop's chain with the phone's id in "from" (impersonation) does not decrypt.
    const lap = new SendingChain(k.sender, LAPTOP, CTX);
    const spoof = JSON.stringify({ ...parseEnvelope(await lap.encrypt(enc.encode('y')))!, from: PHONE });
    expect(await new ReceivingChain(k.receiver, PHONE, CTX).decrypt(spoof)).toEqual({ ok: false, reason: 'auth' });
  });

  it('forgets skipped keys after MAX_SKIP_AGE_MS', async () => {
    const k = keys();
    let now = 1_000_000;
    const tx = new SendingChain(k.sender, PHONE, CTX);
    const rx = new ReceivingChain(k.receiver, PHONE, CTX, () => now);
    const m0 = await tx.encrypt(enc.encode('late'));
    const m1 = await tx.encrypt(enc.encode('on time'));
    expect((await rx.decrypt(m1)).ok).toBe(true);
    expect(rx.skippedCount).toBe(1);
    now += MAX_SKIP_AGE_MS + 1;
    expect(await rx.decrypt(m0)).toEqual({ ok: false, reason: 'replay' });
    expect(rx.skippedCount).toBe(0);
  });

  it('an MLS exporter secret, when present, changes the key', () => {
    const ss = new Uint8Array(32).fill(1);
    const t = new Uint8Array(32).fill(2);
    expect(bytesToHex(deriveConversationKey(ss, t))).not.toBe(bytesToHex(deriveConversationKey(ss, t, new Uint8Array(32).fill(3))));
  });
});

describe('parseEnvelope and downgrade', () => {
  it('refuses hostile input without throwing', () => {
    const ok = JSON.stringify({ type: 'hl.pq', version: 2, from: PHONE, epoch: 0, check: CHECK, i: 0, ct: 'A'.repeat(32) });
    expect(parseEnvelope(ok)).not.toBeNull();
    const bad = [
      undefined, 5, '', '{', ok.replace('"version":2', '"version":1'), ok.replace(CHECK, 'AAAA'), ok.replace(CHECK, ''), ok.replace('"i":0', '"i":-1'), ok.replace('"i":0', '"i":1.5'),
      ok.replace(PHONE, 'short'), ok.replace('"ct":"', '"ct":"!'), ok.replace('}', ',"x":1}'), ok.replace('"type":"hl.pq",', '"type":"hl.pq","__proto__":{},'),
      ok.replace('"i":0', '"i":1e400'), 'x'.repeat(200_000),
    ];
    for (const b of bad) {
      expect(() => parseEnvelope(b)).not.toThrow();
      expect(parseEnvelope(b)).toBeNull();
    }
  });

  it('a plain message after the layer is on is flagged, never shown as normal', () => {
    const env = JSON.stringify({ type: 'hl.pq', version: 2, from: PHONE, epoch: 0, check: CHECK, i: 0, ct: 'A'.repeat(32) });
    expect(classifyIncoming(env, true)).toBe('pq');
    expect(classifyIncoming('hello', false)).toBe('plain');
    expect(classifyIncoming('hello', true)).toBe('plain-after-pq');
  });
});
