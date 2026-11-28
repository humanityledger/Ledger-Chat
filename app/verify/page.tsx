import type { Metadata } from 'next';
import PersonhoodVerify from '@/components/connect/PersonhoodVerify';

export const metadata: Metadata = {
  title: 'Verify with ZKPassport · Ledger Chat',
  robots: { index: false, follow: false },
};

/** /verify: one person, one account (components/connect/PersonhoodVerify.tsx, docs/PERSONHOOD.md). */
export default function VerifyPage() {
  return <PersonhoodVerify />;
}
