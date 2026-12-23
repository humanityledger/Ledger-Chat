/** The check a contact's phone makes of a passport proof (lib/same-person/passport.ts). Every check must fail closed. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { encryptAttachment } from '@/lib/chat/remote-attachment';
import { SAME_PERSON_SCOPE, bindingFor, buildQuery, checkPassport, fetchBlob, passportOf, type Sdk } from '@/lib/same-person/passport';
import type { PassportStatement } from '@/lib/same-person/core';

const INBOX = '1'.repeat(64), DEVICE = 'a'.repeat(64), OTHER = 'b'.repeat(64);
const SETUP = { domain: 'ledgerchat.org', devMode: false };
const good = () => ({ v: 1 as const, domain: 'ledgerchat.org', proofs: [{ name: 'facematch', proof: '00' }], queryResult: { facematch: { mode: 'strict', passed: true }, bind: { custom_data: bindingFor(INBOX, DEVICE) } } });

/** An SDK whose verify says what we tell it, and remembers what it was asked. */
function fakeSdk(answer: Record<string, unknown> | (() => never) = { verified: true, uniqueIdentifier: '0x1234', uniqueIdentifierType: 0 }) {
  const asked: any[] = [];
  const sdk: Sdk = {
    ZKPassport: class {
      constructor(readonly domain: string) {}
      createQuery() {
        const q: any = {};
        const b: any = { facematch: (m: string) => { q.facematch = { mode: m }; return b; }, bind: (k: string, v: string) => { q.bind = { ...(q.bind ?? {}), [k]: v }; return b; }, done: () => ({ query: q }) };
        return b;
      }
      async verify(args: any) { asked.push({ ...args, domain: this.domain }); if (typeof answer === 'function') answer(); return answer; }
    } as any,
  };
  return { sdk, asked };
}

describe('the check', () => {
  it('gives the document identifier when everything holds, and asks ZKPassport’s verifier for nothing', async () => {
    const { sdk, asked } = fakeSdk();
    expect(await checkPassport(good(), { inbox: INBOX, id: DEVICE, ...SETUP }, sdk)).toBe('0x1234');
    expect(asked[0]).toMatchObject({ verifierMode: 'local', scope: SAME_PERSON_SCOPE, devMode: false, domain: 'ledgerchat.org', validity: 400 * 86_400 });
    // The query is rebuilt here, from what the statement says it is about: never taken from the proof.
    expect(asked[0].originalQuery).toEqual({ facematch: { mode: 'strict' }, bind: { custom_data: `lcsp1:${INBOX}:${DEVICE}` } });
  });

  it.each([
    ['another domain', { blob: { ...good(), domain: 'evil.example' } }],
    ['no proofs', { blob: { ...good(), proofs: [] } }],
    ['another version', { blob: { ...good(), v: 2 } }],
    ['not verified', { answer: { verified: false, uniqueIdentifier: '0x1', uniqueIdentifierType: 0 } }],
    ['verified with errors', { answer: { verified: true, uniqueIdentifier: '0x1', uniqueIdentifierType: 0, queryResultErrors: { bind: {} } } }],
    ['a mock passport', { answer: { verified: true, uniqueIdentifier: '0x1', uniqueIdentifierType: 2 } }],
    ['a salted identifier', { answer: { verified: true, uniqueIdentifier: '0x1', uniqueIdentifierType: 1 } }],
    ['no identifier', { answer: { verified: true, uniqueIdentifier: '', uniqueIdentifierType: 0 } }],
    ['no live face', { blob: { ...good(), queryResult: { ...good().queryResult, facematch: { mode: 'strict', passed: false } } } }],
    ['bound to another device', { blob: { ...good(), queryResult: { ...good().queryResult, bind: { custom_data: bindingFor(INBOX, OTHER) } } } }],
    ['a verifier that throws', { answer: () => { throw new Error('bb.js'); } }],
  ])('%s: nothing', async (_name, c: any) => {
    const { sdk } = fakeSdk(c.answer);
    expect(await checkPassport(c.blob ?? good(), { inbox: INBOX, id: DEVICE, ...SETUP }, sdk)).toBeNull();
  });

  it('a mock passport is accepted only in local development', async () => {
    const { sdk } = fakeSdk({ verified: true, uniqueIdentifier: '0x9', uniqueIdentifierType: 2 });
    expect(await checkPassport(good(), { inbox: INBOX, id: DEVICE, domain: 'ledgerchat.org', devMode: true }, sdk)).toBe('0x9');
  });

  it('with the real SDK, a forged proof fails without asking anybody', async () => {
    const real = createRequire(`${process.cwd()}/package.json`)('@zkpassport/sdk') as Sdk;
    const forged = { ...good(), proofs: [{ name: 'facematch_ios', version: '0.16.0', proof: '00'.repeat(32) }] };
    expect(await checkPassport(forged, { inbox: INBOX, id: DEVICE, ...SETUP }, real)).toBeNull();
    // And the query we build is the one the SDK builds.
    const zk = new real.ZKPassport('ledgerchat.org');
    expect(buildQuery(zk.createQuery(), INBOX, DEVICE).done()).toEqual({ query: { facematch: { mode: 'strict' }, bind: { custom_data: bindingFor(INBOX, DEVICE) } } });
    expect(new TextEncoder().encode(bindingFor(INBOX, DEVICE)).length).toBeLessThan(509);
  });
});

describe('the file', () => {
  const stored = async (blob: unknown) => {
    const enc = await encryptAttachment(new TextEncoder().encode(JSON.stringify(blob)));
    const att = { url: `/api/chat/attachments/${'e'.repeat(32)}`, contentDigest: enc.contentDigest, secret: enc.secret, salt: enc.salt, nonce: enc.nonce, contentLength: 100 };
    const fetcher = vi.fn(async (u: string) => (u === '/api/personhood/same-person' ? new Response(JSON.stringify(SETUP)) : new Response(enc.ciphertext as BodyInit)));
    return { att, fetcher, ciphertext: enc.ciphertext };
  };
  beforeEach(() => { const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) }); });

  it('is checked against its digest, and a changed byte is nothing', async () => {
    const { att, ciphertext } = await stored(good());
    expect(await fetchBlob(att, (async () => new Response(ciphertext as BodyInit)) as never)).toEqual(good());
    const bent = ciphertext.slice(); bent[3] ^= 1;
    expect(await fetchBlob(att, (async () => new Response(bent as BodyInit)) as never)).toBeNull();
    expect(await fetchBlob(att, (async () => new Response('', { status: 404 })) as never)).toBeNull();
  });

  it('is downloaded and checked once per statement, and a statement about another device is checked again and fails', async () => {
    const { att, fetcher } = await stored(good());
    const { sdk, asked } = fakeSdk();
    const s: PassportStatement = { k: 'passport', inbox: INBOX, id: DEVICE, att };
    expect(await passportOf(s, { sdk: async () => sdk, fetcher: fetcher as never })).toBe('0x1234');
    expect(await passportOf(s, { sdk: async () => sdk, fetcher: fetcher as never })).toBe('0x1234');
    expect(asked).toHaveLength(1);
    // The same file, said to be about another device: the binding does not hold, whatever was remembered.
    expect(await passportOf({ ...s, id: OTHER }, { sdk: async () => sdk, fetcher: fetcher as never })).toBeNull();
    expect(await passportOf(s, { sdk: async () => sdk, fetcher: fetcher as never })).toBe('0x1234');
  });
});
