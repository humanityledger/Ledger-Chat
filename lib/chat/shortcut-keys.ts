/**
 * Keyboard shortcut labels for the desktop chat (design 041, 15 Dec 2026).
 *
 * The handler in LedgerChatV2 accepts Ctrl or ⌘ (`e.metaKey || e.ctrlKey`), so the label follows
 * the keyboard the person has: ⌘ on Apple platforms, Ctrl elsewhere. Pure, so it can be tested
 * without a browser; the caller passes `navigator.userAgentData?.platform || navigator.platform`.
 */

export function isApplePlatform(platform: string | null | undefined): boolean {
  return /^(mac|iphone|ipad|ipod)/i.test(String(platform ?? '').trim());
}

/** "Ctrl + K" or "⌘ K" for one key; the key is shown in capitals ("/" stays "/"). */
export function shortcutLabel(key: string, platform: string | null | undefined): string {
  const k = String(key ?? '').trim().toUpperCase();
  return isApplePlatform(platform) ? `⌘ ${k}` : `Ctrl + ${k}`;
}
