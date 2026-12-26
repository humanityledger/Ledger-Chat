'use client';

/**
 * components/zk/PrivateWalletPanel.tsx: the private wallet, as every screen opens it. Until 26 Dec 2026 it also started the wallet library for
 * its card for DAI, which used the library's own hook. The card opens the window like every other screen now (lib/wallet/walletWindow.ts),
 * so nobody hears of a person who has not asked for it.
 */
export { ZkWalletPanel as PrivateWalletPanel } from '@/components/zk/ZkWalletPanel';
