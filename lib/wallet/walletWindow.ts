/**
 * lib/wallet/walletWindow.ts: when the wallet library (Reown AppKit) starts, and the one way to open its window.
 *
 * Starting it tells Reown that somebody is here, and it used to start in every chat, also for an account that opens with a passkey and
 * has no Ethereum wallet (25 Dec 2026). Now it starts for whoever may need it: a page where a wallet is connected, unless the account
 * open here is a passkey one that never used a wallet in this browser, or this is the edition without money (lib/edition/play.ts).
 * For everybody else it starts the moment they ask for the window, so nothing that connects a wallet is lost.
 *
 * config/appkit.tsx holds the library and registers here how to start it: this file has no dependency on it, so that a component that
 * only opens the window does not bring it.
 */
import { moneyInApp } from '@/lib/edition/play';
import { activePasskeyAccount } from '@/lib/g8/passkeySession';
import { isPageWithoutWallet } from '@/lib/routing/publicPages';

export type WalletWindow = { open: (options?: never) => Promise<unknown> };
let start: (() => WalletWindow | null) | null = null;
export const registerWalletLibrary = (f: () => WalletWindow | null): void => { start = f; };

/** A wallet connected in this browser: wagmi keeps which one in a cookie (config/appkit.tsx), and only the library can bring it back. */
const walletUsedHere = (): boolean => /(?:^|;\s*)wagmi\.recentConnectorId="?[^";]/.test(document.cookie);

/** Whether this page starts the library by itself. Never on the server: it draws nothing with it. */
export function walletLibraryNeeded(pathname: string | null | undefined): boolean {
  if (typeof window === 'undefined' || isPageWithoutWallet(pathname) || !moneyInApp()) return false;
  return !activePasskeyAccount() || walletUsedHere();
}

/** Starts the library if nothing has, for a screen that uses its own hook, which fails without it (the private wallet's Oxide card). */
export const startWalletLibraryNow = (): void => { start?.(); };

/** Opens the wallet window, starting the library first if nothing has. */
export async function openWalletWindow(options?: { view: string }): Promise<void> {
  await start?.()?.open(options as never);
}
const api = { open: openWalletWindow };
export const useWalletWindow = (): typeof api => api;
