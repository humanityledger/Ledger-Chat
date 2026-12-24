/**
 * An invented country that issues documents, for the tests of lib/document. Every key is made when the
 * test runs and is lost when it ends; the holder is the specimen ICAO prints in Doc 9303 (Anna Maria
 * Eriksson, Utopia). No real document, key or person is here.
 *
 * It can also misbehave on purpose, piece by piece, which a well-made tool such as `openssl cms` refuses to do.
 */
import { constants, createHash, generateKeyPairSync, privateEncrypt, randomBytes, sign as rawSign, type KeyObject } from 'node:crypto';
import { checkDigit } from '@/lib/document/mrz';
import { readRoots, type RootEntry } from '@/lib/document/roots';

export const der = (tag: number, ...parts: Uint8Array[]): Buffer => {
  const b = Buffer.concat(parts);
  const l = b.length;
  const len = l < 128 ? [l] : l < 256 ? [0x81, l] : l < 65536 ? [0x82, l >> 8, l & 255] : [0x83, l >> 16, (l >> 8) & 255, l & 255];
  return Buffer.concat([Buffer.from([tag, ...len]), b]);
};
export const oid = (s: string): Buffer => {
  const [a, b, ...rest] = s.split('.').map(Number);
  const out = [a * 40 + b];
  for (const n of rest) {
    const x = [n & 0x7f];
    for (let v = Math.floor(n / 128); v > 0; v = Math.floor(v / 128)) x.unshift((v & 0x7f) | 0x80);
    out.push(...x);
  }
  return der(6, Buffer.from(out));
};
const int = (n: number | Buffer) => {
  const b = typeof n === 'number' ? Buffer.from([n]) : n;
  return der(2, b[0] & 0x80 ? Buffer.concat([Buffer.from([0]), b]) : b);
};
const NULL = Buffer.from([5, 0]);
export const HASH_OID: Record<string, string> = { sha1: '1.3.14.3.2.26', sha256: '2.16.840.1.101.3.4.2.1', sha384: '2.16.840.1.101.3.4.2.2', sha512: '2.16.840.1.101.3.4.2.3' };
const RSA_OID: Record<string, string> = { sha1: '1.2.840.113549.1.1.5', sha256: '1.2.840.113549.1.1.11', sha384: '1.2.840.113549.1.1.12', sha512: '1.2.840.113549.1.1.13' };
const EC_OID: Record<string, string> = { sha1: '1.2.840.10045.4.1', sha256: '1.2.840.10045.4.3.2', sha384: '1.2.840.10045.4.3.3', sha512: '1.2.840.10045.4.3.4' };

export interface Pair { publicKey: KeyObject; privateKey: KeyObject }
export const rsa = (bits: number): Pair => generateKeyPairSync('rsa', { modulusLength: bits });
export const ec = (curve: string, explicit = false): Pair => generateKeyPairSync('ec', { namedCurve: curve, paramEncoding: explicit ? 'explicit' : 'named' });

export interface SignWith { key: Pair; hash: string; pss?: boolean; /** Salt written in the parameters, when it should not be the one used. */ claimedSalt?: number }
function algorithm(s: SignWith): Buffer {
  if (s.key.privateKey.asymmetricKeyType === 'ec') return der(0x30, oid(EC_OID[s.hash]));
  if (!s.pss) return der(0x30, oid(RSA_OID[s.hash]), NULL);
  const h = der(0x30, oid(HASH_OID[s.hash]), NULL);
  const salt = s.claimedSalt ?? createHash(s.hash).digest().length;
  return der(0x30, oid('1.2.840.113549.1.1.10'), der(0x30, der(0xa0, h), der(0xa1, der(0x30, oid('1.2.840.113549.1.1.8'), h)), der(0xa2, int(salt))));
}
function sign(s: SignWith, data: Uint8Array): Buffer {
  const key = s.key.privateKey;
  return rawSign(s.hash, data, s.pss ? { key, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: createHash(s.hash).digest().length } : key);
}

const utc = (d: Date) => {
  const z = d.toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z';
  return d.getUTCFullYear() < 2050 ? der(0x17, Buffer.from(z.slice(2))) : der(0x18, Buffer.from(z));
};
const name = (c: string, cn: string) => der(0x30, der(0x31, der(0x30, oid('2.5.4.6'), der(0x13, Buffer.from(c)))), der(0x31, der(0x30, oid('2.5.4.3'), der(0x0c, Buffer.from(cn)))));

export interface CertOptions { subjectCountry?: string; issuerCountry?: string; cn?: string; issuerCn?: string; from?: Date; to?: Date; ca?: boolean; keyUsage?: number | null; serial?: Buffer; spki?: Buffer }
export const KU = { digitalSignature: 0x80, keyCertSign: 0x04, cRLSign: 0x02 };
export function certificate(subject: Pair, issuer: SignWith, o: CertOptions = {}): Buffer {
  const ext: Buffer[] = [];
  if (o.ca) ext.push(der(0x30, oid('2.5.29.19'), Buffer.from([1, 1, 0xff]), der(4, der(0x30, Buffer.from([1, 1, 0xff]), int(0)))));
  if (o.keyUsage !== null) {
    const bits = o.keyUsage ?? (o.ca ? KU.keyCertSign | KU.cRLSign : KU.digitalSignature);
    let unused = 0;
    while (unused < 7 && !((bits >> unused) & 1)) unused++;
    ext.push(der(0x30, oid('2.5.29.15'), Buffer.from([1, 1, 0xff]), der(4, der(3, Buffer.from([unused, bits])))));
  }
  const tbs = der(0x30,
    der(0xa0, int(2)), int(o.serial ?? Buffer.concat([Buffer.from([0x11]), randomBytes(7)])), algorithm(issuer),
    name(o.issuerCountry ?? o.subjectCountry ?? 'ES', o.issuerCn ?? 'CSCA'),
    der(0x30, utc(o.from ?? new Date('2026-01-01')), utc(o.to ?? new Date('2040-01-01'))),
    name(o.subjectCountry ?? 'ES', o.cn ?? (o.ca ? 'CSCA' : 'Document signer')),
    o.spki ?? (subject.publicKey.export({ format: 'der', type: 'spki' }) as Buffer),
    der(0xa3, der(0x30, ...ext)));
  return der(0x30, tbs, algorithm(issuer), der(3, Buffer.from([0]), sign(issuer, tbs)));
}

const pad = (s: string, n: number) => (s + '<'.repeat(n)).slice(0, n);
export interface Holder { surname: string; given: string; number: string; issuer: string; nationality: string; birth: string; sex: string; expiry: string; optional?: string }
export const ANNA: Holder = { surname: 'ERIKSSON', given: 'ANNA<MARIA', number: 'L898902C3', issuer: 'ESP', nationality: 'ESP', birth: '740812', sex: 'F', expiry: '320415' };
export function td3(h: Holder): string {
  const num = pad(h.number, 9), opt = pad(h.optional ?? '', 14);
  const b = num + checkDigit(num) + pad(h.nationality, 3) + h.birth + checkDigit(h.birth) + h.sex + h.expiry + checkDigit(h.expiry) + opt + checkDigit(opt);
  return pad('P<' + pad(h.issuer, 3) + h.surname + (h.given ? '<<' + h.given : ''), 44) + b + checkDigit(b.slice(0, 10) + b.slice(13, 20) + b.slice(21, 43));
}
export function td1(h: Holder): string {
  const long = h.number.length > 9;
  const a = 'ID' + pad(h.issuer, 3) + h.number.slice(0, 9).padEnd(9, '<') + (long ? '<' + pad(h.number.slice(9) + checkDigit(h.number), 15) : checkDigit(pad(h.number, 9)) + pad(h.optional ?? '', 15));
  const b = h.birth + checkDigit(h.birth) + h.sex + h.expiry + checkDigit(h.expiry) + pad(h.nationality, 3) + '<'.repeat(11);
  return a + b + checkDigit(a.slice(5) + b.slice(0, 7) + b.slice(8, 15) + b.slice(18, 29)) + pad(h.surname + (h.given ? '<<' + h.given : ''), 30);
}
export const dg1Of = (zone: string) => der(0x61, Buffer.concat([Buffer.from([0x5f, 0x1f, zone.length]), Buffer.from(zone, 'latin1')]));

export interface SodOptions {
  signWith?: SignWith; ldsHash?: string; digest?: string; certs?: Buffer[]; signerInfos?: number;
  contentType?: string; dropContentType?: boolean; messageDigest?: Buffer; econtentType?: string; duplicate?: number;
}
export class Country {
  readonly root: SignWith;
  readonly signer: SignWith;
  readonly rootDer: Buffer;
  readonly signerDer: Buffer;
  constructor(readonly code = 'ES', root: SignWith = { key: rsa(3072), hash: 'sha256' }, signer: SignWith = { key: ec('secp384r1'), hash: 'sha384' }, rootOptions: CertOptions = {}, signerOptions: CertOptions = {}) {
    this.root = root;
    this.signer = signer;
    this.rootDer = certificate(root.key, root, { ca: true, subjectCountry: code, from: new Date('2020-01-01'), ...rootOptions });
    this.signerDer = certificate(signer.key, root, { subjectCountry: code, ...signerOptions });
  }
  entry(): RootEntry {
    return { country: this.code, sha256: createHash('sha256').update(this.rootDer).digest('hex'), der: this.rootDer.toString('base64'), source: 'test', added: '2026-12-24' };
  }
  sod(groups: Record<number, Uint8Array>, o: SodOptions = {}): Buffer {
    const s = o.signWith ?? this.signer;
    const h = o.ldsHash ?? 'sha256';
    const one = (n: number, d: Uint8Array) => der(0x30, int(n), der(4, createHash(h).update(d).digest()));
    const list = Object.entries(groups).map(([n, d]) => one(Number(n), d));
    if (o.duplicate) list.push(one(o.duplicate, randomBytes(40)));
    const lds = der(0x30, int(0), der(0x30, oid(HASH_OID[h]), NULL), der(0x30, ...list));
    const digest = o.digest ?? s.hash;
    const type = o.econtentType ?? '2.23.136.1.1.1';
    const attrs = Buffer.concat([
      ...(o.dropContentType ? [] : [der(0x30, oid('1.2.840.113549.1.9.3'), der(0x31, oid(o.contentType ?? type)))]),
      der(0x30, oid('1.2.840.113549.1.9.4'), der(0x31, der(4, o.messageDigest ?? createHash(digest).update(lds).digest()))),
    ]);
    const signature = sign(s, der(0x31, attrs));
    const info = der(0x30, int(1), der(0x30, name(this.code, 'CSCA'), int(1)), der(0x30, oid(HASH_OID[digest]), NULL), der(0xa0, attrs), algorithm(s), der(4, signature));
    const infos = Array.from({ length: o.signerInfos ?? 1 }, () => info);
    const signed = der(0x30, int(3), der(0x31, der(0x30, oid(HASH_OID[digest]), NULL)), der(0x30, oid(type), der(0xa0, der(4, lds))), der(0xa0, ...(o.certs ?? [this.signerDer])), der(0x31, ...infos));
    return der(0x77, der(0x30, oid('1.2.840.113549.1.7.2'), der(0xa0, signed)));
  }
}
export const rootsOf = (...c: Country[]) => readRoots({ version: 1, roots: c.map((x) => x.entry()), revoked: [] });

/** A chip: it holds its key and answers challenges. */
export class Chip {
  readonly key: Pair;
  constructor(readonly kind: 'rsa' | 'ec' = 'rsa', bits = 1024) {
    this.key = kind === 'rsa' ? rsa(bits) : ec('brainpoolP256r1', true);
  }
  dg15(): Buffer { return der(0x6f, this.key.publicKey.export({ format: 'der', type: 'spki' }) as Buffer); }
  /** SecurityInfos naming plain ECDSA with SHA-256. */
  dg14(): Buffer { return der(0x6e, der(0x31, der(0x30, oid('2.23.136.1.1.5'), int(1), oid('0.4.0.127.0.7.1.1.4.1.3')))); }
  answer(challenge: Uint8Array, hash = 'sha1'): Buffer {
    if (this.kind === 'ec') return rawSign('sha256', challenge, { key: this.key.privateKey, dsaEncoding: 'ieee-p1363' });
    const k = this.key.privateKey.asymmetricKeyDetails!.modulusLength! / 8;
    const trailer = hash === 'sha1' ? [0xbc] : [{ sha256: 0x34, sha384: 0x36, sha512: 0x35 }[hash]!, 0xcc];
    const size = createHash(hash).digest().length;
    const m1 = randomBytes(k - size - trailer.length - 1);
    const f = Buffer.concat([Buffer.from([0x6a]), m1, createHash(hash).update(m1).update(challenge).digest(), Buffer.from(trailer)]);
    return privateEncrypt({ key: this.key.privateKey, padding: constants.RSA_NO_PADDING }, f);
  }
}
