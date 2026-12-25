/**
 * Accounts and documents we read ourselves (lib/personhood/chip.ts, store.ts bindPerson): the accounts of today are
 * recognised, one document opens one account by either way, and no face check means no gold tick.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import * as zk from '@zkpassport/utils';
import { randomBytes } from 'node:crypto';
import { ANNA, Country, dg1Of, ec, rootsOf, rsa, td1, td3, type Holder } from '@/test/helpers/document-maker';
import { PersonhoodDb } from '@/test/helpers/personhood-db';
import { verifyDocument, type VerifiedDocument } from '@/lib/document/verify';
import { parseMrz } from '@/lib/document/mrz';
import { docKey, documentKeyV2, normalizeBirthdate, normalizeNameTokens, personKey } from '@/lib/personhood/keys';

const mem = new PersonhoodDb();
(globalThis as any).prisma = mem.client();
const beta = { member: null as unknown };
vi.mock('@/lib/security/verifiedCaller', () => ({ getVerifiedCaller: async () => '0x' + 'a'.repeat(40) }));
vi.mock('@/lib/beta/cusdc-beta-prisma', () => ({ prismaBetaStore: { findMember: async () => beta.member, countMembers: async () => 1 } }));
const st = await import('@/lib/personhood/store');
const { chipPerson, chipCheck, rootTag } = await import('@/lib/personhood/chip');

const NOW = new Date('2026-12-24T12:00:00Z');
const SECRET = Buffer.from('test-only-secret-with-32-characters!');
const spain = new Country('ES');
const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40);
const CHIP = { method: 'chip' as const, facematch: false };

function read(h: Holder, country = spain, zone = td3): { d: VerifiedDocument; dg1: Buffer } {
  const dg1 = dg1Of(zone(h));
  const r = verifyDocument({ sod: country.sod({ 1: dg1, 2: randomBytes(64) }), dg1, dg14: null, dg15: null, chipSignature: null }, { challenge: new Uint8Array(8), roots: rootsOf(country), now: NOW });
  if (!r.ok) throw new Error(r.code);
  return { d: r.document, dg1 };
}
const keysOf = async (x: { d: VerifiedDocument; dg1: Buffer }) => chipPerson(SECRET, x.d, x.dg1);
const byChip = async (wallet: string, x: { d: VerifiedDocument; dg1: Buffer }) => {
  const k = await keysOf(x);
  return st.bindPerson(wallet, k.docKey, k.personKey, null, { ...CHIP, alsoDocKeys: k.alsoDocKeys });
};
/** What app/api/personhood/verify stores for the same document: ZKPassport's identifier and its names. */
async function byZkPassport(wallet: string, x: { d: VerifiedDocument; dg1: Buffer }, zone: string) {
  const k = await keysOf(x);
  const said = (zk as any).DisclosedData.fromDisclosedBytes([...Buffer.from(zone.padEnd(90, '\0'), 'latin1')], zone.length === 88 ? 'passport' : 'id_card');
  const pKey = personKey(SECRET, normalizeNameTokens(said.firstName, said.lastName), normalizeBirthdate(said.dateOfBirth)!);
  return st.bindPerson(wallet, k.docKey, pKey, 'Anna E.');
}

beforeEach(() => mem.reset());

describe('the person is read as ZKPassport reads them', () => {
  it('same names and birth date from the same zone, in passports and cards', () => {
    const people: Partial<Holder>[] = [{}, { given: 'MARIA<DEL<CARMEN', surname: 'GARCIA<LOPEZ' }, { given: 'JEAN<PIERRE', surname: 'D<ARC' }, { given: 'O', surname: 'NUNEZ' }, { birth: '010203' }, { birth: '260101' }, { birth: '310101' }];
    for (const p of people) for (const zone of [td3, td1]) {
      const text = zone({ ...ANNA, ...p });
      const said = (zk as any).DisclosedData.fromDisclosedBytes([...Buffer.from(text.padEnd(90, '\0'), 'latin1')], text.length === 88 ? 'passport' : 'id_card');
      const mine = parseMrz(text, NOW);
      expect(normalizeNameTokens(mine.given.split(' ')[0], mine.surname), text).toBe(normalizeNameTokens(said.firstName, said.lastName));
      const theirs = normalizeBirthdate(said.dateOfBirth);
      if (theirs) expect(mine.birth, text).toBe(theirs);
      // ZKPassport reads the ten years ahead as this century: born in 1927-1936 becomes 2027-2036 and cannot verify there.
      else expect(mine.birth, text).toBe('1931-01-01');
    }
  });
});

describe('an account verified with ZKPassport before', () => {
  it('is recognised by the same document, keeps its face check, and its document is linked under the new fingerprint', async () => {
    const x = read(ANNA), k = await keysOf(x);
    expect(await byZkPassport(A, x, td3(ANNA))).toEqual({ ok: true, already: false });
    expect(await byChip(A, x)).toEqual({ ok: true, already: true });
    expect(mem.t.document).toMatchObject([{ docKey: k.alsoDocKeys[0], wallet: A }]);
    expect(st.faceChecked(await st.bindingForWallet(A))).toBe(true);
    expect(mem.t.binding).toHaveLength(1);
  });
  it('A23: cannot open another account by chip, nor the other way round', async () => {
    const x = read(ANNA);
    await byZkPassport(A, x, td3(ANNA));
    expect(await byChip(B, x)).toMatchObject({ ok: false, code: 'DOCUMENT_TAKEN', otherWallet: '0xaaaa…aaaa' });
    mem.reset();
    await byChip(A, x);
    expect(await byZkPassport(B, x, td3(ANNA))).toMatchObject({ ok: false, code: 'DOCUMENT_TAKEN' });
  });
  it('comes back with a renewed document: same person, both documents linked, and a stranger cannot use the new one', async () => {
    await byZkPassport(A, read(ANNA), td3(ANNA));
    const renewed = read({ ...ANNA, number: 'XA1234567', expiry: '360101' });
    expect(await byChip(B, renewed)).toEqual({ ok: false, code: 'PERSON_TAKEN' }); // no address: it could be a namesake
    expect(await byChip(A, renewed)).toEqual({ ok: true, already: true });
    expect(mem.t.document).toHaveLength(2);
    expect(await byChip(B, renewed)).toMatchObject({ ok: false, code: 'DOCUMENT_TAKEN' });
  });
  it('the same number signed again (another signature, another identifier) is still the same document', async () => {
    await byChip(A, read(ANNA));
    const again = read(ANNA); // the chip was written again: ZKPassport's identifier changes, the document does not
    expect((await keysOf(again)).docKey).not.toBe((await keysOf(read(ANNA))).docKey);
    mem.t.binding[0].personKey = null; // even without the person's fingerprint
    expect(await byChip(B, again)).toMatchObject({ ok: false, code: 'DOCUMENT_TAKEN' });
  });
});

describe('people the fingerprints cannot tell apart, or can', () => {
  it('one word for a name: no person key, and the document still opens one account', async () => {
    const x = read({ ...ANNA, surname: 'SUKARNO', given: '' });
    expect((await keysOf(x)).personKey).toBeNull();
    expect(await byChip(A, x)).toEqual({ ok: true, already: false });
    expect(await byChip(B, x)).toMatchObject({ ok: false, code: 'DOCUMENT_TAKEN' });
  });
  it('two people with one name and one birth date: the second is refused and learns nothing of the first', async () => {
    await byChip(A, read(ANNA));
    expect(await byChip(B, read({ ...ANNA, number: 'ZZ9999999' }))).toEqual({ ok: false, code: 'PERSON_TAKEN' });
  });
  it('a passport and a card with the same number, and two countries with the same number, are different documents', () => {
    const of = (issuer: string, kind: string, number = 'L898902C3') => documentKeyV2(SECRET, { issuer, kind, number });
    expect(new Set([of('ESP', 'P'), of('ESP', 'I'), of('FRA', 'P'), of('ESP', 'P', 'L898902C')]).size).toBe(4);
    expect(() => documentKeyV2(SECRET, { issuer: 'ESP|P', kind: 'P', number: '1' })).toThrow();
    expect(() => documentKeyV2(SECRET, { issuer: 'ESP', kind: 'P', number: '1|2' })).toThrow();
  });
});

describe('what a chip without a face check does not give', () => {
  it('no gold tick, no verified flag; the face check adds them later and a chip never takes them away', async () => {
    const x = read(ANNA);
    mem.t.user.push({ walletAddress: A, isZkVerified: false });
    await byChip(A, x);
    await byChip(A, x);
    expect(mem.t.binding[0]).toMatchObject({ method: 'chip', facematch: false, displayName: null });
    expect(st.faceChecked(await st.bindingForWallet(A))).toBe(false);
    expect(await st.verifiedNames([A])).toEqual({});
    expect(mem.t.user[0].isZkVerified).toBe(false);
    expect(await byZkPassport(A, x, td3(ANNA))).toEqual({ ok: true, already: true });
    expect(mem.t.binding[0]).toMatchObject({ method: 'zkpassport', facematch: true });
    expect(await st.verifiedNames([A])).toEqual({ [A]: 'Anna E.' });
    expect(mem.t.user[0].isZkVerified).toBe(true);
    await byChip(A, x);
    expect(st.faceChecked(await st.bindingForWallet(A))).toBe(true);
  });
});

describe('money and the credential ask for the face', () => {
  it('an account of a chip alone gets no human credential', async () => {
    const { issueCredential } = await import('@/lib/personhood/credential');
    const x = read(ANNA);
    await byChip(A, x);
    mem.t.screening.push({ docKey: (await keysOf(x)).docKey, screenedAt: new Date(), listVersion: 1 });
    expect(await issueCredential(A, '0x' + '1'.repeat(64))).toEqual({ ok: false, code: 'NOT_VERIFIED' });
    await byZkPassport(A, x, td3(ANNA));
    expect(await issueCredential(A, '0x' + '1'.repeat(64))).not.toMatchObject({ code: 'NOT_VERIFIED' });
  });
  it('and does not send, although the beta is open to it as a member; with the face it does', async () => {
    const { recordedCusdc, cusdcBetaEntry, BETA_NOTICE_VERSION } = await import('@/lib/beta/cusdc-beta');
    const record = (await import('@/deployments/aztec-mainnet.json')).default as any;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.parse(cusdcBetaEntry(record)!.until!) - 86_400_000);
    vi.stubEnv('PERSONHOOD_REQUIRED', '');
    vi.stubEnv('NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS', JSON.stringify({ [recordedCusdc(record)!.address]: '100000000' }));
    beta.member = { walletAddress: A, revokedAt: null, noticeAckAt: new Date(), noticeVersion: BETA_NOTICE_VERSION, joinedAt: new Date() };
    const { GET } = await import('@/app/api/beta/cusdc/status/route');
    const ask = async () => { const b = await (await GET(new NextRequest('https://ledgerchat.org/api/beta/cusdc/status'))).json(); return [b.visibility, b.access]; };
    const x = read(ANNA);
    await byChip(A, x);
    expect(await ask()).toEqual(['exits', false]);
    await byZkPassport(A, x, td3(ANNA));
    expect(await ask()).toEqual(['send', true]);
    mem.down = true; // no answer from the database: no answer about sending
    expect((await GET(new NextRequest('https://ledgerchat.org/api/beta/cusdc/status'))).status).toBe(503);
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
});

describe('two at once, a suspended person, a database that fails', () => {
  it('A22: the same document twice at the same moment gives one account', async () => {
    const x = read(ANNA);
    const out = await Promise.all(Array.from({ length: 8 }, (_, i) => byChip('0x' + String(i + 1).repeat(40), x)));
    expect(out.filter((r) => r.ok)).toHaveLength(1);
    expect(mem.t.binding).toHaveLength(1);
    expect(mem.t.document).toHaveLength(1);
  });
  it('a race lost on the second fingerprint leaves no account behind', async () => {
    const x = read({ ...ANNA, surname: 'SUKARNO', given: '' }), k = await keysOf(x);
    const real = (globalThis as any).prisma.personhoodDocument.findUnique;
    (globalThis as any).prisma.personhoodDocument.findUnique = async () => null; // looked before the other wrote
    mem.t.document.push({ docKey: k.alsoDocKeys[0], wallet: B });
    expect(await byChip(A, x)).toMatchObject({ ok: false, code: 'DOCUMENT_TAKEN' });
    expect(mem.t.binding).toHaveLength(0);
    (globalThis as any).prisma.personhoodDocument.findUnique = real;
  });
  it('a suspended person gets no account by chip, whichever of the three fingerprints was kept', async () => {
    const x = read(ANNA), k = await keysOf(x);
    for (const s of [{ docKeys: [k.docKey], personKey: null }, { docKeys: k.alsoDocKeys, personKey: null }, { docKeys: [], personKey: k.personKey }]) {
      mem.reset();
      mem.t.suspension.push({ wallet: B, reason: 'test', until: null, liftedAt: null, createdAt: NOW, ...s });
      expect(await byChip(A, x)).toEqual({ ok: false, code: 'SUSPENDED' });
    }
  });
  it('no answer from the suspensions: no account', async () => {
    const real = (globalThis as any).prisma.personSuspension.findMany;
    (globalThis as any).prisma.personSuspension.findMany = async () => { throw new Error('down'); };
    expect(await byChip(A, read(ANNA))).toEqual({ ok: false, code: 'CHECK_UNAVAILABLE' });
    (globalThis as any).prisma.personSuspension.findMany = real;
  });
});

describe('a document ZKPassport has no room for', () => {
  it('is known by the new fingerprint alone; any other failure is not taken for that', async () => {
    const x = read(ANNA);
    const big = { ...x.d, security: { ...x.d.security, eContent: new Uint8Array(701) } };
    expect(await chipPerson(SECRET, big, x.dg1)).toMatchObject({ docKey: documentKeyV2(SECRET, x.d.mrz), alsoDocKeys: [] });
    await expect(chipPerson(SECRET, x.d, x.dg1, async () => { throw new Error('no hash'); })).rejects.toThrow('no hash');
  });
});

describe('the record of a check', () => {
  it('has the date, the key sizes and a tag of the root that differs between accounts', async () => {
    const x = read(ANNA), c = chipCheck(SECRET, x.d, A, NOW);
    expect(c).toMatchObject({ level: 'strong', algorithms: 'ec384,rsa3072', checkedAt: NOW });
    expect(c.root).toBe(rootTag(SECRET, spain.entry().sha256, A));
    expect(rootTag(SECRET, spain.entry().sha256, B)).not.toBe(c.root);
    expect(await st.recordChipCheck(A, c)).toBe(true);
    expect(await st.recordChipCheck(A, { ...c, level: 'legacy' })).toBe(true);
    expect(mem.t.chip).toHaveLength(1);
    expect((await st.chipCheckOf(A))?.level).toBe('legacy');
    expect(JSON.stringify(mem.t)).not.toMatch(/ERIKSSON|ANNA|L898902C3|1974|ESP|"ES"/);
  });
  it('a chain with a 256-bit curve is legacy and says so', () => {
    const c = new Country('FR', { key: rsa(4096), hash: 'sha256' }, { key: ec('prime256v1'), hash: 'sha256' });
    expect(read({ ...ANNA, issuer: 'FRA' }, c).d).toMatchObject({ level: 'legacy', algorithms: 'ec256,rsa4096' });
  });
});

it('the fingerprint of ZKPassport is the one the accounts of today have', () => {
  expect(docKey(SECRET, '123')).toBe(docKey(SECRET, ' 123 '));
});

describe('the pass of an account without a face check', () => {
  const HS = 'b'.repeat(48), key = new TextEncoder().encode(HS);
  it('opens the chat and never the paths where new money starts, whatever the chat switch says', async () => {
    const { signPersonhoodPass, verifyPersonhoodPass } = await import('@/lib/personhood/pass');
    const { ETHEREUM_ACCESS_UNTIL } = await import('@/lib/access/ethereum-wallet');
    const { middleware } = await import('@/middleware');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.parse(ETHEREUM_ACCESS_UNTIL) + 1000);
    for (const [k, v] of Object.entries({ JWT_SECRET: HS, JWT_EDDSA_PRIVATE_JWK: '', JWT_EDDSA_PUBLIC_JWK: '', PERSONHOOD_REQUIRED: '', NEXT_PUBLIC_HUMAN_GATE: '1' })) vi.stubEnv(k, v);
    const iat = Math.floor(Date.now() / 1000);
    const session = await new SignJWT({ address: A }).setProtectedHeader({ alg: 'HS256' }).setSubject(A).setIssuedAt(iat).setExpirationTime(iat + 3600).sign(key);
    const ask = async (path: string, face: boolean) => {
      const cookie = `hl_session=${session}; hl_person_pass=${await signPersonhoodPass(A, key, Date.now(), face)}`;
      const res = await middleware(new NextRequest(`https://ledgerchat.org${path}`, { headers: { cookie, 'sec-fetch-site': 'same-origin' } }));
      return res.headers.get('x-middleware-next') === '1';
    };
    for (const chatOpen of ['', 'on']) {
      vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', chatOpen);
      expect([await ask('/chat', false), await ask('/api/chat/contacts', false)]).toEqual([true, true]);
      for (const p of ['/beta', '/alpha', '/api/beta/cusdc/redeem', '/api/oxide/pilot']) {
        expect(await ask(p, false), p).toBe(false);
        expect(await ask(p, true), p).toBe(true);
      }
    }
    // Whoever does not say which pass it takes, takes only the full one.
    const doc = await signPersonhoodPass(A, key, Date.now(), false);
    expect(await verifyPersonhoodPass(doc, A, key)).toBe(false);
    expect(await verifyPersonhoodPass(doc, A, key, false)).toBe(true);
    expect(await verifyPersonhoodPass(doc, B, key, false)).toBe(false);
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
});
