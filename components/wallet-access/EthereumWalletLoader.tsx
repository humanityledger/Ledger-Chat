'use client';
import dynamic from 'next/dynamic';

// Wallet libraries and the proving code only run in the browser.
export default dynamic(() => import('./EthereumWalletPage'), { ssr: false, loading: () => <main id="main-content" className="min-h-[100dvh] bg-white" aria-busy="true" /> });
