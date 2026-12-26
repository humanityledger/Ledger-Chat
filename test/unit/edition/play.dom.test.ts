// @vitest-environment jsdom
/** Which edition a tab shows, what it opens, and that the web stays as it was (lib/edition/play.ts). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import manifest from '@/app/manifest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { appInstalled, detectEdition, edition, forgetEditionForTests, insideApp, moneyInApp, onEdition } from '@/lib/edition/play';
import { insteadInMessaging, pageInMessaging } from '@/lib/edition/pages';
import { isMoneyMessage } from '@/lib/edition/money-messages';
import { moneyOnly, useMoneySheet } from '@/components/edition/useMoneyInApp';
import { giftsConfig } from '@/lib/gifts/config';
import { t } from '@/lib/i18n/runtime';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const at = (url: string) => { window.history.replaceState(null, '', url); forgetEditionForTests(); };
beforeEach(() => { sessionStorage.clear(); at('/chat'); });

describe('which edition', () => {
  const web = { search: '', referrer: '', stored: null };
  it('the app says it in the address, as the referrer, or said it before in this tab', () => {
    expect(detectEdition(web)).toBe('web');
    expect(detectEdition({ ...web, search: '?source=twa' })).toBe('messaging');
    expect(detectEdition({ ...web, referrer: 'android-app://org.ledgerchat.app/' })).toBe('messaging');
    expect(detectEdition({ ...web, stored: 'messaging' })).toBe('messaging');
  });
  it('a newer app than this web gets the edition without money, and nothing in an address opens more', () => {
    expect(detectEdition({ ...web, search: '?source=twa-full' })).toBe('messaging');
    expect(detectEdition({ search: '?source=web', referrer: '', stored: 'messaging' })).toBe('messaging');
  });
  it('another app or another campaign is the web', () => {
    for (const referrer of ['android-app://org.ledgerchat.app.evil/', 'android-app://com.google.android.gm/', 'https://ledgerchat.org/']) expect(detectEdition({ ...web, referrer }), referrer).toBe('web');
    expect(detectEdition({ ...web, search: '?source=x' })).toBe('web');
  });
  it('lasts while the tab does, without the address, and not in another tab', () => {
    at('/chat?source=twa');
    expect(edition()).toBe('messaging');
    at('/connect');
    expect(moneyInApp()).toBe(false);
    sessionStorage.clear();
    at('/connect');
    expect(moneyInApp()).toBe(true);
  });
});

describe('which pages', () => {
  it('opens the app, the legal pages and nothing about money', () => {
    for (const p of ['/chat', '/connect', '/join/abc', '/u', '/communities/x', '/support', '/child-safety', '/account/delete', '/docs/privacy', '/docs/terms', '/docs/contact', '/agent/chat']) expect(pageInMessaging(p), p).toBe(true);
    for (const p of ['/', '/wallet', '/beta', '/alpha', '/fees', '/dashboard', '/operator', '/lab', '/play', '/protocol', '/status', '/docs', '/docs/payments', '/docs/privacy/x', '/chatx', '/account', '/brief']) expect(pageInMessaging(p), p).toBe(false);
  });
  it('the front page, which phones get without the shell, asks by itself', () => {
    expect(readFileSync('app/page.tsx', 'utf8')).toContain('<AppHome />');
    expect(readFileSync('components/edition/AppHome.tsx', 'utf8')).toContain("if (insideApp()) window.location.replace('/chat')");
  });
  it('leads somewhere it does open', () => {
    for (const p of ['/', '/wallet', '/docs', '/docs/payments', '/docsx']) expect(pageInMessaging(insteadInMessaging(p)), p).toBe(true);
    expect(insteadInMessaging('/docs/overview')).toBe('/docs/contact');
  });
});

describe('messages about money', () => {
  it('knows the ones of every version', () => {
    for (const m of ['__PAYMENT__::{"amount":"1"}', '__TIP__::{}', '__ZK_INVOICE__{}', '__ZK_MONEY_PAYMENT__:x', '__ZK_ESCROW__:x', '__ZK_STREAM__:x', '__ZK_TIP__:x', '{"type":"hl.payment"}', '{"type":"hl.payment_request"}', '{"type":"hl.aztec_address"}', '{"type":"hl.escrow_invite"}']) expect(isMoneyMessage(m), m).toBe(true);
  });
  it('leaves the rest alone, a free gift included', () => {
    const gift = (chainId: number) => JSON.stringify({ type: 'hl.gift', version: 1, id: 'abcdefgh-1', chainId, contract: `0x${'0'.repeat(40)}`, gift: '1' });
    for (const m of ['hello', 'I paid for lunch', '__POLL__{}', '[GIF]x', null, 7]) expect(isMoneyMessage(m), String(m)).toBe(false);
    expect(isMoneyMessage(gift(8453))).toBe(true);
  });
});

describe('screens', () => {
  const draw = (el: React.ReactElement) => { const box = document.createElement('div'); act(() => { createRoot(box).render(el); }); return box.innerHTML; };
  const Wallet = moneyOnly(function Wallet({ n }: { n: number }) { return React.createElement('b', null, `wallet ${n}`); });
  function Sheet() {
    const [open, setOpen] = useMoneySheet();
    React.useEffect(() => { setOpen(true); }, [setOpen]);
    return React.createElement('i', null, open ? 'open' : 'closed');
  }
  it('on the web they are as always', () => {
    expect(draw(React.createElement(Wallet, { n: 1 }))).toBe('<b>wallet 1</b>');
    expect(draw(React.createElement(Sheet))).toBe('<i>open</i>');
    expect(t('Private messages and payments in one app')).toBe('Private messages and payments in one app');
  });
  it('in the app they are not there, whoever opens them', () => {
    at('/chat?source=twa');
    expect(draw(React.createElement(Wallet, { n: 1 }))).toBe('');
    expect(draw(React.createElement(Sheet))).toBe('<i>closed</i>');
    expect(t('Private messages and payments in one app')).toBe('Private messages and calls in one app');
    expect(giftsConfig()?.free ?? true).toBe(true);
  });
});

describe('a window that opened by itself, from a notification', () => {
  const phone = (installed: unknown, standalone = true) => {
    vi.stubGlobal('matchMedia', () => ({ matches: standalone }));
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: standalone }) });
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 16) Chrome/150.0.0.0 Mobile');
    Object.defineProperty(navigator, 'getInstalledRelatedApps', { configurable: true, value: async () => installed });
  };
  const APP = [{ platform: 'play', id: 'org.ledgerchat.app' }];
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); delete (navigator as { getInstalledRelatedApps?: unknown }).getInstalledRelatedApps; delete (window as { matchMedia?: unknown }).matchMedia; document.documentElement.removeAttribute('data-chat-only'); });
  it('has no money while Chrome is asked, and stays without it when the app is installed', async () => {
    phone(APP); at('/chat');
    expect([moneyInApp(), insideApp()]).toEqual([false, false]);
    await new Promise((r) => setTimeout(r));
    expect([moneyInApp(), insideApp(), sessionStorage.getItem('hl:edition')]).toEqual([false, true, 'messaging']);
  });
  it('is the installed web when the app is not there: everything comes back, and the screens hear it', async () => {
    phone([]); at('/wallet');
    const heard = vi.fn(); const off = onEdition(heard);
    expect(moneyInApp()).toBe(false);
    await new Promise((r) => setTimeout(r)); off();
    expect(heard).toHaveBeenCalledTimes(1);
    expect([moneyInApp(), insideApp(), sessionStorage.getItem('hl:edition')]).toEqual([true, false, 'web']);
  });
  it('the web opened from its own icon is the web, with the app installed too', () => {
    phone(APP); at(manifest().start_url!);
    expect(moneyInApp()).toBe(true);
    const file = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
    for (const m of [manifest(), file]) {
      expect([m.id, m.start_url]).toEqual(['/chat', '/chat?source=pwa']);
      expect(m.related_applications).toEqual([expect.objectContaining({ platform: 'play', id: 'org.ledgerchat.app' })]);
      expect(m.prefer_related_applications).toBe(false);
    }
  });
  it('a tab of the browser is the web at once', () => {
    phone(APP, false); at('/chat');
    expect(moneyInApp()).toBe(true);
  });
  it('no answer from Chrome only takes away', async () => {
    expect(await appInstalled({} as Navigator)).toBe(true);
    expect(await appInstalled({ getInstalledRelatedApps: async () => { throw new Error('no'); } } as unknown as Navigator)).toBe(true);
    expect(await appInstalled({ getInstalledRelatedApps: async () => [{ platform: 'play', id: 'org.other' }] } as unknown as Navigator)).toBe(false);
  });
  it('a country with the chat only: no money, and the rest of the site can still be read', () => {
    document.documentElement.setAttribute('data-chat-only', '');
    at('/docs');
    expect([moneyInApp(), insideApp(), sessionStorage.getItem('hl:edition')]).toEqual([false, false, null]);
  });
  it('the app in that country opens only its own pages, and still does when the address no longer says so', () => {
    document.documentElement.setAttribute('data-chat-only', '');
    at('/chat?source=twa');
    expect([moneyInApp(), insideApp(), sessionStorage.getItem('hl:edition')]).toEqual([false, true, 'messaging']);
    at('/docs/payments');
    expect([moneyInApp(), insideApp()]).toEqual([false, true]);
  });
  it('a window opened there by a notification: the app when it is installed, and the site without its money when it is not', async () => {
    document.documentElement.setAttribute('data-chat-only', '');
    phone(APP); at('/chat');
    expect([moneyInApp(), insideApp()]).toEqual([false, false]);
    await new Promise((r) => setTimeout(r));
    expect([moneyInApp(), insideApp(), sessionStorage.getItem('hl:edition')]).toEqual([false, true, 'messaging']);
    sessionStorage.clear(); phone([]); at('/chat');
    void insideApp(); await new Promise((r) => setTimeout(r));
    expect([moneyInApp(), insideApp(), sessionStorage.getItem('hl:edition')]).toEqual([false, false, 'web']);
  });
  it('signing in does not make the page forget which app it is', () => {
    const src = readFileSync('middleware.ts', 'utf8');
    expect(src).toMatch(/return \/\^twa\[a-z0-9-\]\{0,24\}\$\/\.test\(source\) \? source : null;/);
    expect(src).toMatch(/if \(source\) url\.searchParams\.set\('source', source\);/);
  });
});
