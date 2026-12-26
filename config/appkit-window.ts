/**
 * config/appkit-window.ts: the window of the wallet library (Reown AppKit), apart from the wallet's own state (config/appkit.tsx), because it
 * is 390 KB and most people never open it. startWalletLibrary() there is the only one that loads this file, once.
 */
import { createAppKit } from '@reown/appkit/react';
import { createSIWEConfig, formatMessage } from '@reown/appkit-siwe';
import { getAccount } from '@wagmi/core';
import { activePasskeyAccount } from '@/lib/g8/passkeySession';
import { guardWalletReports } from '@/lib/privacy/wallet-library';
import type { WalletWindow } from '@/lib/wallet/walletWindow';
import { ONE_CLICK_AUTH, config, dedicatedMainnet, metadata, networks, projectId, wagmiAdapter } from './appkit';

//  1-Click Auth (SIWE) Configuration 
const siweConfig = createSIWEConfig({
  getMessageParams: async () => ({
    domain: typeof window !== 'undefined' ? window.location.host : 'ledgerchat.org',
    uri: typeof window !== 'undefined' ? window.location.origin : 'https://ledgerchat.org',
    chains: [1, 10, 56, 137, 8453, 42161],
    statement: 'Authenticate to Ledger Chat'
  }),
  createMessage: ({ address, ...args }) => formatMessage(args, address),
  getNonce: async () => {
    const res = await fetch('/api/siwe/nonce', { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to fetch nonce');
    return await res.text();
  },
  // A passkey account connects a wallet only to add AZTEC (lib/g8/passkeySession.ts): that is never a
  // sign-in. Report the funding wallet as already signed so AppKit asks for no SIWE signature, never
  // send its signature to the server, and never sign the account out when it disconnects.
  getSession: async () => {
    if (activePasskeyAccount()) {
      const a = getAccount(config);
      return a.address ? { address: a.address, chainId: a.chainId ?? 1 } : null;
    }
    try {
      const res = await fetch('/api/siwe/session', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json();
      return { address: data.address, chainId: data.chainId };
    } catch {
      return null;
    }
  },
  verifyMessage: async ({ message, signature }) => {
    if (activePasskeyAccount()) return true;
    try {
      const res = await fetch('/api/siwe/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, signature })
      });
      return res.ok;
    } catch {
      return false;
    }
  },
  signOut: async () => {
    if (activePasskeyAccount()) return true;
    try {
      await fetch('/api/siwe/logout', { method: 'POST', credentials: 'include' });
    } catch {}
    return true;
  }
});

export function createWindow(): WalletWindow {
    guardWalletReports();
    return createAppKit({
        adapters: [wagmiAdapter],
        networks,
        defaultNetwork: dedicatedMainnet,
        projectId,
        metadata,
        ...(ONE_CLICK_AUTH ? { siweConfig } : {}),
        enableWalletConnect: true,
        enableInjected: true,
        allowUnsupportedChain: true,
        // Full 64-hex ids from the Reown wallet registry (api.web3modal.org/getWallets). The 32-character
        // prefixes used before matched no wallet, so MetaMask and Rainbow were never featured.
        featuredWalletIds: [
            'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96', // MetaMask
            '1ae92b26df02f0abca6304df07debccd18262fdf5fe82daa81593582dac9a369', // Rainbow
            '4622a2b2d6af1c9844944291e5e7351a6aa24cd7b23099efac1b2fd875da31a0', // Trust Wallet
            'fd20dc426fb37566d803205b19bbc1d4096b248ac04548e3cfb6b3a38bd033aa', // Base (Coinbase Wallet)
            '38f5d18bd8522c244bdd70cb4a68e0e718865155811c043f052fb9f1c51de662', // Bitget Wallet
            '971e689d0a5be527bac79629b4ee9b925e82208e5168b733496a09c0faed0709', // OKX Wallet
            '8a0ee50d1f22f6651afcae7eb4253e52a3310b90af5daef78a8c4929a9bb99d4', // Binance Wallet
            'c03dfee351b6fcc421b4494ea33b9d4b92a984f87aa76d1663bb28705e95034a', // Uniswap Wallet
        ],
        features: {
            analytics: false, //  INSTANT BOOT: Disable telemetry to avoid blocking network requests
            email: false, // Strictly Web3 - No Web2 Email logins
            socials: false, // Strictly Web3 - No Google/Apple/X logins
            emailShowWallets: false,
            // Third-party wallet actions inside the Reown modal (swap and onramp providers). Not part of
            // Ledger Chat: payments go through the Aztec wallet. Off so the modal only connects and signs.
            swaps: false,
            onramp: false,
            send: false,
            receive: false,
        },
        themeMode: 'light',
        themeVariables: {
            '--w3m-accent': '#141900',                    // ink (docs/design/BRAND.md)
            '--w3m-border-radius-master': '1.5rem',       // slightly less extreme for mobile hit areas
            '--w3m-font-family': 'var(--font-text)',     // Geist: a custom property reaches into the wallet window
            '--w3m-z-index': 99999,  // must be above our fixed inset-0 container                    
        },
        enableEIP6963: true, // MUST BE TRUE for wagmi 2.x to detect injected wallets like MetaMask properly
        enableCoinbase: true,
    }) as unknown as WalletWindow;
}
