/**
 * lib/calls/reactions.ts: emoji reactions during a call (3 Dec 2026).
 *
 * A reaction travels like the other call signals, as an end-to-end encrypted XMTP message
 * (__CALL_REACTION__:<emoji>), never through the PeerJS signalling server. It is a signal, so it
 * never shows in the conversation (isSystemSignal: every "__CALL_" message). Only the emojis below
 * are drawn: anything else in such a message is ignored.
 */
export const CALL_REACTION_PREFIX = '__CALL_REACTION__:';
export const CALL_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '👏'] as const;
export type CallReaction = (typeof CALL_REACTIONS)[number];

/** At most one reaction sent every this many milliseconds. */
export const CALL_REACTION_GAP_MS = 350;

export function callReactionSignal(emoji: string): string | null {
  return (CALL_REACTIONS as readonly string[]).includes(emoji) ? `${CALL_REACTION_PREFIX}${emoji}` : null;
}

/** The emoji of a reaction signal, or null when the message is not one we draw. */
export function parseCallReaction(content: unknown): CallReaction | null {
  if (typeof content !== 'string' || !content.startsWith(CALL_REACTION_PREFIX)) return null;
  const emoji = content.slice(CALL_REACTION_PREFIX.length);
  return (CALL_REACTIONS as readonly string[]).includes(emoji) ? (emoji as CallReaction) : null;
}
