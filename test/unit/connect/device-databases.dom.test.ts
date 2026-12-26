// @vitest-environment jsdom
/**
 * K4 (26 Dec 2026): what stays in the browser after signing out. The dump of a real browser is scripts/ui/after-sign-out.mjs; here, the
 * same button with the databases that a used account has, in a browser that can list them and in one that cannot (Firefox before 126).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEPT_DATABASES, accountsHere, databasesToWipe } from '@/lib/connect/device-databases';

vi.mock('wagmi', () => ({ useDisconnect: () => ({ disconnectAsync: async () => {} }) }));
vi.mock('next-auth/react', () => ({ signOut: async () => {} }));
vi.mock('@/lib/store/wallet-store', () => ({ useWalletStore: { getState: () => ({ lockVault() {} }) } }));
vi.mock('@/lib/store/ui-store', () => ({ useUIStore: { getState: () => ({ setLinked() {} }) } }));
vi.mock('@/lib/push/this-browser', () => ({ forgetThisBrowser: async () => {} }));
vi.mock('@/lib/aztec/wallet/client', () => ({ getPrivateWallet: () => ({ disconnect: async () => {} }) }));
vi.mock('@/lib/aztec/wallet/wipe', () => ({ wipeLocalAztecStores: async () => ({ deleted: [], failed: [] }) }));
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, React });

const WHO = `0x${'Ab'.repeat(20)}`, who = WHO.toLowerCase();
/** Each file of the app that opens a database, and the name it has for this account. */
const OPENERS: Record<string, { name: string; says: string }> = {
  'lib/assistant/store.ts': { name: 'ledger-agent-v1', says: "DB_NAME = 'ledger-agent-v1'" },
  'lib/chat/indexeddb.ts': { name: 'HumanityLedgerChatDB', says: "dbName = 'HumanityLedgerChatDB'" },
  'lib/chat/pq-store.ts': { name: 'hl-pq-v2', says: "DB_NAME = 'hl-pq-v2'" },
  'lib/chat/private-notes.ts': { name: `hl_private_notes_v1_${who}`, says: "`hl_private_notes_v1_${String(wallet || 'anon').toLowerCase()}`" },
  'lib/chat/record-keys.ts': { name: 'hl-record-keys', says: "DB_NAME = 'hl-record-keys'" },
  'lib/chat/story-archive.ts': { name: `ledger-story-archive-${who}`, says: "STORY_ARCHIVE_DB_PREFIX = 'ledger-story-archive-'" },
  'lib/communities/mls-history-backfill.ts': { name: 'hl_community_history_v1', says: "DB = 'hl_community_history_v1'" },
  'lib/core/MediaArena.ts': { name: 'HumanityLedgerMediaDB', says: "DB = 'HumanityLedgerMediaDB'" },
  'lib/personhood/identity-local.ts': { name: `hl_identity_v1_${who}`, says: '`hl_identity_v1_${wallet.toLowerCase()}`' },
  'lib/storage/usage.ts': { name: 'keyval-store', says: "indexedDB.open('keyval-store')" },
  'lib/wallet-persistence.ts': { name: 'LedgerQuantumPersistence', says: "indexedDB.open('LedgerQuantumPersistence', 1)" },
  'lib/xmtp/client.ts': { name: 'hl_xmtp_inbox_cache_v1', says: "INBOX_IDB_NAME = 'hl_xmtp_inbox_cache_v1'" },
};

let idb: IDBFactory;
const make = (name: string) => new Promise<void>((ok, no) => {
  const r = idb.open(name);
  r.onupgradeneeded = () => { r.result.createObjectStore('s').put('something of mine', 'k'); };
  r.onsuccess = () => { r.result.close(); ok(); }; r.onerror = () => no(r.error);
});
const names = async () => (await idb.databases()).map((d) => d.name!).sort();
async function pressSignOut() {
  const { useSystemSignOut } = await import('@/hooks/useSystemSignOut');
  let press = async () => {};
  const Button = () => { press = useSystemSignOut().nuclearDisconnect; return null; };
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => { root.render(React.createElement(Button)); });
  await act(async () => { await press(); });
  await act(async () => root.unmount());
}
beforeEach(async () => {
  idb = new IDBFactory();
  vi.stubGlobal('indexedDB', idb); Object.defineProperty(window, 'indexedDB', { value: idb, configurable: true });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
  vi.spyOn(console, 'log').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {});
  localStorage.clear(); sessionStorage.clear();
  localStorage.setItem('system_session_v2', JSON.stringify({ wallet: WHO }));
  for (const { name } of Object.values(OPENERS)) await make(name);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** Files that name IndexedDB and leave nothing in it: they ask whether it exists, delete, or show a size. */
const NOT_OPENERS = [
  'components/chat/LedgerSettingsFull.tsx', 'components/communities/CommunityReader.tsx', 'components/terminal/LedgerChatV2.tsx', 'hooks/useSystemSignOut.ts',
  'lib/chat/peerProfiles.ts', 'lib/settings/localWipe.ts', 'lib/system/deviceChecks.ts', // the last one opens a probe and deletes it
];
describe('every database the app opens is accounted for', () => {
  // By the word, and by the libraries that hide it: however it is written, a file that opens one is seen here.
  const named = execFileSync('git', ['grep', '-l', '-E', String.raw`indexedDB|IDBFactory|['"](idb|idb-keyval|dexie|localforage)['"]`, '--', 'lib', 'components', 'hooks', 'app', ':!*/e2e/*'], { encoding: 'utf8' }).trim().split('\n');
  it('no file names one that is in neither list', () => { expect(named.sort()).toEqual([...Object.keys(OPENERS), ...NOT_OPENERS].sort()); });
  it.each(Object.entries(OPENERS))('%s', (file, { name, says }) => {
    expect(readFileSync(file, 'utf8')).toContain(says);
    expect([...databasesToWipe([who]), ...KEPT_DATABASES]).toContain(name);
  });
  it('and what the wallet libraries and the pieces that are gone left behind', () => {
    expect(databasesToWipe([who])).toEqual(expect.arrayContaining(['WALLET_CONNECT_V2_INDEXED_DB', 'walletconnect-v2', 'w3m-core-storage', 'w3m-storage', 'wagmi-cache', 'hl-pq-v1', `ledger-studio-v1-${who}`]));
    expect(databasesToWipe().join()).not.toMatch(/undefined|null|hl_identity|0x/);
    // The two lists never say both things of one.
    expect(databasesToWipe([who]).filter((n) => (KEPT_DATABASES as readonly string[]).includes(n) || /xmtp/i.test(n))).toEqual([]);
  });
});

describe('the accounts of this browser', () => {
  const OTHER = `0x${'cd'.repeat(20)}`;
  it.each([
    ['the session', () => localStorage.setItem('system_session_v2', JSON.stringify({ wallet: WHO }))],
    ['the session of a wallet', () => localStorage.setItem('system_session_v2', JSON.stringify({ address: WHO }))],
    ['this tab, with a session that cannot be read', () => { localStorage.setItem('system_session_v2', '{'); sessionStorage.setItem('system_wallet_addr', WHO); }],
    ['the browser, without a session', () => localStorage.setItem('system_wallet_addr', WHO)],
  ])('found in %s', (_, put) => { localStorage.clear(); sessionStorage.clear(); put(); expect(accountsHere()).toEqual([who]); });
  it('and every one whose passkey was used here, each once', () => {
    localStorage.setItem('hl.g8.passkey-creds.v1', JSON.stringify({ [who]: ['x'], [OTHER]: ['y'], nobody: ['z'] })); sessionStorage.setItem('system_wallet_addr', WHO);
    expect(accountsHere().sort()).toEqual([who, OTHER].sort());
  });
  it('nothing where there is nothing', () => { localStorage.clear(); expect(accountsHere()).toEqual([]); });
});

describe('after signing out', () => {
  it('a browser that lists its databases keeps two, and the store of the messages, on purpose', async () => {
    await make('xmtp-production-something');
    await pressSignOut();
    await vi.waitFor(async () => expect(await names()).toEqual([...KEPT_DATABASES, 'xmtp-production-something'].sort()));
  });
  it('and so does one that cannot list them: the verified person, the notes and the keys do not stay', async () => {
    // The first name fails: the others go all the same.
    let first = true;
    const deleteDatabase = (name: string) => { if (first) { first = false; void idb.deleteDatabase(name); throw new Error('no'); } return idb.deleteDatabase(name); };
    Object.defineProperty(window, 'indexedDB', { value: { open: idb.open.bind(idb), deleteDatabase }, configurable: true });
    await pressSignOut();
    await vi.waitFor(async () => expect(await names()).toEqual([...KEPT_DATABASES].sort()));
  });
  it('nothing in the other two stores names the account', async () => {
    for (const k of ['system_wallet_addr', 'hl.g8.passkey-session', `hl_devsync_${who}`, `ledger_onboarded_${who}`, 'hl_vault_master_v2', 'hl.link.self.v1', 'hl.g8.passkey-creds.v1']) localStorage.setItem(k, WHO);
    sessionStorage.setItem('system_wallet_addr', WHO);
    await pressSignOut();
    const left = [localStorage, sessionStorage].flatMap((s) => Object.keys(s).map((k) => `${k}=${s.getItem(k)}`));
    expect(left.filter((x) => x.toLowerCase().includes(who.slice(2)))).toEqual([]);
    expect(left.map((x) => x.split('=')[0]).sort()).toEqual(['__disconnected__', '__disconnected__', 'ledger_pin_required_after_logout']);
  });
});
