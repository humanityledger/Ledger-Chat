/**
 * lib/chat/draft-sync.ts: the text being typed in a chat, kept in step across your devices.
 *
 * Report of 1 Dec 2026: text typed on the computer appeared on the phone, but deleting or changing
 * it never did. The receiving side only filled an empty box (`cur ? cur : remote`), so after the
 * first value every later one, including the empty one, was ignored. Two more faults travelled
 * with it: the full device snapshot sent drafts as stored on disk (base64) while live updates sent
 * plain text, and the snapshot was written back to disk without the encoding the app reads.
 *
 * The rule now, as in other messengers: the box follows the other device as long as what it shows
 * came from that device; once you type here, your text wins until the other device sends again.
 */

/** How the app stores a draft on this device (localStorage `ledger_draft_<account>_<peer>`). */
export function encodeDraft(text: string): string {
  return btoa(encodeURIComponent(text));
}

/** The text of a draft as stored on this device, or the raw value when it is not encoded. */
export function decodeDraft(stored: string): string {
  try {
    return decodeURIComponent(atob(stored));
  } catch {
    return stored;
  }
}

/**
 * What the input box shows after a draft arrives from another device.
 * `current` is the box now; `lastFromRemote` is the last value this device took from the other one.
 */
export function inputAfterRemoteDraft(current: string, lastFromRemote: string, remote: string | null | undefined): string {
  const incoming = typeof remote === 'string' ? remote : '';
  if (current === '' || current === lastFromRemote) return incoming;
  return current; // typed here since: keep it
}
