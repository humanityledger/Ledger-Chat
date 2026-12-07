import type { Metadata } from 'next';
import EthereumWalletLoader from '@/components/wallet-access/EthereumWalletLoader';

export const metadata: Metadata = { title: 'Private wallet', robots: { index: false, follow: false } };

/** /wallet: the private wallet of the signed-in account, without the chat (lib/access/ethereum-wallet.ts). */
export default function WalletPage() {
  return <EthereumWalletLoader />;
}
