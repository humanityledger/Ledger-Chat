/**
 * Temporary access with an Ethereum wallet (lib/access/ethereum-wallet.ts): until the end date an unverified
 * account uses the whole app, without the verified seal (8 Dec 2026; before it, only its private wallet), and the
 * same wallet opens the same private account.
 */
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { ETHEREUM_ACCESS_UNTIL, ethereumAccessOpen, ethereumExitsOnly, isEthereumAccessPath } from '@/lib/access/ethereum-wallet';
import { isPersonhoodOpenPath, personhoodEnforced } from '@/lib/personhood/config';
import { signPersonhoodPass } from '@/lib/personhood/pass';
import { deriveAccountKeys, WALLET_TYPED_DATA_ALPHA } from '@/lib/aztec/wallet/keys';
import { betaStep, type BetaStatus } from '@/components/wallet-access/betaStep';
import { middleware } from '@/middleware';

const END = Date.parse(ETHEREUM_ACCESS_UNTIL);
const DURING = END - 60_000;
const AFTER = END + 1000;
const ADDR = '0x00000000000000000000000000000000000000a1';
const SECRET = 'test_secret_key_minimum_32_characters_long';

describe('the rule', () => {
  it('has an end date and closes by itself; a broken date is closed', () => {
    expect(ethereumAccessOpen(DURING)).toBe(true);
    expect(ethereumAccessOpen(AFTER)).toBe(false);
    expect(ethereumAccessOpen(DURING, 'soon')).toBe(false);
    expect(END - Date.parse('2026-12-07T00:00:00Z')).toBeLessThan(40 * 86_400_000);
  });
  it('opens four exact paths, not what hangs from them', () => {
    for (const p of ['/wallet', '/wallet/', '/api/aztec/node', '/api/aztec/node/', '/api/oxide/pilot', '/fees']) expect(isEthereumAccessPath(p, DURING), p).toBe(true);
    for (const p of ['/', '/chat', '/wallets', '/wallet/x', '/fees/x', '/api/aztec/nodes', '/api/aztec/node/x', '/api/aztec/passkeys', '/settings', '/api/chat/messages', '/beta']) {
      expect(isEthereumAccessPath(p, DURING), p).toBe(false);
      expect(isPersonhoodOpenPath(p, DURING), p).toBe(false);
    }
    expect(isPersonhoodOpenPath('/wallet', DURING)).toBe(true);
    // R6, option B (13 Dec 2026): after the date only the private wallet and its node relay stay open, to take money out.
    expect(isPersonhoodOpenPath('/wallet', AFTER)).toBe(true);
    expect(isEthereumAccessPath('/api/aztec/node', AFTER)).toBe(true);
    for (const p of ['/fees', '/api/oxide/pilot', '/chat', '/wallet/x', '/api/chat/messages']) expect(isEthereumAccessPath(p, AFTER), p).toBe(false);
  });
  it('R6, option B: after the date the Ethereum entry stays only for the wallet; a broken date opens nothing', () => {
    expect(ethereumExitsOnly(DURING)).toBe(false);
    expect(ethereumExitsOnly(AFTER)).toBe(true);
    expect(ethereumExitsOnly(AFTER, 'soon')).toBe(false);
    expect(isEthereumAccessPath('/wallet', AFTER + 365 * 86_400_000)).toBe(true);
  });
  it('8 Dec 2026: while it is open nobody is asked for ZKPassport to use the app; after it, everyone is again', () => {
    expect(personhoodEnforced(DURING, '')).toBe(false);
    expect(personhoodEnforced(AFTER, '')).toBe(true);
    expect(personhoodEnforced(AFTER, 'off')).toBe(false);
  });
});

describe('the middleware, with a signed session', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(DURING);
    vi.stubEnv('JWT_SECRET', SECRET);
    vi.stubEnv('JWT_EDDSA_PRIVATE_JWK', '');
    vi.stubEnv('JWT_EDDSA_PUBLIC_JWK', '');
    vi.stubEnv('PERSONHOOD_REQUIRED', '');
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

  const key = new TextEncoder().encode(SECRET);
  const ask = async (path: string, o: { signedIn?: boolean; verified?: boolean; country?: string; method?: string } = {}) => {
    const cookies: string[] = [];
    const iat = Math.floor(Date.now() / 1000);
    if (o.signedIn !== false) cookies.push(`hl_session=${await new SignJWT({ address: ADDR }).setProtectedHeader({ alg: 'HS256' }).setSubject(ADDR).setIssuedAt(iat).setExpirationTime(iat + 3600).sign(key)}`);
    if (o.verified) cookies.push(`hl_person_pass=${await signPersonhoodPass(ADDR, key)}`);
    const headers: Record<string, string> = { cookie: cookies.join('; '), 'sec-fetch-site': 'same-origin' };
    if (o.country) headers['cf-ipcountry'] = o.country;
    const res = await middleware(new NextRequest(`https://ledgerchat.org${path}`, { method: o.method ?? 'GET', headers }));
    return { status: res.status, to: res.headers.get('location') ?? '', next: res.headers.get('x-middleware-next') };
  };

  it('an unverified account opens /wallet and its node relay', async () => {
    expect((await ask('/wallet')).next).toBe('1');
    expect((await ask('/api/aztec/node', { method: 'POST' })).next).toBe('1');
  });
  it('it can pay the fees of another account at /fees, as anyone signed out can', async () => {
    const link = `/fees?to=0x${'1'.repeat(64)}&h=0x${'2'.repeat(64)}`;
    expect((await ask(link)).next).toBe('1');
    expect((await ask(link, { signedIn: false })).next).toBe('1');
  });
  it('8 Dec 2026: the whole app too, the chat, the communities, the settings and the APIs, without the pass', async () => {
    for (const p of ['/chat', '/communities', '/settings']) {
      const r = await ask(p);
      expect([p, r.to.includes('verify=1'), r.status === 403]).toEqual([p, false, false]);
    }
    for (const p of ['/api/chat/messages', '/api/wallet/payment-report']) expect([p, (await ask(p)).status === 403]).toEqual([p, false]);
    expect((await ask('/chat', { verified: true })).next).toBe('1');
  });
  it('signed out, /wallet asks for the Ethereum wallet, and the relay for a session', async () => {
    const r = await ask('/wallet', { signedIn: false });
    expect(r.status).toBe(303);
    const u = new URL(r.to);
    expect([u.pathname, u.searchParams.get('wallet'), u.searchParams.get('redirect')]).toEqual(['/connect', '1', '/wallet']);
    expect((await ask('/api/aztec/node', { signedIn: false, method: 'POST' })).status).toBe(401);
  });
  it('the country rules come first', async () => {
    expect((await ask('/wallet', { country: 'KP' })).status).toBe(451);
  });
  it('after the end date an unverified account is sent to ZKPassport again, except to its own private wallet (R6, option B)', async () => {
    vi.setSystemTime(AFTER);
    expect((await ask('/wallet')).next).toBe('1');
    expect((await ask('/api/aztec/node', { method: 'POST' })).next).toBe('1');
    for (const p of ['/chat', '/communities', '/settings', '/beta']) expect([p, (await ask(p)).to.includes('/connect?verify=1')]).toEqual([p, true]);
    expect((await ask('/api/chat/messages')).status).toBe(403);
    expect((await ask('/api/oxide/pilot')).status).toBe(403);
    expect((await ask('/wallet', { verified: true })).next).toBe('1');
    // Signed out, /wallet still offers the Ethereum entry.
    const u = new URL((await ask('/wallet', { signedIn: false })).to);
    expect([u.pathname, u.searchParams.get('wallet'), u.searchParams.get('redirect')]).toEqual(['/connect', '1', '/wallet']);
  });
});

describe('the same Ethereum account opens the same private wallet', () => {
  // Real money depends on this: a changed word or label here is another account, with nothing in it.
  it('what the wallet signs on Aztec Alpha, word for word since 10 November 2026', () => {
    expect(JSON.parse(JSON.stringify(WALLET_TYPED_DATA_ALPHA))).toEqual({
      domain: { name: 'Humanity Ledger', version: '1' },
      types: { PrivateWallet: [{ name: 'purpose', type: 'string' }, { name: 'network', type: 'string' }, { name: 'warning', type: 'string' }] },
      primaryType: 'PrivateWallet',
      message: {
        purpose: 'Open my private payments wallet in Ledger Chat',
        network: 'Aztec Alpha (Ethereum mainnet). Real funds.',
        warning: 'Only sign this on ledgerchat.org or on your own copy of Ledger Chat. Anyone who has this signature can spend from your private wallet.',
      },
    });
  });
  it('the keys that a signature gives, computed with the code of that day (a2f9ef4a)', async () => {
    const FR = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
    const FQ = 21888242871839275222246405745257275088696311157297823662689037894645226208583n;
    expect(await deriveAccountKeys(`0x${'1b'.repeat(65)}`, FR, FQ)).toEqual({
      secret: 0x188f10b97da4c9772d06ce921af9a776c95ec37f48245139c2f85ef044b70080n,
      salt: 0xd164141b6e3938ba46f16195372fac1457aba08cfaa99e32e6ebbb4f8b7e041n,
      signingKey: 0x20216874f208573b023a82a688028042355a6f21d97b1beefc9113598d13dae8n,
    });
  });
});

describe('/connect and /wallet', () => {
  const read = (p: string) => fs.readFileSync(p, 'utf8');
  it('the entry is shown only while the access is open', () => {
    const v = read('components/connect/ConnectView.tsx');
    expect(v).toContain('if ((p.ethereumAccess || p.ethereumExits) && p.showLegacyWallets) return <EthereumEntry {...p} />;');
    // R6, option B: after the date the option names what it does now and lands on /wallet.
    expect(v).toContain('window.location.assign("/connect?wallet=1&redirect=%2Fwallet")');
    expect(read('components/landing/ConnectPage.tsx')).toContain('ethereumExits={ethereumExitsOnly() && !inPlayApp}'); // not in the Android app (lib/platform/play-edition.ts)
    expect(read('components/landing/ConnectPage.tsx')).toContain('!isEthereumAccessPath(targetPath) && documentNeededFor(targetPath)');
    expect(v).toMatch(/\{p\.ethereumAccess \? \(\s*<Option icon=\{Wallet\} name=\{t\("Enter with an Ethereum wallet"\)\}/);
    expect(read('components/landing/ConnectPage.tsx')).toContain('ethereumAccess={ethereumAccessOpen() && !inPlayApp}');
  });
  it('8 Dec 2026: after signing in, an unverified account goes where everyone goes while the access is open', () => {
    expect(read('components/landing/ConnectPage.tsx')).toContain('ph.verified === false && !ethereumAccessOpen()');
    expect(read('app/api/chat/username/route.ts')).toContain('personhoodEnforced() && !(await bindingForWallet(who))');
    // Adding a device or linking a computer still needs a verified account.
    for (const f of ['app/api/auth/device-key/invite/route.ts', 'app/api/auth/link/route.ts', 'app/api/auth/qr-mobile-link/route.ts']) expect(read(f)).toContain('personhoodRequired() && !(await bindingForWallet(');
  });
  it('the account is the session\'s, never the connected wallet\'s', () => {
    const p = read('components/wallet-access/EthereumWalletPage.tsx');
    expect(p).toContain('<ZkWalletPanel address={account.address}');
    expect(p).toMatch(/setAccount\(\{ address: p\.wallet/);
  });
  it('cUSDC: the server decides; the page only words it', () => {
    const b = (o: Partial<BetaStatus>): BetaStatus => ({ member: true, active: true, open: true, access: false, visibility: 'exits', notice: { version: 'v', text: [] }, ...o });
    expect(betaStep(null)).toBe('unknown');
    expect(betaStep(b({ access: true, visibility: 'send' }))).toBe('ok');
    expect(betaStep(b({}))).toBe('confirm');
    expect(betaStep(b({ member: false, active: false, visibility: 'hidden' }))).toBe('not-member');
    expect(betaStep(b({ active: false }))).toBe('exits');
    expect(betaStep(b({ open: false }))).toBe('exits');
  });
});
