/**
 * What is ours and not words, wherever it is in the text: a file, an agreement or a sealed note (they carry a key), a place,
 * a voice note, a signal.
 */
const NOT_WORDS = /"(?:hl|ledger)\.[a-z]|\[(?:LIVE)?LOCATION\]|\[(?:ATTACHMENT|PREMIUM):|\[GIF\]http|__(?:AUDIO|MEDIA)__|^\s*__[A-Z][A-Z_]+__/;

/**
 * The start of a message for the notice of this device, without the mark of a reply or a forward. Bounded: the text is
 * somebody else's. Empty when it is not words: this goes through our server and the browser's push service, and the chat
 * already gives the words that stand for those («Photo»), so what reaches here raw is a mistake and is not sent.
 */
export function previewText(content: string): string {
  const start = content.slice(0, 1_000);
  const text = start.replace(/^__[A-Z_]{1,32}__[^:]{0,300}::?/, '');
  // Before and after: the mark that is taken off could be that of what must not go.
  return /__(?:AUDIO|MEDIA)__/.test(start) || NOT_WORDS.test(text) ? '' : text.slice(0, 100);
}
