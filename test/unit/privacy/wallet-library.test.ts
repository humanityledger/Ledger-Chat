/** What the wallet library may tell its maker, and where it is started (24 Dec 2026). */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { guardWalletReports, onlyTheSite } from '@/lib/privacy/wallet-library';
import { PAGES_WITHOUT_WALLET, isPageWithoutWallet } from '@/lib/routing/publicPages';

const SITE = 'https://ledgerchat.org';
describe('the reports of the wallet library', () => {
  it('carry the site, never the page: not its path, its query or what follows #', () => {
    const body = JSON.stringify([{ eventId: 'e', url: `${SITE}/connect?redirect=%2Fchat#link=id.secret`, domain: 'ledgerchat.org', props: { event: 'INITIALIZE', properties: { icon: `${SITE}/logo-mark.png`, rpc: 'https://cloudflare-eth.com', chains: [1, 10] } } }]);
    const sent = onlyTheSite(body, SITE)!;
    expect(sent).not.toMatch(/secret|redirect|connect\?|logo-mark/);
    expect(JSON.parse(sent)[0]).toEqual({ eventId: 'e', url: `${SITE}/`, domain: 'ledgerchat.org', props: { event: 'INITIALIZE', properties: { icon: `${SITE}/`, rpc: 'https://cloudflare-eth.com', chains: [1, 10] } } });
    expect(onlyTheSite('not json', SITE)).toBeNull();
  });
  it('are cleaned on their way out; what cannot be read is not sent; other beacons pass untouched', () => {
    const real = vi.fn(() => true); const nav = { sendBeacon: real } as unknown as Navigator; guardWalletReports(nav, SITE);
    expect(nav.sendBeacon('https://pulse.walletconnect.org/batch?projectId=x', JSON.stringify([{ url: `${SITE}/u#token` }]))).toBe(true);
    expect(real).toHaveBeenLastCalledWith('https://pulse.walletconnect.org/batch?projectId=x', JSON.stringify([{ url: `${SITE}/` }]));
    expect(nav.sendBeacon('https://pulse.walletconnect.org/batch', new Blob(['x']))).toBe(false); expect(real).toHaveBeenCalledTimes(1);
    nav.sendBeacon('/api/visit', 'as it is'); expect(real).toHaveBeenLastCalledWith('/api/visit', 'as it is');
  });
  it('the guard is in place before the library starts', () => {
    const s = readFileSync('config/appkit-window.ts', 'utf8'); expect(s.indexOf('guardWalletReports();')).toBeGreaterThan(0); expect(s.indexOf('guardWalletReports();')).toBeLessThan(s.indexOf('createAppKit({'));
  });
});

describe('where the library is started', () => {
  it('everywhere but on pages that are only read', () => {
    for (const p of ['/', '/docs', '/docs/privacy', '/status', '/u']) expect(isPageWithoutWallet(p), p).toBe(true);
    for (const p of ['/connect', '/chat', '/wallet', '/scan', '/fees', '/dashboard', '/account/delete', '/users', '/documents', null]) expect(isPageWithoutWallet(p), String(p)).toBe(false);
  });
  it('no page without it, nor the shell around them, opens its window', () => {
    // Off /chat the chat is only kept, during a call, once it has been open there (ChatKeepAlive.tsx): the library runs by then.
    const CHAT = 'components/chat/surface/ChatSurface.tsx';
    const find = (from: string, spec: string) => { const base = spec.startsWith('@/') ? spec.slice(2) : join(dirname(from), spec); return [base, `${base}.tsx`, `${base}.ts`, `${base}/index.tsx`, `${base}/index.ts`].find((f) => existsSync(f) && statSync(f).isFile()); };
    const pages = execFileSync('git', ['ls-files', 'app/page.tsx', ...PAGES_WITHOUT_WALLET.map((p) => `app${p}/*`)], { encoding: 'utf8' }).split('\n').filter((f) => /\.tsx$/.test(f));
    expect(pages.length).toBeGreaterThan(PAGES_WITHOUT_WALLET.length);
    const seen = new Set<string>(); const queue = [...pages, 'app/layout.tsx', 'components/layout/AppShell.tsx']; const bad: string[] = [];
    while (queue.length) { const f = queue.pop()!; if (seen.has(f)) continue; seen.add(f); const s = readFileSync(f, 'utf8');
      if (/\buse(?:AppKit|WalletWindow)\w*\(/.test(s)) bad.push(f);
      for (const m of s.matchAll(/(?:from|import)\s*\(?\s*['"]((?:@\/|\.{1,2}\/)[^'"]+)['"]/g)) { const t = find(f, m[1]!); if (t && /\.tsx?$/.test(t) && t !== CHAT) queue.push(t); } }
    expect(seen.size).toBeGreaterThan(100); expect(bad).toEqual([]);
  });
});
