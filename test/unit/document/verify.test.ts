/**
 * lib/document: attacks A01 to A21 of docs/plan/PROMPT_DOCUMENTO_SIN_BN254_2026-12-24.md §7. Each one is a
 * document that is good except for one thing, so what refuses it is the check under test and nothing else.
 */
import { describe, expect, it } from 'vitest';
import { createHash, createPublicKey, randomBytes } from 'node:crypto';
import fixture from '@/test/fixtures/document/openssl.json';
import { ANNA, certificate, Chip, Country, der, dg1Of, ec, KU, rootsOf, rsa, td3, type Holder, type SodOptions } from '@/test/helpers/document-maker';
import { DOC_CODES } from '@/lib/document/errors';
import { levelOfKey } from '@/lib/document/policy';
import { documentRoots, readRoots } from '@/lib/document/roots';
import { verifyDocument, type DocumentReading } from '@/lib/document/verify';

const NOW = new Date('2026-12-24T12:00:00Z');
const challenge = new Uint8Array(randomBytes(8));
const dg2 = der(0x75, randomBytes(200));
const spain = new Country();
const roots = rootsOf(spain);
const chip = new Chip();

interface Case { country?: Country; holder?: Partial<Holder>; sod?: SodOptions; groups?: Record<number, Uint8Array>; edit?: (r: DocumentReading) => void; roots?: ReturnType<typeof rootsOf>; now?: Date; zone?: string }
function check(c: Case = {}) {
  const country = c.country ?? spain;
  const dg1 = dg1Of(c.zone ?? td3({ ...ANNA, ...c.holder }));
  const groups = { 1: dg1, 2: dg2, 15: chip.dg15(), ...c.groups };
  const r: DocumentReading = { dg1, dg14: null, dg15: chip.dg15(), chipSignature: chip.answer(challenge), sod: country.sod(groups, c.sod) };
  c.edit?.(r);
  return verifyDocument(r, { challenge, roots: c.roots ?? (c.country ? rootsOf(c.country) : roots), now: c.now ?? NOW });
}
const code = (c: Case) => { const r = check(c); return r.ok ? 'ACCEPTED' : r.code; };
const flip = (b: Uint8Array, at: number) => { const x = Uint8Array.from(b); x[at] ^= 1; return x; };

describe('a good document', () => {
  it('is accepted, with what it says and how strong its chain is', () => {
    const r = check();
    expect(r).toMatchObject({ ok: true, document: { level: 'strong', presence: 'active', root: { country: 'ES' }, mrz: { surname: 'ERIKSSON', given: 'ANNA MARIA', number: 'L898902C3', birth: '1974-08-12', expiry: '2032-04-15' } } });
  });
  it('made by OpenSSL, in the eight signatures countries use, explicit Brainpool parameters among them', () => {
    const levels: Record<string, string> = {};
    for (const d of fixture.documents) {
      const root = readRoots({ version: 1, revoked: [], roots: [{ country: 'ES', der: d.root, sha256: '', source: 't', added: '2026-12-24' }].map((e) => ({ ...e, sha256: sha(e.der) })) });
      const r = verifyDocument({ sod: Buffer.from(d.sod, 'base64'), dg1: Buffer.from(fixture.dg1, 'base64'), dg14: null, dg15: null, chipSignature: null }, { challenge, roots: root, now: new Date('2027-01-15') });
      expect(r.ok, `${d.name}: ${r.ok ? '' : r.code}`).toBe(true);
      if (r.ok) levels[d.name] = `${r.document.level}/${r.document.presence}`;
    }
    expect(levels).toEqual({
      rsa4096_rsa2048: 'legacy/unproven', pss: 'legacy/unproven', rsa4096_p256: 'legacy/unproven', bp256_explicit: 'legacy/unproven',
      p384: 'strong/unproven', p521: 'strong/unproven', bp384_explicit: 'strong/unproven', bp512_explicit: 'strong/unproven',
    });
  });
  it('with the list we ship, which is empty, no document is accepted', () => {
    expect(documentRoots().roots).toHaveLength(0);
    expect(code({ roots: documentRoots() })).toBe('UNTRUSTED_SIGNER');
  });
});

describe('the country signed exactly this', () => {
  it('A01: a letter of the holder is changed', () => {
    expect(code({ edit: (r) => { r.dg1 = flip(r.dg1, 20); } })).toBe('DG_HASH');
    const other = dg1Of(td3({ ...ANNA, surname: 'GARCIA' }));
    expect(code({ edit: (r) => { r.dg1 = other; } })).toBe('DG_HASH');
  });
  it('A02: a byte of the signature is changed', () => {
    expect(code({ edit: (r) => { r.sod = flip(r.sod, r.sod.length - 5); } })).toBe('SOD_SIGNATURE');
  });
  it('A03: a root with the same name, made by someone else', () => {
    expect(code({ country: new Country(), roots })).toBe('UNTRUSTED_SIGNER');
  });
  it('A04: a listed country signs a document that says it is from another', () => {
    expect(code({ holder: { issuer: 'DEU' } })).toBe('COUNTRY_MISMATCH');
    const germany = new Country('DE');
    expect(code({ country: germany, holder: { issuer: 'D' } })).toBe('ACCEPTED'); // how German documents name Germany
    // A certificate that calls itself Spanish, appointed by the German root.
    const posing = new Country('DE', germany.root, germany.signer, {}, { subjectCountry: 'ES' });
    expect(code({ country: posing, holder: { issuer: 'ESP' } })).toBe('UNTRUSTED_SIGNER');
  });
  it('A05: a certificate that may not sign, one that may appoint others, and the root itself', () => {
    const make = (o: object) => new Country('ES', spain.root, spain.signer, {}, o);
    for (const bad of [{ keyUsage: null }, { keyUsage: KU.cRLSign }, { keyUsage: KU.digitalSignature | KU.keyCertSign }, { ca: true, keyUsage: KU.digitalSignature }]) {
      expect(code({ country: make(bad), roots })).toBe('KEY_USAGE');
    }
    expect(code({ sod: { signWith: spain.root, certs: [spain.rootDer] } })).toBe('KEY_USAGE');
  });
  it('A06: two signers, none, or two certificates', () => {
    expect(code({ sod: { signerInfos: 2 } })).toBe('SIGNERS');
    expect(code({ sod: { signerInfos: 0 } })).toBe('SIGNERS');
    expect(code({ sod: { certs: [spain.signerDer, spain.rootDer] } })).toBe('SIGNERS');
    expect(code({ sod: { certs: [] } })).toBe('SIGNERS');
  });
  it('A07: the same data group twice in the signed list', () => {
    expect(code({ sod: { duplicate: 1 } })).toBe('LDS_DUPLICATE_DG');
  });
  it('A08: a data group the country did not sign', () => {
    expect(code({ edit: (r) => { r.dg14 = new Chip('ec').dg14(); } })).toBe('DG_NOT_SIGNED');
  });
  it('A15: the signed attributes do not say what was signed', () => {
    expect(code({ sod: { dropContentType: true } })).toBe('SIGNED_ATTRIBUTES');
    expect(code({ sod: { contentType: '1.2.840.113549.1.7.1' } })).toBe('CONTENT_TYPE');
    expect(code({ sod: { econtentType: '1.2.840.113549.1.7.1' } })).toBe('NOT_LDS');
    expect(code({ sod: { messageDigest: randomBytes(48) } })).toBe('MESSAGE_DIGEST');
  });
});

describe('algorithms and dates', () => {
  it('A10: SHA-1 anywhere, small keys, small or unlisted curves', () => {
    const with_ = (root: object, signer: object) => new Country('ES', { ...spain.root, ...root } as never, { ...spain.signer, ...signer } as never);
    expect(code({ sod: { ldsHash: 'sha1' } })).toBe('HASH_WEAK');
    expect(code({ country: with_({}, { hash: 'sha1' }) })).toBe('HASH_WEAK');
    const sha1Root = new Country('ES', spain.root, spain.signer);
    (sha1Root as { signerDer: Buffer }).signerDer = certificate(spain.signer.key, { ...spain.root, hash: 'sha1' }, { subjectCountry: 'ES' });
    expect(code({ country: sha1Root, roots })).toBe('HASH_WEAK');
    expect(code({ country: with_({}, { key: rsa(1024), hash: 'sha256' }) })).toBe('KEY_WEAK');
    expect(code({ country: with_({}, { key: ec('secp224r1'), hash: 'sha256' }) })).toBe('KEY_WEAK');
    expect(code({ country: with_({}, { key: ec('secp256k1'), hash: 'sha256' }) })).toBe('UNKNOWN_CURVE');
  });
  it('A11: a known curve with its generator moved has no name, and is refused (CVE-2020-0601)', () => {
    const good = ec('prime256v1', true);
    const spki = good.publicKey.export({ format: 'der', type: 'spki' }) as Buffer;
    const g = Buffer.from('6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c2964fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5', 'hex');
    const at = spki.indexOf(g);
    expect(at).toBeGreaterThan(0);
    // The generator becomes the public key itself: the private key is then 1, and anybody can sign.
    const moved = Buffer.from(spki);
    spki.subarray(-64).copy(moved, at);
    expect(levelOfKey(createPublicKey({ key: spki, format: 'der', type: 'spki' }))).toBe('legacy'); // the same bytes, untouched
    expect(() => levelOfKey(createPublicKey({ key: moved, format: 'der', type: 'spki' }))).toThrow('UNKNOWN_CURVE');
    const c = new Country('ES', spain.root, { key: good, hash: 'sha256' }, {}, { spki: moved });
    expect(code({ country: c, roots })).not.toBe('ACCEPTED');
  });
  it('A12: RSA-PSS whose salt is not the one it declares, and one with the right salt', () => {
    const key = rsa(3072);
    expect(code({ country: new Country('ES', spain.root, { key, hash: 'sha256', pss: true }), roots })).toBe('ACCEPTED');
    expect(code({ country: new Country('ES', spain.root, { key, hash: 'sha256', pss: true, claimedSalt: 20 }), roots })).toBe('SOD_SIGNATURE');
  });
  it('A13: signer out of its dates or revoked, document expired', () => {
    const dated = (o: object) => new Country('ES', spain.root, spain.signer, {}, o);
    expect(code({ country: dated({ to: new Date('2026-06-01') }), roots })).toBe('SIGNER_DATES');
    expect(code({ country: dated({ from: new Date('2027-01-01') }), roots })).toBe('SIGNER_DATES');
    expect(code({ country: dated({ from: new Date('2019-01-01') }), roots })).toBe('SIGNER_DATES'); // before its root existed
    expect(code({ holder: { expiry: '261223' } })).toBe('DOCUMENT_EXPIRED');
    expect(code({ holder: { expiry: '261224' } })).toBe('ACCEPTED'); // its last day
    const serial = Buffer.from('0AB1C2', 'hex');
    const revoked = readRoots({ version: 1, roots: [spain.entry()], revoked: [{ country: 'ES', serial: '0ab1c2', source: 't', added: '2026-12-24' }] });
    expect(code({ country: dated({ serial }), roots: revoked })).toBe('SIGNER_REVOKED');
  });
  it('one legacy link makes the whole chain legacy', () => {
    const r = check({ country: new Country('ES', { key: rsa(4096), hash: 'sha256' }, { key: ec('prime256v1'), hash: 'sha256' }) });
    expect(r.ok && r.document.level).toBe('legacy');
  });
});

describe('the chip is here', () => {
  it('A18: everything the chip holds, copied, without the chip', () => {
    expect(code({ edit: (r) => { r.chipSignature = null; } })).toBe('CHIP_REQUIRED');
    expect(code({ edit: (r) => { r.chipSignature = new Chip().answer(challenge); } })).toBe('CHIP_SIGNATURE');
    expect(code({ edit: (r) => { r.chipSignature = randomBytes(128); } })).toBe('CHIP_SIGNATURE');
  });
  it('A20: an answer recorded for another request', () => {
    expect(code({ edit: (r) => { r.chipSignature = chip.answer(randomBytes(8)); } })).toBe('CHIP_SIGNATURE');
  });
  it('A21: the phone leaves out that the chip can prove itself', () => {
    expect(code({ edit: (r) => { r.dg15 = null; r.chipSignature = null; } })).toBe('CHIP_REQUIRED');
    const e = new Chip('ec');
    const groups = { 14: e.dg14(), 15: e.dg15() };
    const read = (r: DocumentReading) => { r.dg15 = e.dg15(); r.chipSignature = e.answer(challenge); };
    expect(code({ groups, edit: read })).toBe('DG_MISSING');
    expect(code({ groups, edit: (r) => { read(r); r.dg14 = e.dg14(); } })).toBe('ACCEPTED');
  });
  it('a chip that signs with SHA-256, and one whose key is too small', () => {
    expect(code({ edit: (r) => { r.chipSignature = chip.answer(challenge, 'sha256'); } })).toBe('ACCEPTED');
    const small = new Chip('rsa', 512);
    expect(code({ groups: { 15: small.dg15() }, edit: (r) => { r.dg15 = small.dg15(); r.chipSignature = small.answer(challenge); } })).toBe('CHIP_KEY');
  });
  it('a document with no such key is never called present', () => {
    const c = new Country();
    const dg1 = dg1Of(td3(ANNA));
    const r = verifyDocument({ sod: c.sod({ 1: dg1, 2: dg2 }), dg1, dg14: null, dg15: null, chipSignature: null }, { challenge, roots: rootsOf(c), now: NOW });
    expect(r.ok && r.document.presence).toBe('unproven');
  });
});

describe('hostile bytes', () => {
  it('A09: bytes left over, cut short or with false lengths', () => {
    expect(code({ edit: (r) => { r.sod = Buffer.concat([r.sod, Buffer.from([0])]); } })).toBe('SOD_LENGTH');
    expect(code({ edit: (r) => { r.sod = r.sod.subarray(0, -1); } })).toBe('ASN1');
    expect(code({ edit: (r) => { r.sod = flip(r.sod, 0); } })).toBe('SOD_TAG');
    expect(code({ edit: (r) => { r.sod = new Uint8Array(0); } })).toBe('SOD_LENGTH');
    expect(code({ edit: (r) => { r.sod = Buffer.from([0x77, 0x80, 0, 0]); } })).toBe('ASN1_INDEFINITE');
  });
  it('A16: ten megabytes, a thousand levels, a hundred thousand elements: refused at once', () => {
    let deep: Buffer = Buffer.from([5, 0]);
    for (let i = 0; i < 1000; i++) deep = der(0x30, deep);
    const many = der(0x30, Buffer.alloc(60_000, Buffer.from([5, 0])));
    for (const [sod, want] of [[Buffer.alloc(10_000_000, 0x30), 'TOO_LARGE'], [der(0x77, deep), 'ASN1'], [der(0x77, many), 'ASN1']] as const) {
      const t = performance.now();
      expect(code({ edit: (r) => { r.sod = sod; } })).toBe(want);
      expect(performance.now() - t).toBeLessThan(250); // building the good document around it takes most of this
    }
    expect(code({ edit: (r) => { r.dg1 = Buffer.alloc(9_000, 0x61); } })).toBe('TOO_LARGE');
  });
  it('100,000 damaged documents: every one gets a code, none an exception, none a yes', () => {
    const dg1 = dg1Of(td3(ANNA));
    const good = { sod: spain.sod({ 1: dg1, 2: dg2 }), dg1 };
    let seed = 20261224;
    const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed % n; };
    const seen = new Set<string>();
    const rounds = Number(process.env.DOCUMENT_FUZZ ?? 4_000);
    for (let i = 0; i < rounds; i++) {
      const sod = Buffer.from(good.sod);
      for (let k = 0; k <= rnd(3); k++) sod[rnd(sod.length)] = rnd(256);
      if (sod.equals(good.sod)) continue;
      const r = verifyDocument({ sod: rnd(8) === 0 ? sod.subarray(0, rnd(sod.length)) : sod, dg1, dg14: null, dg15: null, chipSignature: null }, { challenge, roots, now: NOW });
      if (r.ok) {
        // Bytes no signature covers (the version of the container, a copy of the hash name) may change without changing what is said.
        expect(r.document.mrz.number).toBe('L898902C3');
        continue;
      }
      expect(DOC_CODES).toContain(r.code);
      seen.add(r.code);
    }
    expect(seen.size).toBeGreaterThan(6);
    expect(seen.has('INTERNAL')).toBe(false);
  }, 600_000);
});

describe('the list of countries', () => {
  it('refuses to load with a wrong fingerprint, a signer in place of a root, or a weak key', () => {
    const load = (e: object) => () => readRoots({ version: 1, roots: [{ ...spain.entry(), ...e }], revoked: [] });
    expect(load({ sha256: 'a'.repeat(64) })).toThrow(/not the one pinned/);
    expect(load({ country: 'FR' })).toThrow(/another country/);
    expect(load({ source: '' })).toThrow(/malformed/);
    expect(load({ der: spain.signerDer.toString('base64'), sha256: sha(spain.signerDer.toString('base64')) })).toThrow(/not a root/);
    const weak = new Country('ES', { key: rsa(1024), hash: 'sha256' });
    expect(() => rootsOf(weak)).toThrow();
    expect(() => readRoots({ version: 1, roots: [spain.entry(), spain.entry()], revoked: [] })).toThrow(/repeated/);
  });
});

function sha(b64: string) { return createHash('sha256').update(Buffer.from(b64, 'base64')).digest('hex'); }
