/**
 * Design 188 (16 Dec 2026): the Contacts tab as the board draws it — how many, then the verified
 * people, then the rest. Pure, so the tab in LedgerChatV2 and the chat list harness sort the same way.
 *
 * "Verified" means what the gold tick means everywhere else: lib/personhood/verified-names.ts has a
 * name from the person's ZKPassport document for that address. Not known yet (undefined) counts as not
 * verified until the answer arrives; the tab re-renders when it does.
 */

export interface SavedContact {
  peerAddress: string;
  name: string;
}

export interface ContactRow {
  peerAddress: string;
  /** The verified name when there is one, else the name you saved (may be empty). */
  name: string;
  verified: boolean;
}

export interface ContactSections {
  verified: ContactRow[];
  unverified: ContactRow[];
  total: number;
}

const byName = (a: ContactRow, b: ContactRow) => {
  // A contact without a name goes after the named ones (it shows as an address).
  if (!a.name !== !b.name) return a.name ? -1 : 1;
  const c = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  return c !== 0 ? c : a.peerAddress.localeCompare(b.peerAddress);
};

export function contactSections(
  contacts: readonly SavedContact[],
  verifiedName: (address: string) => string | null | undefined,
): ContactSections {
  const seen = new Set<string>();
  const verified: ContactRow[] = [];
  const unverified: ContactRow[] = [];
  for (const c of contacts) {
    const key = String(c?.peerAddress || '').toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const v = verifiedName(key);
    if (typeof v === 'string' && v.trim()) verified.push({ peerAddress: c.peerAddress, name: v.trim(), verified: true });
    else unverified.push({ peerAddress: c.peerAddress, name: String(c.name || '').trim(), verified: false });
  }
  verified.sort(byName);
  unverified.sort(byName);
  return { verified, unverified, total: verified.length + unverified.length };
}
