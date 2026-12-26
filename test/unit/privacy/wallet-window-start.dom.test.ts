// @vitest-environment jsdom
/** The wallet window starts once, for whoever needs it, tries again after a failure, and says when it could not come (26 Dec 2026). */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ createWindow: vi.fn(), path: '/connect', toast: { loading: vi.fn(), error: vi.fn(), dismiss: vi.fn() } }));
vi.mock('@/config/appkit-window', () => ({ createWindow: h.createWindow }));
vi.mock('next/navigation', () => ({ usePathname: () => h.path, useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));
vi.mock('sonner', () => ({ toast: h.toast }));
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

let root: Root;
const draw = async (el: React.ReactElement) => { root = createRoot(document.body.appendChild(document.createElement('div'))); await act(async () => root.render(el)); await act(async () => { await new Promise((ok) => setTimeout(ok, 0)); }); };
beforeEach(() => { vi.resetModules(); vi.clearAllMocks(); h.createWindow.mockReset(); localStorage.clear(); window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never; vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(async () => { await act(async () => root?.unmount()); document.body.innerHTML = ''; vi.restoreAllMocks(); });

describe('the wallet window', () => {
  it.each([['/connect', 0], ['/chat', 1], ['/docs/calls', 0]])('%s starts it %i times by itself', async (path, times) => {
    h.path = path; window.history.replaceState(null, '', path); h.createWindow.mockReturnValue({ open: async () => {} });
    const { Web3ModalProvider } = await import('@/config/appkit');
    await draw(React.createElement(Web3ModalProvider, { cookies: null } as never, null));
    await vi.waitFor(() => expect(h.createWindow).toHaveBeenCalledTimes(times));
  });
  it('one start for two who ask at once, and another try after a failure', async () => {
    const open = vi.fn(async () => undefined), said: string[] = [];
    await import('@/config/appkit'); const m = await import('@/lib/wallet/walletWindow'); m.onWalletWindowWait((x) => said.push(x));
    h.createWindow.mockImplementationOnce(() => { throw new Error('no'); });
    await m.openWalletWindow(); expect(said).toEqual(['failed']);
    h.createWindow.mockReturnValue({ open }); await Promise.all([m.openWalletWindow(), m.openWalletWindow()]);
    expect(h.createWindow).toHaveBeenCalledTimes(2); expect(open).toHaveBeenCalledTimes(2);
  });
  it('the private wallet starts it at once, and nobody starts it again', async () => {
    const open = vi.fn(async () => undefined); h.createWindow.mockReturnValue({ open });
    const { startWalletLibraryWith } = await import('@/config/appkit'); const m = await import('@/lib/wallet/walletWindow');
    startWalletLibraryWith(h.createWindow); expect(h.createWindow).toHaveBeenCalledTimes(1);
    startWalletLibraryWith(h.createWindow); await m.openWalletWindow(); expect(h.createWindow).toHaveBeenCalledTimes(1); expect(open).toHaveBeenCalledTimes(1);
  });
  it('at once also while somebody else is downloading it', async () => {
    h.createWindow.mockReturnValue({ open: async () => {} });
    const { startWalletLibraryWith } = await import('@/config/appkit'); const m = await import('@/lib/wallet/walletWindow');
    const asked = m.openWalletWindow(); startWalletLibraryWith(h.createWindow); expect(h.createWindow).toHaveBeenCalledTimes(1);
    await asked; expect(h.createWindow).toHaveBeenCalledTimes(1);
  });
  it('and the person reads it', async () => {
    const m = await import('@/lib/wallet/walletWindow'); const { WalletWindowNotice } = await import('@/components/providers/WalletWindowNotice');
    await draw(React.createElement(WalletWindowNotice)); m.registerWalletLibrary(async () => null); await m.openWalletWindow();
    expect(h.toast.error).toHaveBeenCalledWith('The list of wallets could not be opened. Check your connection and try again.', { id: 'wallet-window' });
    m.registerWalletLibrary(async () => ({ open: async () => {} })); await m.openWalletWindow(); expect(h.toast.dismiss).toHaveBeenCalledWith('wallet-window');
  });
});

describe('an old wallet kept in this browser', () => {
  it('is not handed over if it was locked while its library arrived', async () => {
    const { useWalletStore } = await import('@/lib/store/wallet-store');
    useWalletStore.setState({ privateKey: `0x${'1'.repeat(64)}`, isLocked: false } as never);
    const asked = useWalletStore.getState().getConnectedWallet(); useWalletStore.setState({ privateKey: null, isLocked: true } as never);
    expect(await asked).toBeNull();
  });
});
