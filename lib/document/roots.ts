/**
 * lib/document/roots.ts: the countries whose signature is accepted, and nobody else's.
 *
 * deployments/document-roots.json is written by hand, one entry at a time, in a pull request (§T9).
 * Lists of hundreds of roots are published by ICAO and by several states; loading one whole would mean
 * trusting every key anyone ever put in it. scripts/document/read-master-list.mjs reads such a list and
 * proposes entries. A person decides.
 *
 * It starts empty. With an empty list no document is accepted.
 */
import { createHash, X509Certificate, type KeyObject } from 'node:crypto';
import { KeyUsageFlags } from '@peculiar/asn1-x509';
import file from '../../deployments/document-roots.json';
import { countryOf, signedBy, usesOf } from './chain';
import { levelOfKey } from './policy';

export interface Root { country: string; sha256: string; key: KeyObject; from: Date; to: Date }
export interface RootList { roots: readonly Root[]; revoked: ReadonlySet<string> }

export interface RootEntry {
  country: string;
  /** SHA-256 of the DER certificate, lower-case hex. */
  sha256: string;
  /** DER, base64. */
  der: string;
  /** Where the certificate was taken from, and when. */
  source: string;
  added: string;
}
export interface RootFile { version: 1; roots: RootEntry[]; revoked: { country: string; serial: string; source: string; added: string }[] }

/** One bad entry stops the whole list: a root that cannot be read is a mistake in the file, not in a document. */
export function readRoots(f: RootFile): RootList {
  if (f?.version !== 1 || !Array.isArray(f.roots) || !Array.isArray(f.revoked)) throw new Error('document-roots: unknown format');
  const seen = new Set<string>();
  const roots = f.roots.map((e, i): Root => {
    const at = `document-roots: entry ${i} (${e?.country})`;
    if (!/^[A-Z]{2}$/.test(e.country) || !/^[0-9a-f]{64}$/.test(e.sha256) || !e.source || !/^\d{4}-\d{2}-\d{2}$/.test(e.added)) throw new Error(`${at}: malformed`);
    const der = Buffer.from(e.der, 'base64');
    if (createHash('sha256').update(der).digest('hex') !== e.sha256) throw new Error(`${at}: the certificate is not the one pinned`);
    if (seen.has(e.sha256)) throw new Error(`${at}: repeated`);
    seen.add(e.sha256);
    const c = new X509Certificate(der);
    if (countryOf(c.subject) !== e.country) throw new Error(`${at}: the certificate names another country`);
    const u = usesOf(der);
    if (!u.ca || u.flags === null || !(u.flags & KeyUsageFlags.keyCertSign)) throw new Error(`${at}: not a root`);
    levelOfKey(c.publicKey); // throws for a key below the policy
    if (c.subject === c.issuer && !signedBy(der, c.publicKey)) throw new Error(`${at}: does not sign itself`);
    return { country: e.country, sha256: e.sha256, key: c.publicKey, from: new Date(c.validFrom), to: new Date(c.validTo) };
  });
  const revoked = new Set(f.revoked.map((x) => {
    if (!/^[A-Z]{2}$/.test(x.country) || !/^[0-9A-F]+$/i.test(x.serial)) throw new Error('document-roots: malformed revocation');
    return `${x.country}:${x.serial.toUpperCase()}`;
  }));
  return { roots, revoked };
}

let loaded: RootList | null = null;
export const documentRoots = (): RootList => (loaded ??= readRoots(file as RootFile));
