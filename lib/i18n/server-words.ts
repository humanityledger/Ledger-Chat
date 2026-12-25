/**
 * What the server answers, in words a person can use (25 Dec 2026).
 *
 * The server answers in English, and some of its sentences are for whoever writes the app ("Forbidden: …", "Internal server
 * error"). The screens showed them as they came, over a sentence of their own that was already translated. Here is what may be shown:
 * the ones that tell the person something, in their language, and for any other the screen's own sentence.
 */
import type { Translate } from './runtime';

/** What the server says → what is read. test/unit/i18n/server-words.test.ts checks that the server still says each, and its four translations. */
export const SAID: Record<string, string> = {
  // Contact requests
  'Too many contact requests. Try again later.': 'Too many contact requests. Try again later.',
  'Request was declined. You can try again after 24 hours.': 'They declined your request. You can send another one after 24 hours.',
  // Joining a community, or leaving it
  'Too many attempts to join. Wait a minute and try again.': 'Too many attempts to join. Wait a minute and try again.',
  'This invite is not valid.': 'This invite is not valid. Ask for a new one.',
  'This invite has no expiry and is not accepted.': 'This invite is not valid. Ask for a new one.',
  'The community associated with this invite no longer exists.': 'This community no longer exists.',
  'This invite was revoked: its author is no longer an admin of the community.': 'This invite has expired or was withdrawn. Ask for a new one.',
  'This invite link has expired or was revoked by the administrator.': 'This invite has expired or was withdrawn. Ask for a new one.',
  'This one-time invite has already been used.': 'Someone already used this invite, and it works only once. Ask for a new one.',
  'This community has too many pending requests. Try again later.': 'This community has too many requests waiting. Try again later.',
  'Only admins can change this.': 'Only admins can change this.',
  'Only the owner can delete this community': 'Only the owner can delete this community',
  'The owner cannot be removed. Delete the community instead.': 'The owner cannot be removed. Delete the community instead.',
  // Signing in
  'Too many sign-in attempts. Please wait and try again.': 'Too many attempts from this network. Wait a few minutes and try again.',
  'Complete the human presence check first.': 'First, follow the light with your finger. Then try again.',
  'Message issued in future — check your device clock.': 'The clock of this device is wrong. Set its date and time to automatic and try again.',
  'Signature not yet valid.': 'The clock of this device is wrong. Set its date and time to automatic and try again.',
  'Signature challenge expired — request a new sign-in.': 'It took too long, or the clock of this device is wrong. Try again.',
  'Signature challenge expired.': 'It took too long, or the clock of this device is wrong. Try again.',
  'Nonce expired or already used.': 'It took too long. Try again.',
  'No nonce in session. Request a new nonce.': 'It took too long. Try again.',
};

/** The server's sentence in the reader's words, or the screen's own (already translated) when it is not one to show. */
export function serverWords(said: unknown, otherwise: string, t: Translate): string {
  return typeof said === 'string' && Object.hasOwn(SAID, said) ? t(SAID[said]) : otherwise;
}
