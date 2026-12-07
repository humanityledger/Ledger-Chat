/**
 * lib/aztec/oxide/x509.ts — the part of X.509 (RFC 5280) needed to check an AWS Nitro certificate
 * chain: a strict DER reader, the signed part, validity dates, the EC public key, issuer and subject
 * names and the CA flag. Signatures are checked with @noble/curves (P-384 and P-256, ECDSA).
 */
import { p256, p384 } from '@noble/curves/nist';
import { sha256, sha384 } from '@noble/hashes/sha2';
import { bytesToBigInt, equalBytes } from './bytes';

export class X509Error extends Error {}

interface Tlv {
  tag: number;
  /** Whole element: tag, length and value. */
  raw: Uint8Array;
  value: Uint8Array;
}

function tlv(buf: Uint8Array, off: number): [Tlv, number] {
  if (off + 2 > buf.length) throw new X509Error('Truncated DER.');
  const tag = buf[off];
  if ((tag & 0x1f) === 0x1f) throw new X509Error('Multi-byte DER tags are not expected.');
  let len = buf[off + 1];
  let p = off + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4) throw new X509Error('Unsupported DER length.');
    if (p + n > buf.length) throw new X509Error('Truncated DER.');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[p + i];
    if (len < 0x80) throw new X509Error('Non-minimal DER length.');
    p += n;
  }
  if (p + len > buf.length) throw new X509Error('DER length beyond the buffer.');
  return [{ tag, raw: buf.subarray(off, p + len), value: buf.subarray(p, p + len) }, p + len];
}

function one(buf: Uint8Array): Tlv {
  const [t, end] = tlv(buf, 0);
  if (end !== buf.length) throw new X509Error('Trailing bytes after DER.');
  return t;
}

function kids(t: Tlv): Tlv[] {
  if (!(t.tag & 0x20)) throw new X509Error('Expected a constructed DER element.');
  const out: Tlv[] = [];
  let p = 0;
  while (p < t.value.length) {
    const [k, np] = tlv(t.value, p);
    out.push(k);
    p = np;
  }
  return out;
}

function expect(t: Tlv | undefined, tag: number, what: string): Tlv {
  if (!t || t.tag !== tag) throw new X509Error(`Malformed certificate: ${what}.`);
  return t;
}

export function oid(b: Uint8Array): string {
  if (!b.length) throw new X509Error('Empty OID.');
  const parts = [Math.floor(b[0] / 40), b[0] % 40];
  let v = 0;
  for (let i = 1; i < b.length; i++) {
    v = v * 128 + (b[i] & 0x7f);
    if (!(b[i] & 0x80)) {
      parts.push(v);
      v = 0;
    }
  }
  return parts.join('.');
}

const OID = {
  ecdsaSha384: '1.2.840.10045.4.3.3',
  ecdsaSha256: '1.2.840.10045.4.3.2',
  ecPublicKey: '1.2.840.10045.2.1',
  p384: '1.3.132.0.34',
  p256: '1.2.840.10045.3.1.7',
  basicConstraints: '2.5.29.19',
};

function time(t: Tlv): Date {
  const s = new TextDecoder().decode(t.value);
  let m: RegExpMatchArray | null;
  if (t.tag === 0x17 && (m = s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/))) {
    const yy = Number(m[1]);
    return new Date(Date.UTC(yy >= 50 ? 1900 + yy : 2000 + yy, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
  }
  if (t.tag === 0x18 && (m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/))) {
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
  }
  throw new X509Error('Unsupported certificate time.');
}

export interface Certificate {
  der: Uint8Array;
  tbs: Uint8Array;
  signatureAlgorithm: string;
  /** DER ECDSA-Sig-Value. */
  signature: Uint8Array;
  issuer: Uint8Array;
  subject: Uint8Array;
  notBefore: Date;
  notAfter: Date;
  curve: 'P-384' | 'P-256';
  /** Uncompressed EC point. */
  publicKey: Uint8Array;
  /** basicConstraints cA; false when absent. */
  isCa: boolean;
}

export function parseCertificate(der: Uint8Array): Certificate {
  const cert = kids(expect(one(der), 0x30, 'certificate'));
  const tbsT = expect(cert[0], 0x30, 'signed part');
  const sigAlg = oid(expect(kids(expect(cert[1], 0x30, 'signature algorithm'))[0], 0x06, 'signature algorithm').value);
  const sigBits = expect(cert[2], 0x03, 'signature');
  if (sigBits.value[0] !== 0) throw new X509Error('Signature bit string with unused bits.');
  const tbs = kids(tbsT);
  let i = tbs[0]?.tag === 0xa0 ? 1 : 0; // [0] version
  i += 1; // serial number
  i += 1; // inner signature algorithm
  const issuer = expect(tbs[i++], 0x30, 'issuer');
  const validity = kids(expect(tbs[i++], 0x30, 'validity'));
  const subject = expect(tbs[i++], 0x30, 'subject');
  const spki = kids(expect(tbs[i++], 0x30, 'public key'));
  const alg = kids(expect(spki[0], 0x30, 'public key algorithm'));
  if (oid(expect(alg[0], 0x06, 'key type').value) !== OID.ecPublicKey) throw new X509Error('Not an EC public key.');
  const curveOid = oid(expect(alg[1], 0x06, 'curve').value);
  const curve = curveOid === OID.p384 ? 'P-384' : curveOid === OID.p256 ? 'P-256' : null;
  if (!curve) throw new X509Error('Unsupported curve.');
  const pk = expect(spki[1], 0x03, 'public key bits');
  if (pk.value[0] !== 0) throw new X509Error('Public key bit string with unused bits.');
  let isCa = false;
  for (const ext of tbs.slice(i)) {
    if (ext.tag !== 0xa3) continue;
    for (const e of kids(expect(kids(ext)[0], 0x30, 'extensions'))) {
      const parts = kids(e);
      if (oid(expect(parts[0], 0x06, 'extension id').value) !== OID.basicConstraints) continue;
      const value = expect(parts[parts.length - 1], 0x04, 'extension value');
      const bc = kids(expect(one(value.value), 0x30, 'basic constraints'));
      isCa = bc[0]?.tag === 0x01 && bc[0].value[0] === 0xff;
    }
  }
  return {
    der,
    tbs: tbsT.raw,
    signatureAlgorithm: sigAlg,
    signature: sigBits.value.subarray(1),
    issuer: issuer.raw,
    subject: subject.raw,
    notBefore: time(validity[0]),
    notAfter: time(validity[1]),
    curve,
    publicKey: pk.value.subarray(1),
    isCa,
  };
}

/** r and s of a DER ECDSA-Sig-Value. */
export function derSignature(der: Uint8Array): { r: bigint; s: bigint } {
  const seq = kids(expect(one(der), 0x30, 'ECDSA signature'));
  if (seq.length !== 2) throw new X509Error('Malformed ECDSA signature.');
  return { r: bytesToBigInt(expect(seq[0], 0x02, 'r').value), s: bytesToBigInt(expect(seq[1], 0x02, 's').value) };
}

/** ECDSA verification of `message` (hashed here) with a P-384 or P-256 key. */
export function verifyEcdsa(curve: 'P-384' | 'P-256', publicKey: Uint8Array, message: Uint8Array, sig: { r: bigint; s: bigint }, hash: 'SHA-384' | 'SHA-256'): boolean {
  const digest = hash === 'SHA-384' ? sha384(message) : sha256(message);
  try {
    const c = curve === 'P-384' ? p384 : p256;
    const compact = new c.Signature(sig.r, sig.s).toBytes('compact');
    return c.verify(compact, digest, publicKey, { lowS: false, prehash: false, format: 'compact' });
  } catch {
    return false;
  }
}

/** True when `child` is signed by `parent`'s key and names it as issuer. */
export function signedBy(child: Certificate, parent: Certificate): boolean {
  if (!equalBytes(child.issuer, parent.subject)) return false;
  const hash = child.signatureAlgorithm === OID.ecdsaSha384 ? 'SHA-384' : child.signatureAlgorithm === OID.ecdsaSha256 ? 'SHA-256' : null;
  if (!hash) return false;
  let sig: { r: bigint; s: bigint };
  try {
    sig = derSignature(child.signature);
  } catch {
    return false;
  }
  return verifyEcdsa(parent.curve, parent.publicKey, child.tbs, sig, hash);
}

export function validAt(c: Certificate, at: Date): boolean {
  return c.notBefore.getTime() <= at.getTime() && at.getTime() <= c.notAfter.getTime();
}
