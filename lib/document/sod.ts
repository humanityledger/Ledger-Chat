/**
 * lib/document/sod.ts: the document security object (EF.SOD, ICAO Doc 9303-10 §4.6.2), a CMS signature
 * over the hash of every data group. This file answers one question: did the certificate inside sign
 * exactly these hashes? Whether that certificate deserves trust is lib/document/chain.ts.
 */
import * as asn1js from 'asn1js';
import { createHash, timingSafeEqual, X509Certificate } from 'node:crypto';
import { AsnConvert, OctetString } from '@peculiar/asn1-schema';
import { ContentInfo, SignedData } from '@peculiar/asn1-cms';
import { guarded, refuse } from './errors';
import { hashOf } from './policy';
import { checkSignature } from './signature';
import { guardAsn1, MAX_SOD, unwrap } from './tlv';

const SIGNED_DATA = '1.2.840.113549.1.7.2';
const LDS_SECURITY_OBJECT = '2.23.136.1.1.1';
const ATTR_CONTENT_TYPE = '1.2.840.113549.1.9.3';
const ATTR_MESSAGE_DIGEST = '1.2.840.113549.1.9.4';

type Ber = { idBlock: { tagClass: number; tagNumber: number }; valueBeforeDecodeView: Uint8Array; valueBlock: { value: Ber[]; valueDec: number; valueHexView: Uint8Array; toString(): string } };

const exact = (b: Uint8Array): ArrayBuffer => new Uint8Array(b).slice().buffer;
function ber(b: Uint8Array): Ber {
  const r = asn1js.fromBER(exact(b));
  if (r.offset !== b.length) refuse('ASN1');
  return r.result as unknown as Ber;
}
export { ber, exact };
export const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && timingSafeEqual(a, b);

export interface SecurityObject {
  signer: X509Certificate;
  /** The signer's certificate exactly as it was in the document. */
  signerDer: Uint8Array;
  /** Hash of each data group, as the country signed it. */
  hashes: ReadonlyMap<number, Uint8Array>;
  hash: 'sha256' | 'sha384' | 'sha512';
  /** For the identifier of accounts verified before (lib/document/legacy-id.ts). */
  eContent: Uint8Array;
  signature: Uint8Array;
}

const tagged = (n: number) => (x: Ber) => x.idBlock.tagClass === 3 && x.idBlock.tagNumber === n;

/**
 * The two pieces that must be the bytes that were received. A signature covers bytes, not meanings:
 * encoding either again would accept documents written the way this library writes and refuse the rest.
 */
function receivedBytes(cms: Uint8Array): { attributes: Uint8Array; certificate: Uint8Array } {
  const signedData = ber(cms).valueBlock.value[1].valueBlock.value[0].valueBlock.value;
  const attrs = signedData.at(-1)?.valueBlock.value[0]?.valueBlock.value.find(tagged(0)) ?? refuse('SIGNED_ATTRIBUTES');
  const cert = signedData.find(tagged(0))?.valueBlock.value[0] ?? refuse('SIGNERS');
  const attributes = Uint8Array.from(attrs.valueBeforeDecodeView);
  attributes[0] = 0x31; // signed as a SET, sent as [0]
  return { attributes, certificate: Uint8Array.from(cert.valueBeforeDecodeView) };
}

function readHashes(eContent: Uint8Array): Pick<SecurityObject, 'hashes' | 'hash'> {
  return guarded('LDS', () => {
    const seq = ber(eContent).valueBlock.value;
    const hash = hashOf(seq[1].valueBlock.value[0].valueBlock.toString());
    const size = { sha256: 32, sha384: 48, sha512: 64 }[hash];
    const hashes = new Map<number, Uint8Array>();
    for (const e of seq[2].valueBlock.value) {
      const n = e.valueBlock.value[0].valueBlock.valueDec;
      const h = Uint8Array.from(e.valueBlock.value[1].valueBlock.valueHexView);
      if (!Number.isInteger(n) || n < 1 || n > 16 || h.length !== size) refuse('LDS');
      if (hashes.has(n)) refuse('LDS_DUPLICATE_DG');
      hashes.set(n, h);
    }
    if (!hashes.has(1) || !hashes.has(2)) refuse('LDS'); // both are mandatory (Doc 9303-10, table 1)
    return { hashes, hash };
  });
}

export function openSod(sod: Uint8Array): SecurityObject {
  if (sod.length > MAX_SOD) refuse('TOO_LARGE');
  const cms = unwrap(sod, 0x77, 'SOD_TAG', 'SOD_LENGTH');
  guardAsn1(cms);
  const sd = guarded('NOT_SIGNED_DATA', () => {
    const ci = AsnConvert.parse(exact(cms), ContentInfo);
    if (ci.contentType !== SIGNED_DATA) refuse('NOT_SIGNED_DATA');
    return AsnConvert.parse(ci.content, SignedData);
  });
  if (sd.encapContentInfo.eContentType !== LDS_SECURITY_OBJECT) refuse('NOT_LDS');
  if (sd.signerInfos.length !== 1 || sd.certificates?.length !== 1 || !sd.certificates[0].certificate) refuse('SIGNERS');
  const eContent = guarded('NOT_LDS', () => new Uint8Array(sd.encapContentInfo.eContent!.single!.buffer));
  const info = sd.signerInfos[0];
  const digest = hashOf(info.digestAlgorithm.algorithm);

  const attribute = (oid: string): ArrayBuffer => {
    const found = info.signedAttrs?.filter((a) => a.attrType === oid) ?? [];
    if (found.length !== 1 || found[0].attrValues.length !== 1) refuse('SIGNED_ATTRIBUTES');
    return found[0].attrValues[0];
  };
  const typed = guarded('CONTENT_TYPE', () => (asn1js.fromBER(attribute(ATTR_CONTENT_TYPE)).result as unknown as Ber).valueBlock.toString());
  if (typed !== LDS_SECURITY_OBJECT) refuse('CONTENT_TYPE');
  const claimed = guarded('MESSAGE_DIGEST', () => new Uint8Array(AsnConvert.parse(attribute(ATTR_MESSAGE_DIGEST), OctetString).buffer));
  if (!sameBytes(claimed, createHash(digest).update(eContent).digest())) refuse('MESSAGE_DIGEST');

  const received = guarded('SIGNED_ATTRIBUTES', () => receivedBytes(cms));
  const signer = guarded('SIGNERS', () => new X509Certificate(received.certificate));
  const key = guarded('SIGNATURE_ALGORITHM', () => signer.publicKey);
  const signature = new Uint8Array(info.signature.buffer);
  if (!checkSignature(key, info.signatureAlgorithm, received.attributes, signature, digest)) refuse('SOD_SIGNATURE');
  return { signer, signerDer: received.certificate, eContent, signature, ...readHashes(eContent) };
}

/** The group read from the chip is the one the country signed. A group it did not sign is refused, not ignored. */
export function assertDataGroup(so: SecurityObject, n: number, bytes: Uint8Array): void {
  const h = so.hashes.get(n) ?? refuse('DG_NOT_SIGNED');
  if (!sameBytes(h, createHash(so.hash).update(bytes).digest())) refuse('DG_HASH');
}
