/**
 * lib/i18n/preview.ts: what stands in the place of a message, in the reader's language.
 *
 * formatMessagePreview (components/terminal/LedgerChatV2.tsx) says «Voice message» or «Photo» for a message that is not text.
 * Those words are data: they are stored as the last line of a chat, compared and copied, so they stay in English there and are
 * translated here, at the moment of showing them. Until 25 Dec 2026 only calls were: in the list, in the notices of the phone
 * and in a quoted reply, somebody reading in Spanish saw «Voice message».
 *
 * Only a line that is exactly one of these is translated. In the list of chats, somebody whose whole message is the word «Photo»
 * sees it translated: the stored line does not say which of the two it was. Everywhere else it stays as written.
 */
import type { Translate } from './runtime';
import { CALL_ENTRY_LABELS } from '@/lib/chat/callLog';

export const PREVIEW_LABELS: readonly string[] = [
  'Message', 'This message was deleted', 'Message updated', 'Encrypted message',
  'Voice message', 'Photo', 'Video', 'File', 'Attachment', 'Location', 'Poll', 'Sticker', 'GIF', 'Article',
  'Call', 'Video call', 'Voice call', ...CALL_ENTRY_LABELS,
  'Sealed note', 'Sealed file', 'Record',
  'Payment', 'Invoice', 'Gift', 'Private agreement', 'Private payment', 'Private escrow', 'Private payment stream', 'Payment request', 'Payment stream',
  'Asked for your Aztec address', 'Shared an Aztec address',
  'Private tip (legacy message)', 'Private payment (legacy message)', 'Escrow (legacy message)',
];
const KNOWN: ReadonlySet<string> = new Set(PREVIEW_LABELS);

/** The ones that carry a text of their own: only what is ours is translated. */
export const PREVIEW_PATTERNS: ReadonlyArray<readonly [prefix: string, key: string]> = [
  ['Disappearing: ', 'Disappearing: {text}'],
  ['Article: ', 'Article: {text}'],
  ['Video call scheduled: ', 'Video call scheduled: {text}'],
  ['Voice call scheduled: ', 'Voice call scheduled: {text}'],
];

/** `raw`: the message itself, where it is at hand. Then a person who wrote «Photo» reads «Photo». */
export function previewWords(line: string, t: Translate, raw?: string): string {
  if (raw !== undefined && raw.trim() === line) return line;
  if (KNOWN.has(line)) return t(line);
  for (const [prefix, key] of PREVIEW_PATTERNS) if (line.startsWith(prefix)) return t(key, { text: previewWords(line.slice(prefix.length), t) });
  return line;
}

/** The state of one's own message, as sendStatusLabel says it. «Read» alone is also a button and a figure of the dashboard, and in Spanish it said «Lectura». */
export const statusWords = (label: string, t: Translate): string => t(label === 'Read' ? 'Read by the other person' : label);
