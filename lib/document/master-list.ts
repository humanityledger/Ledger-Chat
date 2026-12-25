/**
 * lib/document/master-list.ts: reads a master list (ICAO Doc 9303-12 §9), a signed file in which a state
 * or ICAO publishes the roots it has collected. Used by scripts/document/read-master-list.ts, never by the
 * server: what the server trusts is deployments/document-roots.json, written by hand.
 *
 * The list is only as good as whoever signed it, so its signature is checked against a certificate whose
 * fingerprint the operator got by another route. Without that fingerprint nothing is read.
 */
import { createHash, X509Certificate } from 'node:crypto';
import { AsnConvert, OctetString } from '@peculiar/asn1-schema';
import { ContentInfo, SignedData } from '@peculiar/asn1-cms';
import { KeyUsageFlags } from '@peculiar/asn1-x509';
import { countryOf, signedBy, usesOf } from './chain';
import { DocError, refuse } from './errors';
import { hashOf, levelOfKey, type Level } from './policy';
import { checkSignature } from './signature';
import { ber, exact, sameBytes } from './sod';

const MASTER_LIST = '2.23.136.1.1.2';
const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

export interface Candidate { country: string; sha256: string; der: string; level: Level | null; from: string; to: string; problem: string | null }

export function readMasterList(file: Uint8Array, anchorSha256: string): { signedBy: string; candidates: Candidate[] } {
  if (!/^[0-9a-f]{64}$/.test(anchorSha256)) throw new Error('Give the SHA-256 of the certificate that signs the list, or of the root that appointed it.');
  const top = ber(file).valueBlock.value[1].valueBlock.value[0].valueBlock.value;
  const sd = AsnConvert.parse(AsnConvert.parse(exact(file), ContentInfo).content, SignedData);
  if (sd.encapContentInfo.eContentType !== MASTER_LIST || sd.signerInfos.length !== 1) refuse('NOT_LDS');
  const content = new Uint8Array(sd.encapContentInfo.eContent!.single!.buffer);
  const info = sd.signerInfos[0];
  const digest = hashOf(info.digestAlgorithm.algorithm);
  const claimed = info.signedAttrs?.find((a) => a.attrType === '1.2.840.113549.1.9.4') ?? refuse('SIGNED_ATTRIBUTES');
  if (!sameBytes(new Uint8Array(AsnConvert.parse(claimed.attrValues[0], OctetString).buffer), createHash(digest).update(content).digest())) refuse('MESSAGE_DIGEST');

  const inside = top.find((x) => x.idBlock.tagClass === 3 && x.idBlock.tagNumber === 0)?.valueBlock.value ?? refuse('SIGNERS');
  const certs = inside.map((c) => Uint8Array.from(c.valueBeforeDecodeView));
  const attrs = Uint8Array.from((top.at(-1)!.valueBlock.value[0].valueBlock.value.find((x) => x.idBlock.tagClass === 3 && x.idBlock.tagNumber === 0) ?? refuse('SIGNED_ATTRIBUTES')).valueBeforeDecodeView);
  attrs[0] = 0x31;
  const signature = new Uint8Array(info.signature.buffer);
  const signer = certs.find((c) => { try { return checkSignature(new X509Certificate(c).publicKey, info.signatureAlgorithm, attrs, signature, digest); } catch { return false; } }) ?? refuse('SOD_SIGNATURE');

  // The anchor is the signer itself, or a root inside the file that appointed it.
  const anchor = certs.find((c) => sha256(c) === anchorSha256) ?? refuse('UNTRUSTED_SIGNER');
  if (anchor !== signer && !signedBy(signer, new X509Certificate(anchor).publicKey)) refuse('UNTRUSTED_SIGNER');

  const list = ber(content).valueBlock.value[1].valueBlock.value;
  const candidates = list.map((x): Candidate => {
    const der = Uint8Array.from(x.valueBeforeDecodeView);
    const c = { country: '', sha256: sha256(der), der: Buffer.from(der).toString('base64'), level: null as Level | null, from: '', to: '', problem: null as string | null };
    try {
      const cert = new X509Certificate(der);
      c.country = countryOf(cert.subject);
      c.from = new Date(cert.validFrom).toISOString().slice(0, 10);
      c.to = new Date(cert.validTo).toISOString().slice(0, 10);
      const u = usesOf(der);
      if (!u.ca || u.flags === null || !(u.flags & KeyUsageFlags.keyCertSign)) c.problem = 'NOT_A_ROOT';
      else if (cert.subject !== cert.issuer) c.problem = 'LINK_CERTIFICATE';
      else {
        c.level = levelOfKey(cert.publicKey);
        if (!signedBy(der, cert.publicKey)) c.problem = 'SELF_SIGNATURE';
      }
    } catch (e) {
      c.problem = e instanceof DocError ? e.code : 'UNREADABLE';
    }
    return c;
  });
  return { signedBy: new X509Certificate(signer).subject.replace(/\n/g, ', '), candidates };
}
