/**
 * lib/aztec/oxide/consent.ts — what a person agrees to before the first payment through Oxide
 * (prompt F2.4), shown once per device and remembered in this browser only.
 *
 * The text follows what the enclave code shows it receives (docs/aztec/OXIDE_INTEGRATION.md §2): the
 * enclave sees who sends, who receives and how much, and the key that marks the sender's spent notes.
 * Bump CONSENT_VERSION whenever the text changes, so everyone reads the new one.
 */
export const CONSENT_VERSION = 'oxide-consent-v1';
export const CONSENT_STORAGE_KEY = 'hl.wallet.oxide_consent';

export const OXIDE_CONSENT = {
  title: 'Payments through Oxide',
  body: 'Payments in DAI through Oxide are checked twice: by Aztec’s proof and by a hardware enclave (AWS Nitro) run by zk.money and Aztec Labs. Both must agree before funds can leave the bridge. The enclave sees who sends, who receives and how much, and the key that marks your spent notes for this token. Its operators’ servers see only encrypted data. Withdrawals need a live enclave.',
  learnMore: 'Learn more',
  learnMoreHref: '/docs/bn254',
  accept: 'Continue',
  decline: 'Not now',
} as const;

type ConsentStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function hasConsented(storage: ConsentStorage | null): boolean {
  try {
    return storage?.getItem(CONSENT_STORAGE_KEY) === CONSENT_VERSION;
  } catch {
    return false;
  }
}

export function recordConsent(storage: ConsentStorage | null): boolean {
  try {
    if (!storage) return false;
    storage.setItem(CONSENT_STORAGE_KEY, CONSENT_VERSION);
    return true;
  } catch {
    return false;
  }
}
