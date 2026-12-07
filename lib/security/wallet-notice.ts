/**
 * lib/security/wallet-notice.ts — the one security notice the private wallet shows (7 Dec 2026).
 *
 * Shown once per device on the wallet's overview, until the person dismisses it. The dismissal is
 * remembered in this browser only (like "hide amounts", components/zk/wallet/WalletUI.tsx): it is a
 * display choice the person makes, it is never sent anywhere and it changes nothing the wallet does.
 * It is not a synced setting (lib/settings/schema.ts), because those follow the account to every
 * device; a notice someone has not seen on a new device should still be shown there once.
 *
 * The permanent line "Proofs (BN254)" in the Security view stays whether or not this is dismissed.
 */
import { STATUS_NOTICES } from '@/lib/status/notices';

export interface WalletNotice {
  /** Same id as the /status notice it repeats. */
  id: string;
  title: string;
  linkLabel: string;
  href: string;
}

const bn254 = STATUS_NOTICES.find((n) => n.id === 'bn254-2026-12-06')!;

/** The current notice, or null when there is none to show. */
export const WALLET_NOTICE: WalletNotice | null = {
  id: bn254.id,
  title: 'Security notice about BN254',
  linkLabel: 'What it means for your payments',
  href: bn254.href,
};

/** localStorage key; the value is the id of the last notice dismissed on this device. */
export const NOTICE_STORAGE_KEY = 'hl.wallet.notice_dismissed';

/** The part of Storage the helpers need (localStorage in the browser, a Map in tests). */
export type NoticeStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** True when this notice should be shown on this device. Unreadable storage shows it. */
export function noticeVisible(notice: WalletNotice | null, storage: NoticeStorage | null): boolean {
  if (!notice) return false;
  try {
    return storage?.getItem(NOTICE_STORAGE_KEY) !== notice.id;
  } catch {
    return true;
  }
}

/** Remembers the dismissal. Returns false when the browser does not keep it (then it lasts for this page). */
export function dismissNotice(notice: WalletNotice, storage: NoticeStorage | null): boolean {
  try {
    if (!storage) return false;
    storage.setItem(NOTICE_STORAGE_KEY, notice.id);
    return true;
  } catch {
    return false;
  }
}
