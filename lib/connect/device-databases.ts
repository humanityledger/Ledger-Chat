/**
 * lib/connect/device-databases.ts: every database the app opens in a browser, and what signing out does with it (K4, 26 Dec 2026).
 *
 * Signing out asks the browser for its list and deletes all but the kept ones. Firefox had no such list until version 126 (the 115 ESR has
 * none), and there only five names were deleted: the card of the verified person, the notes, the messages of communities, the post-quantum
 * keys and the key of the assistant stayed. test/unit/connect/device-databases.dom.test.ts lists every file that names
 * IndexedDB, so a new one cannot be forgotten.
 */
const FIXED = [
  'HumanityLedgerChatDB', // lib/chat/indexeddb.ts
  'HumanityLedgerMediaDB', // lib/core/MediaArena.ts
  'hl_community_history_v1', // lib/communities/mls-history-backfill.ts
  'hl-record-keys', // lib/chat/record-keys.ts
  'hl-pq-v2', 'hl-pq-v1', // lib/chat/pq-store.ts, and the one before it
  'ledger-agent-v1', // lib/assistant/store.ts
  'keyval-store', // the prover's reference strings (lib/storage/usage.ts)
  // What the wallet libraries keep.
  'WALLET_CONNECT_V2_INDEXED_DB', 'walletconnect-v2', 'w3m-core-storage', 'w3m-storage', 'wagmi-cache',
] as const;

/** One per account, with its address at the end. */
const PER_ACCOUNT = [
  'hl_identity_v1_', // lib/personhood/identity-local.ts
  'hl_private_notes_v1_', // lib/chat/private-notes.ts
  'ledger-story-archive-', // lib/chat/story-archive.ts
  'ledger-studio-v1-', // Ledger Studio, removed on 17 Dec 2026
] as const;

/** Kept on purpose when signing out; the reason is next to each check in hooks/useSystemSignOut.ts. */
export const KEPT_DATABASES = ['hl_xmtp_inbox_cache_v1', 'LedgerQuantumPersistence'] as const;

/** What to delete when the browser cannot say what it has. `accounts` are the ones this browser knows of (accountsHere). */
export function databasesToWipe(accounts: readonly string[] = []): string[] {
  return [...FIXED, ...accounts.flatMap((who) => PER_ACCOUNT.map((p) => p + who))];
}

/**
 * The accounts that were open in this browser: the one that is signing out, under each name it is kept, and the ones whose passkey was used
 * here. Read before anything is erased.
 */
export function accountsHere(): string[] {
  const found = new Set<string>();
  const add = (v: unknown) => { if (typeof v === 'string' && /^0x[0-9a-f]{40}$/i.test(v)) found.add(v.toLowerCase()); };
  const read = (store: () => Storage, key: string, take: (raw: string) => void) => { try { const raw = store().getItem(key); if (raw) take(raw); } catch { /* that one cannot be read; the others may */ } };
  read(() => localStorage, 'system_session_v2', (raw) => { const s = JSON.parse(raw); add(s?.wallet); add(s?.address); });
  read(() => localStorage, 'hl.g8.passkey-creds.v1', (raw) => Object.keys(JSON.parse(raw) ?? {}).forEach(add));
  for (const store of [() => sessionStorage, () => localStorage]) read(store, 'system_wallet_addr', add);
  return [...found];
}
