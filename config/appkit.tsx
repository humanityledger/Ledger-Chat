"use client";

import { CreateConnectorFn, WagmiProvider } from 'wagmi';
import { AppKitNetwork, mainnet, base, arbitrum, polygon, optimism, bsc, linea, avalanche, zksync } from "@reown/appkit/networks";
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi';
import { cookieToInitialState, createStorage, cookieStorage } from 'wagmi';
import { ReactNode, useEffect } from "react";
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { injected } from 'wagmi/connectors';
import { usePathname } from 'next/navigation';
import { retryImport } from '@/lib/errors/retry-import';
import { registerWalletLibrary, walletLibraryNeeded, type WalletWindow } from '@/lib/wallet/walletWindow';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';

// 1. Get projectId  Falls back to real project ID so the app renders even without the env var.
// Set NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID in Railway for clean env separation.
export const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
    || process.env.NEXT_PUBLIC_WC_PROJECT_ID
    || '47cce4049225582027fdeeecb2868ead'; // same fallback as next.config.js; a UUID is not a Reown project id

if (!process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID && typeof window !== 'undefined') {
    console.warn('[WalletConnect] NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID was not set at build time; using the fallback project id.');
}

// 2. Interstellar Node Override
// NOTE: These env vars intentionally have no NEXT_PUBLIC_ prefix.
// In the client bundle they resolve to undefined (safe), falling back to the
// public RPC URLs listed below. Premium RPC keys are only used server-side.
const dedicatedBase = {
    ...base,
    rpcUrls: {
        ...base.rpcUrls,
        default: { http: [process.env.NEXT_PUBLIC_GETBLOCK_BASE_RPC || 'https://base.drpc.org'] },
        public: { http: [process.env.NEXT_PUBLIC_GETBLOCK_BASE_RPC || 'https://base.drpc.org'] }
    }
};

export const dedicatedMainnet = {
    ...mainnet,
    rpcUrls: {
        ...mainnet.rpcUrls,
        default: { http: [process.env.NEXT_PUBLIC_ETH_RPC_URL || 'https://cloudflare-eth.com'] },
        public: { http: [process.env.NEXT_PUBLIC_ETH_RPC_URL || 'https://cloudflare-eth.com'] }
    }
};

const dedicatedBsc = {
    ...bsc,
    rpcUrls: {
        ...bsc.rpcUrls,
        default: { http: [process.env.NEXT_PUBLIC_BNB_RPC_URL || 'https://bsc.publicnode.com'] },
        public: { http: [process.env.NEXT_PUBLIC_BNB_RPC_URL || 'https://bsc.publicnode.com'] }
    }
};

const dedicatedPolygon = {
    ...polygon,
    rpcUrls: {
        ...polygon.rpcUrls,
        default: { http: ['https://polygon.drpc.org'] },
        public: { http: ['https://polygon.drpc.org'] }
    }
};

const dedicatedArbitrum = {
    ...arbitrum,
    rpcUrls: {
        ...arbitrum.rpcUrls,
        default: { http: ['https://arbitrum.drpc.org'] },
        public: { http: ['https://arbitrum.drpc.org'] }
    }
};

const dedicatedOptimism = {
    ...optimism,
    rpcUrls: {
        ...optimism.rpcUrls,
        default: { http: ['https://optimism.drpc.org'] },
        public: { http: ['https://optimism.drpc.org'] }
    }
};

// Clean standard EVM production networks only.
// Non-standard chains (Monad placeholder, Galactica) cause MetaMask Mobile
// and WalletConnect v2 relayer to reject session proposals with "Failed to publish custom payload".
export const networks: [AppKitNetwork, ...AppKitNetwork[]] = [
    dedicatedMainnet, 
    dedicatedBase, 
    dedicatedArbitrum, 
    dedicatedOptimism, 
    dedicatedPolygon, 
    dedicatedBsc,
    linea,
    avalanche,
    zksync
];

// Dynamically resolve application origin.
// In WalletConnect v2, metadata.url MUST match the actual WebSocket origin (e.g. https://ledgerchat.org).
// Any domain mismatch between the origin header and metadata.url triggers relayer rejection ("Failed to publish payload").
const appOrigin = typeof window !== 'undefined' && window.location.origin 
    ? window.location.origin 
    : (process.env.NEXT_PUBLIC_APP_URL || 'https://ledgerchat.org');

export const metadata = {
    name: 'Ledger Chat',
    description: 'Encrypted messenger with private payments on Aztec Network',
    url: appOrigin,
    icons: [`${appOrigin}/icon-512.png`],
    // No `redirect`: it is for native apps (deep links back into an app). For a website, a wallet that
    // follows `redirect.universal` opens ledgerchat.org in a NEW browser tab, away from the tab waiting
    // for the approval. On iOS 17+ a wallet cannot return to the browser by itself; the visitor taps
    // "‹ Safari" and /connect resumes (visibilitychange). Android wallets go to the background.
}

export const wagmiAdapter = new WagmiAdapter({
    ssr: true,
    storage: createStorage({ storage: cookieStorage as any }),
    projectId,
    networks,
    connectors: [
        // [MOBILE FIX] Only add injected() when window.ethereum is present (desktop / in-app browser).
        // On iOS Safari window.ethereum is undefined, so injected() silently fails and prevents
        // WalletConnect from being selected as the default connector.
        ...(typeof window !== 'undefined' && Boolean((window as any).ethereum)
            ? [injected({ shimDisconnect: true })]
            : []),
        // No walletConnect() here: AppKit's WagmiAdapter provides its own WalletConnect connector
        // ("By default, EIP-6963 and WC connectors are provided out of the box", docs.reown.com
        // custom-connectors). The one that was added here had showQrModal: true, which Reown documents
        // as "must be false" next to AppKit: two WalletConnect connectors with the same id competed, and
        // on iPhone the page waited on one pairing while the wallet was handed the other, so it stayed on
        // "Continue in MetaMask" forever.
    ],
    // EIP-6963 multi-injected provider discovery is enabled on desktop so multiple
    // installed browser extensions (MetaMask, Phantom, Rabby, Coinbase) are all discovered
    // without conflicting. Disabled on phone browsers where window.ethereum is absent.
    multiInjectedProviderDiscovery: typeof window !== 'undefined' ? !isPhoneBrowserWithoutWallet() : false,
})

export const config = wagmiAdapter.wagmiConfig

const queryClient = new QueryClient()

/**
 * One-Click Auth, phone browsers only (Safari, Chrome; no wallet injected in the page): AppKit asks the
 * wallet to connect AND sign the SIWE message in one trip (`wc_sessionAuthenticate` where the wallet
 * supports it, else connect then sign inside the AppKit sheet). Without it the visitor goes to the wallet
 * twice and, on iPhone, comes back by hand twice. The signature is checked by the same /api/siwe/verify,
 * which sets the session cookies. /connect then only waits for the session (ConnectPage.tsx).
 * Off unless NEXT_PUBLIC_ONE_CLICK_AUTH=true: switch it on after the two-phone check in docs/CONNECT.md.
 */
function isPhoneBrowserWithoutWallet(): boolean {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
    const phone = iPadOS || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    return phone && !(window as any).ethereum;
}
export const ONE_CLICK_AUTH = process.env.NEXT_PUBLIC_ONE_CLICK_AUTH === 'true' && isPhoneBrowserWithoutWallet();

let starting: Promise<WalletWindow | null> | null = null;
let made: WalletWindow | null = null;
const makeOnce = (create: () => WalletWindow): WalletWindow => (made ??= create());

/**
 * Opens the wallet library, once. It contacts Reown as soon as it starts, so only what connects a wallet starts it
 * (walletLibraryNeeded in lib/wallet/walletWindow.ts); it did on every page until 24 Dec 2026, and in every chat until 25 Dec.
 * Its window (config/appkit-window.ts, 390 KB) is a piece of its own since 26 Dec: whoever opens the sign-in and enters with a passkey does
 * not download it.
 */
function startWalletLibrary(): Promise<WalletWindow | null> {
    return starting ??= retryImport(() => import('./appkit-window'))
        .then(({ createWindow }) => makeOnce(createWindow))
        .catch((e) => { starting = null; console.warn('[AppKit] The wallet window did not load:', e); return null; });
}
registerWalletLibrary(startWalletLibrary);
/** The same start, once, for a screen that has the window in hand already: it is there when this returns (components/zk/PrivateWalletPanel.tsx). */
export function startWalletLibraryWith(createWindow: () => WalletWindow): void {
    try { starting = Promise.resolve(makeOnce(createWindow)); } catch (e) { console.warn('[AppKit] The wallet window did not start:', e); }
}


export function Web3ModalProvider({ children, cookies }: { children: ReactNode; cookies: string | null }) {
    useMoneyInApp(); // drawn again when Chrome says which edition an installed window is
    const pathname = usePathname();
    // In the effect, when the address of the page is already the new one: the rule reads ?wallet=1 in it.
    useEffect(() => { if (walletLibraryNeeded(pathname)) void startWalletLibrary(); }, [pathname]);
    let initialState;
    try {
        initialState = cookieToInitialState(wagmiAdapter.wagmiConfig, cookies);
    } catch (error: any) {
        console.log('[AppKit] Wagmi cookie state fallback active (Client-side state will be used)');
        initialState = undefined;
    }

    return (
        <WagmiProvider config={wagmiAdapter.wagmiConfig as any} initialState={initialState}>
            <QueryClientProvider client={queryClient}>
                {children}
            </QueryClientProvider>
        </WagmiProvider>
    )
}


