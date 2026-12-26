/**
 * Design 054 (26 Dec 2026, decided by the operator: form B of docs/plan/fichas/054-nuevo-chat.md):
 * «New chat» opens a sheet of its own. Pure, so the sheet, the list search and the harness agree.
 *
 *   filterNewChatContacts  your saved contacts, filtered on this device as you type (no accents,
 *                          no case), A to Z; the verified name wins over the one you saved
 *   startTarget            which text opens a chat directly: the same three rules the list
 *                          search had (a Ledger Chat link, a 0x address of 40 hex, an exact
 *                          @username); anything else only filters
 *
 * Nothing here reaches the network: looking a person up on Ledger Chat stays in «Add a contact» (184),
 * and only when the person asks for it.
 */
import { looksLikeUsername, parseProfileLink } from '@/lib/chat/usernames';
import type { SavedContact } from '@/lib/chat/contacts-list';

export interface NewChatContact {
  peerAddress: string;
  /** The verified name when there is one, else the name you saved (may be empty). */
  name: string;
  verified: boolean;
}

/** Lower case without accents, so «irene» finds «Irene» and «jose» finds «José». */
export function foldForMatch(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const byName = (a: NewChatContact, b: NewChatContact) => {
  // A contact without a name goes after the named ones (it shows as an address).
  if (!a.name !== !b.name) return a.name ? -1 : 1;
  const c = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  return c !== 0 ? c : a.peerAddress.localeCompare(b.peerAddress);
};

export function filterNewChatContacts(
  contacts: readonly SavedContact[],
  query: string,
  verifiedName: (address: string) => string | null | undefined,
): NewChatContact[] {
  const q = foldForMatch(query).replace(/^@+/, '');
  const seen = new Set<string>();
  const out: NewChatContact[] = [];
  for (const c of contacts) {
    const key = String(c?.peerAddress || '').toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const v = verifiedName(key);
    const verified = typeof v === 'string' && v.trim().length > 0;
    const saved = String(c.name || '').trim();
    // A «name» that is only an address counts as no name: it sorts after the named contacts.
    const name = verified ? (v as string).trim() : /^0x[0-9a-f]/i.test(saved) ? '' : saved;
    if (q) {
      // The verified name, the name you saved and the address all count.
      const hay = [name, saved, key].map(foldForMatch);
      if (!hay.some((h) => h.includes(q))) continue;
    }
    out.push({ peerAddress: c.peerAddress, name, verified });
  }
  return out.sort(byName);
}

export type StartTarget =
  | { kind: 'link' }
  | { kind: 'address'; address: string }
  | { kind: 'username'; username: string };

/** What the typed text opens directly, or null when it only filters. */
export function startTarget(input: string): StartTarget | null {
  const q = String(input || '').trim();
  if (!q) return null;
  if (parseProfileLink(q)) return { kind: 'link' };
  if (/^0x[0-9a-fA-F]{40}$/.test(q)) return { kind: 'address', address: q };
  if (looksLikeUsername(q)) return { kind: 'username', username: q.replace(/^@+/, '').toLowerCase() };
  return null;
}
