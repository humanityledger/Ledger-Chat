/**
 * Design 151, a reply to a story: a normal message of the private chat that carries a short quote of
 * the story it answers (ficha docs/plan/fichas/151-respuesta-a-una-historia.md).
 *
 * It travels in the quoted-reply wrapper the chat already sends (design 080):
 *   `__REPLY__story-<kind>-<storyId>__SNIPPET__<text>__::<body>`
 * so a version of the app without this file still shows it as a reply with its quote. The id names
 * the kind of story (text, photo or video) and the story it answers; the snippet is the first 80
 * characters of a text story and empty for a photo or a video: no picture of the story travels in
 * the message. Nothing here is sent to our server: the reply goes through XMTP like any message.
 */

export type StoryQuoteKind = 'text' | 'image' | 'video';

export const STORY_REPLY_PREFIX = 'story-';
const SNIPPET_MAX = 80;
/** Story ids are cuids; anything else (an underscore pair would break the wrapper) is refused. */
const STORY_ID = /^[A-Za-z0-9-]{1,64}$/;
const REPLY_ID = /^story-(text|image|video)-([A-Za-z0-9-]{1,64})$/;

export interface StoryForReply {
  id: string;
  mediaType: string;
  /** The text of a text story; the media reference of a photo or video, never quoted. */
  contentUrl: string;
}

export function storyQuoteKind(mediaType: string): StoryQuoteKind {
  return mediaType === 'image' ? 'image' : mediaType === 'video' ? 'video' : 'text';
}

/** The id a reply quotes for this story, or null when the story id is not one the app makes. */
export function storyReplyId(story: Pick<StoryForReply, 'id' | 'mediaType'>): string | null {
  const id = String(story?.id ?? '');
  if (!STORY_ID.test(id)) return null;
  return `${STORY_REPLY_PREFIX}${storyQuoteKind(String(story.mediaType ?? ''))}-${id}`;
}

/** The story a quoted id points at, or null when the id is an ordinary message id. */
export function parseStoryReplyId(replyId: unknown): { kind: StoryQuoteKind; storyId: string } | null {
  if (typeof replyId !== 'string') return null;
  const m = REPLY_ID.exec(replyId);
  return m ? { kind: m[1] as StoryQuoteKind, storyId: m[2] } : null;
}

export function isStoryReplyId(replyId: unknown): boolean {
  return parseStoryReplyId(replyId) !== null;
}

/**
 * What the quote carries: the start of a text story, on one line, without the wrapper's markers.
 * A photo or a video carries nothing: the quote names its kind instead.
 */
export function storyQuoteSnippet(story: Pick<StoryForReply, 'mediaType' | 'contentUrl'>): string {
  if (storyQuoteKind(String(story?.mediaType ?? '')) !== 'text') return '';
  const text = String(story?.contentUrl ?? '')
    .replace(/__/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > SNIPPET_MAX ? `${text.slice(0, SNIPPET_MAX - 1).trimEnd()}…` : text;
}

/** The reply context the chat's composer takes (the `replyingTo` of LedgerChatV2), or null. */
export function storyReplyContext(story: StoryForReply): { id: string; content: string; story: StoryQuoteKind } | null {
  const id = storyReplyId(story);
  if (!id) return null;
  return { id, content: storyQuoteSnippet(story), story: storyQuoteKind(String(story.mediaType ?? '')) };
}

/**
 * Whose story a quote is, seen from this device: a reply I sent answers the other person's story,
 * a reply I received answers mine. In a group there is no single other person.
 */
export function storyQuoteOwner(replyIsMine: boolean, peerName: string | null | undefined): { mine: true } | { mine: false; name: string | null } {
  if (!replyIsMine) return { mine: true };
  const name = typeof peerName === 'string' && peerName.trim() ? peerName.trim() : null;
  return { mine: false, name };
}
