/**
 * lib/status/notices.ts: dated security notices shown on /status (7 Dec 2026).
 *
 * A notice is not an incident: nothing is down because of it, so it never changes a bar, the overall
 * state or incidents() (lib/status/logic.ts). It links to the page that explains it. Texts are English
 * source strings, translated through the interface dictionaries (lib/i18n/messages/<locale>.json).
 */
import { BN254_WARNING } from '@/lib/security/bn254';

export interface StatusNotice {
  id: string;
  /** ISO date of the event the notice is about. */
  date: string;
  title: string;
  text: string;
  href: string;
  linkLabel: string;
}

export const STATUS_NOTICES: StatusNotice[] = [
  {
    id: 'bn254-2026-12-06',
    date: BN254_WARNING.date,
    title: 'Security notice: BN254',
    text: 'The Ethereum Foundation advised that the BN254 curve be treated as insecure. Your messages do not rely on it; private payments on Aztec and ZKPassport verification do. Nothing is down because of it.',
    href: '/docs/bn254',
    linkLabel: 'What it means for you',
  },
];
