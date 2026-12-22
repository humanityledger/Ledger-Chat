import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { NightShift } from '@/components/play/NightShift';

/** Night Shift, the daily game about approving what an AI agent does (docs/launch/NIGHT_SHIFT.md). */
// Per request, like every public page: the script nonce of the security policy changes each time.
export const dynamic = 'force-dynamic';

// Archivo, SIL Open Font License 1.1 (github.com/Omnibus-Type/Archivo): the letter of the launch films.
const archivo = localFont({ src: '../../components/play/archivo-var.woff2', variable: '--play-font', weight: '100 900', display: 'swap', declarations: [{ prop: 'font-stretch', value: '62% 125%' }] });

const TITLE = 'Night Shift: would you approve it?';
const DESCRIPTION = 'You are at dinner and your AI agent is working. Ten requests a night, the same for everyone: approve or decline. A free game by Ledger Chat, with nothing to install.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/play' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/play', type: 'website' },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};
export const viewport: Viewport = { themeColor: '#2a0c12' };

export default function Page() {
  return <NightShift fontClass={archivo.variable} />;
}
