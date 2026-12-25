/** lib/document/master-list.ts: a list is read only when the right hand signed it, and nothing in it is trusted by being there. */
import { describe, expect, it } from 'vitest';
import { createHash, sign } from 'node:crypto';
import { certificate, Country, der, ec, HASH_OID, oid, rsa } from '@/test/helpers/document-maker';
import { readMasterList } from '@/lib/document/master-list';

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const spain = new Country('ES'), france = new Country('FR', { key: ec('prime256v1'), hash: 'sha256' }), weak = new Country('IT', { key: rsa(1024), hash: 'sha256' });
const publisher = new Country('DE');

function list(certs: Buffer[], o: { key?: Country; changed?: boolean } = {}): Buffer {
  const p = o.key ?? publisher;
  const content = der(0x30, der(2, Buffer.from([0])), der(0x31, ...certs));
  const attrs = Buffer.concat([der(0x30, oid('1.2.840.113549.1.9.3'), der(0x31, oid('2.23.136.1.1.2'))), der(0x30, oid('1.2.840.113549.1.9.4'), der(0x31, der(4, createHash('sha384').update(content).digest())))]);
  const alg = der(0x30, oid(HASH_OID.sha384));
  const info = der(0x30, der(2, Buffer.from([1])), der(0x30, der(0x30), der(2, Buffer.from([1]))), alg, der(0xa0, attrs), der(0x30, oid('1.2.840.10045.4.3.3')), der(4, sign('sha384', der(0x31, attrs), p.signer.key.privateKey)));
  const shown = o.changed ? der(0x30, der(2, Buffer.from([0])), der(0x31, ...certs, france.rootDer)) : content;
  return der(0x30, oid('1.2.840.113549.1.7.2'), der(0xa0, der(0x30, der(2, Buffer.from([3])), der(0x31, alg), der(0x30, oid('2.23.136.1.1.2'), der(0xa0, der(4, shown))), der(0xa0, p.signerDer, p.rootDer), der(0x31, info))));
}

describe('a master list', () => {
  it('gives each certificate with its strength, or what is wrong with it', () => {
    const link = certificate(spain.root.key, france.root, { ca: true, subjectCountry: 'ES', issuerCountry: 'FR', issuerCn: 'other' });
    for (const anchor of [sha(publisher.signerDer), sha(publisher.rootDer)]) {
      const r = readMasterList(list([spain.rootDer, france.rootDer, weak.rootDer, spain.signerDer, link]), anchor);
      expect(r.signedBy).toContain('C=DE');
      expect(r.candidates.map((c) => [c.country, c.level, c.problem])).toEqual([['ES', 'strong', null], ['FR', 'legacy', null], ['IT', null, 'KEY_WEAK'], ['ES', null, 'NOT_A_ROOT'], ['ES', null, 'LINK_CERTIFICATE']]);
      expect(r.candidates[0].sha256).toBe(spain.entry().sha256);
    }
  });
  it('is refused without the fingerprint of its signer, with another one, or when a root was slipped in', () => {
    const good = list([spain.rootDer]);
    expect(() => readMasterList(good, '')).toThrow(/SHA-256/);
    expect(() => readMasterList(good, sha(spain.rootDer))).toThrow('UNTRUSTED_SIGNER');
    expect(() => readMasterList(list([spain.rootDer], { key: new Country('DE') }), sha(publisher.rootDer))).toThrow('UNTRUSTED_SIGNER');
    expect(() => readMasterList(list([spain.rootDer], { changed: true }), sha(publisher.rootDer))).toThrow('MESSAGE_DIGEST');
  });
});
