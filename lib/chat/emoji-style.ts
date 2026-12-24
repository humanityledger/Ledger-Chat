/**
 * lib/chat/emoji-style.ts — which emoji you see (design 234, 24 Dec 2026).
 *
 * The synced setting `emoji_style` (lib/settings/schema.ts) is 'system' (the default: the device draws its own emoji,
 * Apple's, Google's, Microsoft's or others) or 'app' (Twemoji, the same drawing on every device). With 'app',
 * lib/wallet/SettingsEnginePXE.ts puts data-emoji="app" on <html>, and app/ledger-tokens.css turns the slot
 * --font-emoji of the three type stacks (and of the chat typefaces, lib/chat/fonts.ts) into the face "Ledger Emoji",
 * served from our own site (EMOJI_FONT_URL). Nothing else changes: the characters you send are the same Unicode, and
 * the person who receives them sees whatever their own device or setting draws.
 *
 * The file is fetched only once a page shows an emoji with 'app' on, from our site and never from a third party;
 * the service worker keeps it (/fonts/ is immutable in public/sw.js). Until it arrives, and offline before the first
 * download, the device's own emoji show (font-display: swap). Licence: public/fonts/twemoji/LICENSE.txt.
 */

export type EmojiStyle = 'system' | 'app';

export const EMOJI_STYLES: readonly EmojiStyle[] = ['system', 'app'];

/** The attribute on <html> that app/ledger-tokens.css reads. */
export const EMOJI_ATTR = 'data-emoji';

/** Served from public/, versioned in its name because /fonts/ is cached as immutable. */
export const EMOJI_FONT_URL = '/fonts/twemoji/twemoji-mozilla-0.7.0.woff2';
export const EMOJI_LICENSE_URL = '/fonts/twemoji/LICENSE.txt';

/** The row of the board, drawn in the style that is on. */
export const EMOJI_SAMPLE = '😀 👍 ❤️ 🙏 🎉';

export function isEmojiStyle(v: unknown): v is EmojiStyle {
  return v === 'system' || v === 'app';
}

/** Only a stored 'app' turns Twemoji on: anything missing or malformed keeps the device's own emoji. */
export function emojiStyleOf(v: unknown): EmojiStyle {
  return v === 'app' ? 'app' : 'system';
}

type AttrTarget = { setAttribute(name: string, value: string): void; removeAttribute(name: string): void };

/** Sets or clears EMOJI_ATTR on an element (the document's <html> in the app). Idempotent. */
export function applyEmojiStyle(el: AttrTarget | null | undefined, value: unknown): void {
  if (!el) return;
  if (emojiStyleOf(value) === 'app') el.setAttribute(EMOJI_ATTR, 'app');
  else el.removeAttribute(EMOJI_ATTR);
}
