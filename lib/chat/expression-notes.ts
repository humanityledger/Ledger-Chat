/**
 * lib/chat/expression-notes.ts — the line at the foot of the emoji, sticker and GIF panel
 * (designs 065 and 101). One sentence per tab, each backed by the code it describes:
 *
 * - Emoji: emoji-picker-react draws them with the system's own font (emojiStyle "native",
 *   components/chat/ExpressionPicker.tsx).
 * - Stickers: Ledger Chat's own packs, served from this site (lib/chat/stickers.ts). A sticker with
 *   a scene plays it when tapped; it plays on arrival only with "Sticker effects" on, which is off
 *   by default (components/chat/StickerSceneHost.tsx, stickerEffectsEnabled).
 * - GIF: the search goes to our server (app/api/gifs/route.ts), which asks GIPHY with the server's
 *   key; the GIF images themselves load from GIPHY's media servers (media*.giphy.com).
 *
 * The strings are the English i18n keys; the caller passes them through t().
 */

export type ExpressionNoteTab = 'emoji' | 'sticker' | 'gif';

export const EXPRESSION_NOTES = {
  emoji: "These are your system's own emoji.",
  stickerTapOnly:
    "Stickers are Ledger Chat's own. Some play a short moment across the chat when you tap them. Turn on Sticker effects in Chat appearance to play it when they arrive.",
  stickerOnArrival:
    "Stickers are Ledger Chat's own. Some play a short moment across the chat when they arrive and when you tap them.",
  gif: 'What you search for goes through our server to GIPHY. The GIFs load from GIPHY.',
} as const;

export function expressionNote(tab: ExpressionNoteTab, stickerEffectsOn: boolean): string {
  if (tab === 'emoji') return EXPRESSION_NOTES.emoji;
  if (tab === 'sticker') return stickerEffectsOn ? EXPRESSION_NOTES.stickerOnArrival : EXPRESSION_NOTES.stickerTapOnly;
  return EXPRESSION_NOTES.gif;
}
