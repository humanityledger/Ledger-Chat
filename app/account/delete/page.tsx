import type { Metadata } from 'next';
import { DeleteAccountPage } from '@/components/settings/DeleteAccountPage';

/**
 * /account/delete — delete a Ledger Chat account from the web (design 020). Google Play requires a
 * web page where anyone can ask for their account to be deleted without the app; App Store asks for
 * the same inside the app (Settings › Profile and devices › Delete account). Both use DELETE /api/user/account.
 */
export const metadata: Metadata = {
  title: 'Delete your account · Ledger Chat',
  description: 'Delete your Ledger Chat account and the data our servers hold for it.',
  robots: { index: true, follow: true },
};

export default function Page() {
  return <DeleteAccountPage />;
}
