/**
 * lib/document/legacy-id.ts: the same identifier ZKPassport gives, so the accounts of today are recognised.
 * Compared with ZKPassport's own functions (its package is still installed) and with a value from its circuits.
 */
import { describe, expect, it } from 'vitest';
import * as zk from '@zkpassport/utils';
import * as asn1js from 'asn1js';
import { sign, verify } from 'node:crypto';
import fixture from '@/test/fixtures/document/openssl.json';
import { ANNA, Country, der, dg1Of, ec, rootsOf, rsa, td3, type SignWith } from '@/test/helpers/document-maker';
import { canonicalSignature, legacyIdentifier, packFields, poseidon2 } from '@/lib/document/legacy-id';
import { openSod } from '@/lib/document/sod';
import { verifyDocument } from '@/lib/document/verify';
import { PERSONHOOD_SCOPE, personhoodDomain } from '@/lib/personhood/config';

const dg1 = dg1Of(td3(ANNA));
const dg2 = der(0x75, Buffer.alloc(64, 1));
const where = { domain: personhoodDomain(''), scope: PERSONHOOD_SCOPE };
const pad = (b: Uint8Array, n: number) => [...b, ...new Array(n - b.length).fill(0)];

describe('the identifier of accounts verified before', () => {
  it('Poseidon2 is the one of the circuits (their test_calculate_scoped_nullifier)', async () => {
    expect(await (await poseidon2())([1n, 2n, 3n])).toBe(0x23864adb160dddf590f1d3303683ebcb914f828e2635f6e85a32f0a1aecd3dd8n);
  });

  it('equals what ZKPassport computes, for every signature in the reference documents', async () => {
    const p2 = await poseidon2();
    for (const d of fixture.documents) {
      const so = openSod(Buffer.from(d.sod, 'base64'));
      const g1 = Buffer.from(fixture.dg1, 'base64');
      const mine = await legacyIdentifier({ dg1: g1, eContent: so.eContent, signature: so.signature, signerKey: so.signer.publicKey, ...where });
      const curve = so.signer.publicKey.asymmetricKeyDetails?.namedCurve;
      const size = curve ? { prime256v1: 32, secp384r1: 48, secp521r1: 66, brainpoolP256r1: 32, brainpoolP384r1: 48, brainpoolP512r1: 64 }[curve]! : 0;
      const order = curve ? ORDER[curve] : 0n;
      const signature = curve ? (zk as any).processECDSASignature([...so.signature], size, { n: order }) : [...so.signature];
      const own = await (zk as any).calculatePrivateNullifier(zk.Binary.from(pad(g1, 95)), zk.Binary.from(pad(so.eContent, 700)), zk.Binary.from(signature));
      const theirs = await p2([own.toBigInt(), BigInt((zk as any).getServiceScopeHash(where.domain)), BigInt((zk as any).getServiceSubscopeHash(where.scope))]);
      expect(mine, d.name).toBe(theirs.toString(10));
    }
  }, 60_000);

  it('fields are packed 31 bytes at a time in the order of the circuits', () => {
    const b = Uint8Array.from({ length: 95 }, (_, i) => i + 1);
    expect(packFields(b)).toEqual((zk as any).packBeBytesIntoFields(b, 31).map((x: string) => BigInt(x)));
  });
});

/** The other signature that verifies for the same document: (r, n - s). */
function twin(sig: Uint8Array, n: bigint): Buffer {
  const v = (asn1js.fromBER(new Uint8Array(sig).slice().buffer).result as any).valueBlock.value.map((x: any) => BigInt('0x' + Buffer.from(x.valueBlock.valueHexView).toString('hex')));
  const int = (x: bigint) => {
    const h = x.toString(16);
    const b = Buffer.from(h.length % 2 ? '0' + h : h, 'hex');
    return der(2, b[0] & 0x80 ? Buffer.concat([Buffer.from([0]), b]) : b);
  };
  return der(0x30, int(v[0]), int(n - v[1]));
}

describe('A19: a signature on a curve has a twin', () => {
  it('both are accepted as signatures, and both name the same document', async () => {
    const curves = ['prime256v1', 'secp384r1', 'secp521r1', 'brainpoolP256r1', 'brainpoolP320r1', 'brainpoolP384r1', 'brainpoolP512r1'];
    for (const curve of curves) {
      const key = ec(curve);
      const data = Buffer.from('signed');
      const sig = sign('sha256', data, key.privateKey);
      const other = twin(sig, ORDER[curve]);
      expect(verify('sha256', data, key.publicKey, other), curve).toBe(true); // it is real
      expect(Buffer.from(canonicalSignature(key.publicKey, other)).equals(Buffer.from(canonicalSignature(key.publicKey, sig))), curve).toBe(true);
    }
  }, 60_000);

  it('end to end: two different files, one identifier', async () => {
    const signer: SignWith = { key: ec('secp384r1'), hash: 'sha384' };
    const c = new Country('ES', { key: rsa(3072), hash: 'sha256' }, signer);
    const sod = c.sod({ 1: dg1, 2: dg2 });
    const so = openSod(sod);
    const other = twin(so.signature, ORDER.secp384r1);
    if (other.length !== so.signature.length) return; // the twin is now and then a byte shorter or longer; the case above covers it
    const at = sod.lastIndexOf(Buffer.from(so.signature));
    const mirrored = Buffer.concat([sod.subarray(0, at), other, sod.subarray(at + other.length)]);
    expect(mirrored.equals(sod)).toBe(false);
    const check = (x: Buffer) => verifyDocument({ sod: x, dg1, dg14: null, dg15: null, chipSignature: null }, { challenge: new Uint8Array(8), roots: rootsOf(c), now: new Date('2026-12-24') });
    const [a, b] = [check(sod), check(mirrored)];
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    const id = (s: typeof a.document.security) => legacyIdentifier({ dg1, eContent: s.eContent, signature: s.signature, signerKey: s.signer.publicKey, ...where });
    expect(await id(b.document.security)).toBe(await id(a.document.security));
  }, 60_000);
});

const ORDER: Record<string, bigint> = {
  prime256v1: 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n,
  secp384r1: 0xffffffffffffffffffffffffffffffffffffffffffffffffc7634d81f4372ddf581a0db248b0a77aecec196accc52973n,
  secp521r1: 0x1fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffa51868783bf2f966b7fcc0148f709a5d03bb5c9b8899c47aebb6fb71e91386409n,
  brainpoolP256r1: 0xa9fb57dba1eea9bc3e660a909d838d718c397aa3b561a6f7901e0e82974856a7n,
  brainpoolP320r1: 0xd35e472036bc4fb7e13c785ed201e065f98fcfa5b68f12a32d482ec7ee8658e98691555b44c59311n,
  brainpoolP384r1: 0x8cb91e82a3386d280f5d6f7e50e641df152f7109ed5456b31f166e6cac0425a7cf3ab6af6b7fc3103b883202e9046565n,
  brainpoolP512r1: 0xaadd9db8dbe9c48b3fd4e6ae33c9fc07cb308db3b3c9d20ed6639cca70330870553e5c414ca92619418661197fac10471db1d381085ddaddb58796829ca90069n,
};
