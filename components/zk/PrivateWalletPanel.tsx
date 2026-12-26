'use client';

/**
 * components/zk/PrivateWalletPanel.tsx: the private wallet, as every screen opens it.
 *
 * Its card for DAI uses the wallet library's own hook, which fails if the library has not started, and since 25 Dec 2026 it does not
 * start by itself for an account without an Ethereum wallet (lib/wallet/walletWindow.ts). It starts here when the open wallet says that
 * it has that card: the forms that use the hook are drawn after a tap or after a reading of the network, always later than this. At once, and
 * not after a download like everywhere else since 26 Dec: those forms bring the library with them anyway.
 */
import { useEffect, type ComponentProps } from 'react';
import { ZkWalletPanel } from '@/components/zk/ZkWalletPanel';
import { startWalletLibraryWith } from '@/config/appkit';
import { createWindow } from '@/config/appkit-window';
import { useAztecWallet } from '@/lib/aztec/wallet/useAztecWallet';
import { getPrivateWallet } from '@/lib/aztec/wallet/client';

export function PrivateWalletPanel(props: ComponentProps<typeof ZkWalletPanel>) {
  const { state } = useAztecWallet('');
  const ready = state.phase === 'ready';
  useEffect(() => { if (ready && getPrivateWallet().oxideHost()) startWalletLibraryWith(createWindow); }, [ready]);
  return <ZkWalletPanel {...props} />;
}
