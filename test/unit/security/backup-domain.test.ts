/**
 * Backup passkeys on a second domain (docs/design/BACKUP_DOMAIN.md). What matters most is what does NOT
 * happen: without the variable nothing changes, the second domain serves nothing but its list of sites
 * until it is opened, and a record is never saved unless it opens the same account again.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { backupDomain, backupSiteOpen, isBackupHost, onPrimary, relatedOrigins } from '@/lib/auth/site-domains';
import { makeBackupRecord, relatedOriginsSupported, saveBackupRecord } from '@/lib/g8/backupPasskey';
import { unwrapRoot, type DeviceRecord } from '@/lib/g8/deviceKey';
import { passkeyRpId } from '@/lib/aztec/wallet/passkey';
import { resolveSiweDomainForVerification } from '@/lib/security/siweNonce';
import { middleware } from '@/middleware';

const VAR = 'NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN';
const ADDRESS = '0x' + '1'.repeat(40);
const addressOf = async (r: Uint8Array) => '0x' + Array.from(r.slice(0, 20), (b) => b.toString(16).padStart(2, '0')).join('');
const root = () => new Uint8Array(32).fill(0x11);
const prf = () => new Uint8Array(32).fill(7);
const CRED = 'a'.repeat(22);

afterEach(() => vi.unstubAllEnvs());

describe('the second domain', () => {
  it('accepts a plain domain name only, never ledgerchat.org', () => {
    expect(backupDomain('Example.org ')).toBe('example.org');
    for (const v of [undefined, '', 'https://example.org', 'example.org/x', 'example.org:443', 'www.example.org', 'ledgerchat.org', 'a.ledgerchat.org', 'localhost', '*.example.org', '-a.org']) {
      expect(backupDomain(v), String(v)).toBeNull();
    }
  });
  it('matches the domain and its www. name, with or without a port, and nothing that looks like it', () => {
    for (const h of ['example.org', 'www.example.org', 'EXAMPLE.org:443']) expect(isBackupHost(h, 'example.org'), h).toBe(true);
    for (const h of ['evil-example.org', 'example.org.evil.com', 'x.example.org', '', null]) expect(isBackupHost(h, 'example.org'), String(h)).toBe(false);
    expect(isBackupHost('example.org', null)).toBe(false);
  });
  it('opens only with the exact value, and a path never becomes another site', () => {
    for (const v of [undefined, '', 'true', '1', 'ON']) expect(backupSiteOpen(v), String(v)).toBe(false);
    expect(backupSiteOpen('on')).toBe(true);
    expect(new URL(onPrimary('//evil.example/x', '?a=1')).host).toBe('ledgerchat.org');
  });
});

describe('passkeys', () => {
  it('without the variable the passkey domain is what it was', () => {
    vi.stubEnv(VAR, '');
    expect(passkeyRpId('ledgerchat.org')).toBe('ledgerchat.org');
    expect(passkeyRpId('www.example.org')).toBe('www.example.org');
  });
  it('with it, ledgerchat.org does not change and the second domain is its own', () => {
    vi.stubEnv(VAR, 'example.org');
    expect(passkeyRpId('www.ledgerchat.org')).toBe('ledgerchat.org');
    expect(passkeyRpId('www.example.org')).toBe('example.org');
    expect(passkeyRpId('evil-example.org')).toBe('evil-example.org');
  });
  it('only an explicit yes from the browser counts', async () => {
    expect(await relatedOriginsSupported({ getClientCapabilities: async () => ({ relatedOrigins: true }) })).toBe(true);
    for (const x of [undefined, {}, { getClientCapabilities: async () => ({}) }, { getClientCapabilities: async () => { throw new Error('x'); } }]) {
      expect(await relatedOriginsSupported(x)).toBe(false);
    }
  });
  it('the record opens the same root with the backup passkey, and with no other', async () => {
    const rec = await makeBackupRecord({ root: root(), prf: prf(), credentialId: CRED, address: ADDRESS, addressOf });
    expect(await unwrapRoot(prf(), rec)).toEqual(root());
    await expect(unwrapRoot(new Uint8Array(32).fill(8), rec)).rejects.toThrow();
    expect(JSON.stringify(rec)).not.toContain('ERERERER');
  });
  it('refuses a root that is not this account', async () => {
    await expect(makeBackupRecord({ root: new Uint8Array(32).fill(0x22), prf: prf(), credentialId: CRED, address: ADDRESS, addressOf })).rejects.toThrow('BACKUP_MISMATCH');
  });
  it('says saved only when the server gives the same record back', async () => {
    const rec = await makeBackupRecord({ root: root(), prf: prf(), credentialId: CRED, address: ADDRESS, addressOf });
    const server = (back: Partial<DeviceRecord> | null, post = 200, code = '') => (async (_u: string, i?: RequestInit) =>
      i?.method === 'POST' ? new Response(JSON.stringify({ code }), { status: post }) : new Response(JSON.stringify({ record: back }), { status: back ? 200 : 404 })) as unknown as typeof fetch;
    expect(await saveBackupRecord(rec, server(rec))).toBe('saved');
    expect(await saveBackupRecord(rec, server({ ...rec, ct: 'other' }))).toBe('failed');
    expect(await saveBackupRecord(rec, server(null))).toBe('failed');
    expect(await saveBackupRecord(rec, server(rec, 409, 'TOO_MANY'))).toBe('too-many');
    expect(await saveBackupRecord(rec, (async () => { throw new Error('offline'); }) as unknown as typeof fetch)).toBe('failed');
  });
  it('the private wallet signature text stays byte for byte: the Aztec keys come from it', () => {
    const src = readFileSync('lib/aztec/wallet/keys.ts', 'utf8');
    expect(src.split("warning: 'Only sign this on ledgerchat.org or on your own copy of Ledger Chat. Anyone who has this signature can spend from your private wallet.',").length).toBe(3);
  });
});

describe('what the second domain serves', () => {
  const ask = (host: string, path: string) => middleware(new NextRequest(`https://${host}${path}`, { headers: { host } }));

  it('closed: its list of sites, no API, and pages go to ledgerchat.org', async () => {
    vi.stubEnv(VAR, 'example.org');
    vi.stubEnv('BACKUP_SITE', '');
    const wk = await ask('example.org', '/.well-known/webauthn');
    expect(wk.status).toBe(200);
    expect(wk.headers.get('content-type')).toContain('application/json');
    expect(await wk.json()).toEqual({ origins: ['https://ledgerchat.org', 'https://www.ledgerchat.org'] });
    expect((await ask('example.org', '/api/siwe/nonce')).status).toBe(404);
    const page = await ask('example.org', '/connect?x=1');
    expect(page.status).toBe(307);
    expect(page.headers.get('location')).toBe('https://ledgerchat.org/connect?x=1');
  });
  it('open: the sign-in page is served there', async () => {
    vi.stubEnv(VAR, 'example.org');
    vi.stubEnv('BACKUP_SITE', 'on');
    expect((await ask('example.org', '/connect')).headers.get('location')).toBeNull();
  });
  it('signing in names the second domain only while it is open', () => {
    vi.stubEnv('NEXT_PUBLIC_DOMAIN', 'ledgerchat.org');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv(VAR, 'example.org');
    vi.stubEnv('BACKUP_SITE', '');
    expect(resolveSiweDomainForVerification('example.org', 'example.org')).toBeNull();
    vi.stubEnv('BACKUP_SITE', 'on');
    expect(resolveSiweDomainForVerification('example.org', 'example.org')).toBe('example.org');
    expect(resolveSiweDomainForVerification('evil.org', 'evil.org')).toBeNull();
    expect(relatedOrigins()).toHaveLength(2);
  });
});
