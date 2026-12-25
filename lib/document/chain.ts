/**
 * lib/document/chain.ts: did a country we list appoint the certificate that signed this document?
 *
 * There are exactly two certificates: the signer inside the document and the root of its country, which
 * comes from our own list (lib/document/roots.ts) and never from the document. A signer can appoint no one.
 */
import type { X509Certificate } from 'node:crypto';
import { AsnConvert } from '@peculiar/asn1-schema';
import { BasicConstraints, Certificate, id_ce_basicConstraints, id_ce_keyUsage, KeyUsage, KeyUsageFlags } from '@peculiar/asn1-x509';
import { countryMatches } from './countries';
import { guarded, refuse } from './errors';
import { levelOfKey, type Level } from './policy';
import type { Root, RootList } from './roots';
import { checkSignature } from './signature';
import { ber, exact } from './sod';

/** What a certificate says it may do. The Node API does not give the key usage, so it is read here. */
export function usesOf(der: Uint8Array): { ca: boolean; flags: number | null } {
  return guarded('KEY_USAGE', () => {
    const ext = AsnConvert.parse(exact(der), Certificate).tbsCertificate.extensions ?? [];
    const get = (oid: string) => {
      const found = ext.filter((e) => e.extnID === oid);
      if (found.length > 1) refuse('KEY_USAGE');
      return found[0]?.extnValue.buffer ?? null;
    };
    const bc = get(id_ce_basicConstraints);
    const ku = get(id_ce_keyUsage);
    return { ca: bc ? AsnConvert.parse(bc, BasicConstraints).cA === true : false, flags: ku ? AsnConvert.parse(ku, KeyUsage).toNumber() : null };
  });
}

export const countryOf = (dn: string): string => /(?:^|\n)C=([A-Za-z]{2})(?:\n|$)/.exec(dn)?.[1].toUpperCase() ?? '';

/** The signature of a certificate, under our own policy: OpenSSL alone would still take SHA-1. */
export function signedBy(der: Uint8Array, issuerKey: Root['key']): boolean {
  const c = guarded('SIGNATURE_ALGORITHM', () => AsnConvert.parse(exact(der), Certificate));
  const tbs = guarded('ASN1', () => Uint8Array.from(ber(der).valueBlock.value[0].valueBeforeDecodeView));
  return checkSignature(issuerKey, c.signatureAlgorithm, tbs, new Uint8Array(c.signatureValue));
}

export interface TrustedChain { root: Root; level: Level[] }

export function verifyChain(input: { signer: X509Certificate; signerDer: Uint8Array; issuer: string; roots: RootList; now: Date }): TrustedChain {
  const { signer, signerDer, issuer, roots, now } = input;
  const country = countryOf(signer.subject) || countryOf(signer.issuer);
  // The root decides who the signer is; a certificate of another country is not even looked at.
  const candidates = roots.roots.filter((r) => r.country === country);
  const root = candidates.find((r) => signedBy(signerDer, r.key)) ?? refuse('UNTRUSTED_SIGNER');
  if (!countryMatches(root.country, issuer)) refuse('COUNTRY_MISMATCH');

  const uses = usesOf(signerDer);
  if (uses.ca || uses.flags === null || !(uses.flags & KeyUsageFlags.digitalSignature) || uses.flags & KeyUsageFlags.keyCertSign) refuse('KEY_USAGE');

  const from = new Date(signer.validFrom);
  const to = new Date(signer.validTo);
  if (!(from <= now && now <= to)) refuse('SIGNER_DATES');
  // The root may be past its signing years. What matters is that it was valid when it appointed this signer.
  if (!(root.from <= from && from <= root.to)) refuse('SIGNER_DATES');
  if (roots.revoked.has(`${root.country}:${signer.serialNumber.toUpperCase()}`)) refuse('SIGNER_REVOKED');
  return { root, level: [levelOfKey(root.key), levelOfKey(signer.publicKey)] };
}
