/**
 * lib/backup/messages.ts — what the backup sheets (designs 031 and 032) say when something fails.
 *
 * lib/backup/encrypted-archive.ts and restoreChatHistory (lib/chat/indexeddb.ts) throw English
 * sentences; the sheet showed them as they came, untranslated, and a file that is not JSON showed
 * the parser's own message. This turns each one into a dictionary key (English is the key) with its
 * parameters, so the sheet passes it through t(). Anything unknown becomes the sheet's own fallback
 * ("Export failed.", "Restore failed."): a browser's internal error is not a sentence for people.
 */

import { MIN_PASSPHRASE } from '@/lib/backup/encrypted-archive';

export interface BackupMessage {
  key: string;
  params?: Record<string, string | number>;
}

/** Sentences the archive and the restore throw as they are; each is a key in lib/i18n/messages. */
export const KNOWN_BACKUP_MESSAGES = [
  'Use more than one repeated character.',
  'This is not a Ledger Chat archive.',
  'Wrong passphrase or damaged file.',
  'This archive does not contain a chat history.',
  'This archive belongs to another wallet. Sign in with that wallet to restore it.',
] as const;

const MIN_LENGTH = /^Use at least (\d+) characters\.$/;

/** A sentence from the archive code, as a key and its parameters; null when it is not one of ours. */
export function backupProblem(text: string | null | undefined): BackupMessage | null {
  if (!text) return null;
  const min = MIN_LENGTH.exec(text);
  if (min) return { key: 'Use at least {n} characters.', params: { n: Number(min[1]) || MIN_PASSPHRASE } };
  return (KNOWN_BACKUP_MESSAGES as readonly string[]).includes(text) ? { key: text } : null;
}

/** What to show for an error thrown while exporting or restoring. */
export function backupErrorMessage(error: unknown, fallback: string): BackupMessage {
  // JSON.parse of a file that is not an archive (a photo, a PDF): say that, not the parser's words.
  if (error instanceof SyntaxError) return { key: 'This is not a Ledger Chat archive.' };
  const text = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return backupProblem(text) ?? { key: fallback };
}
