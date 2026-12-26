/**
 * /connect and the chat gate agree on what "signed in" means, and automatic
 * redirects between them cannot loop (lib/auth/session-check.ts).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { allowAutoRedirect, hasServerSession, serverSession } from '@/lib/auth/session-check';

const res = (status: number, body: unknown) => ({ status, ok: status >= 200 && status < 300, json: async () => body }) as unknown as Response;

describe('hasServerSession', () => {
  it('asks the same endpoint as the chat gate and accepts only a live session', async () => {
    let asked = '';
    expect(await hasServerSession((async (u: string) => { asked = u; return res(200, { hasPin: false }); }) as unknown as typeof fetch)).toBe(true);
    expect(asked).toBe('/api/auth/enclave-pin');
    expect(await hasServerSession((async () => res(401, { noSession: true })) as unknown as typeof fetch)).toBe(false);
    expect(await hasServerSession((async () => res(200, { noSession: true })) as unknown as typeof fetch)).toBe(false);
    expect(await hasServerSession((async () => res(500, {})) as unknown as typeof fetch)).toBe(false);
    expect(await hasServerSession((async () => { throw new Error('offline'); }) as unknown as typeof fetch)).toBe(false);
  });
});

describe('serverSession', () => {
  const ask = (f: () => unknown) => serverSession((async () => f()) as unknown as typeof fetch);
  it('says no only when the server did: a cut question, an error or an unreadable answer is not an answer', async () => {
    expect(await ask(() => res(200, { hasPin: false }))).toBe('yes'); expect(await ask(() => res(503, {}))).toBe('yes');
    expect(await ask(() => res(401, {}))).toBe('no'); expect(await ask(() => res(200, { noSession: true }))).toBe('no');
    for (const f of [() => { throw new DOMException('cut', 'AbortError'); }, () => res(500, {}), () => res(429, {}), () => ({ status: 200, ok: true, json: async () => { throw new Error('html'); } })]) expect(await ask(f)).toBe('unknown');
  });
  it('the code of a computer, opened by the camera of the phone, leaves the sign-in alone', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../../components/landing/ConnectPage.tsx'), 'utf8');
    expect(src).toMatch(/if \(leaving\.has\("s"\) && leaving\.has\("p"\)\) return;\s*const hasCookie/);
    const scan = fs.readFileSync(path.resolve(__dirname, '../../../app/scan/page.tsx'), 'utf8');
    expect(scan.match(/openedWithCode\.current = true;/g)).toHaveLength(2); expect(scan).toContain('if (!mounted || openedWithCode.current) return;');
  });
});

describe('allowAutoRedirect', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
  it('allows three automatic redirects a minute, then stops the loop', () => {
    const s = mem();
    const t = 1_000_000;
    expect([0, 1, 2].map((i) => allowAutoRedirect(t + i * 1000, s))).toEqual([true, true, true]);
    expect(allowAutoRedirect(t + 3000, s)).toBe(false);
    expect(allowAutoRedirect(t + 61_000 + 2000, s)).toBe(true);
  });
});

describe('/connect never redirects on local hints alone', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../../../components/landing/ConnectPage.tsx'), 'utf8');
  it('asks the server before using a stored session, and clears stale hints', () => {
    expect(src).toMatch(/if \(!hasCookie && !hasLocal\) return;[\s\S]{0,700}await serverSession\(\)[\s\S]{0,60}said === \"unknown\"\) return;[\s\S]{0,300}clearLocalSessionMarkers\(\)/);
    expect(src).not.toMatch(/if \(hasCookie \|\| hasLocal\) \{\s*setLinked\(true\);/);
  });
  it('signs in on a phone through the AppKit wallet list only', () => {
    // iPhone, 14 Nov 2026: the named MetaMask button (its own pairing, universal link opened outside the
    // tap) and the direct injected connect in MetaMask's browser failed; the AppKit list signed. Every
    // phone path now opens that list, and no second pairing is started next to it.
    const handler = src.slice(src.indexOf('const handleMobileWallet'), src.indexOf('const handleDisconnect'));
    expect(handler).toMatch(/openAppKitSafe\(\);/);
    expect(handler).not.toMatch(/connect\(\{/);
    expect(src).not.toMatch(/walletConnectLink|wcPairingCleanupRef|emitter\.on\("message"/);
    expect(src).toMatch(/showOtherWallets=\{money && !isMobile\}/);
  });
});

describe('AppKit configuration', () => {
  const cfg = fs.readFileSync(path.resolve(__dirname, '../../../config/appkit-window.ts'), 'utf8');
  it('adds no second WalletConnect connector next to AppKit', () => {
    expect(cfg).not.toMatch(/walletConnect\(\{/);
  });
  it('features wallets by their full registry id', () => {
    const ids = [...cfg.matchAll(/'([0-9a-f]{32,})', \/\/ /g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{64}$/);
  });
});
