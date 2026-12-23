/**
 * Design 052 (22 Dec 2026): chat folders. Kept in the device-sync store and sent only to your own
 * devices; nothing new reaches our server. Ficha: docs/plan/fichas/052-carpetas.md.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  MAX_FOLDERS, canFileChat, cleanFolderName, createFolder, deleteFolder, editFolder, folderChatCount, folderCountLabel,
  folderFilter, folderIdOfFilter, folderNameProblem, inFolder, newFolderId, readFolders, type ChatFolder,
} from '@/lib/chat/chat-folders';
import { isValidOp } from '@/lib/sync/lww';
import { DeviceStateStore } from '@/lib/sync/deviceState';
import { ChatFolderEditor, ChatFoldersSheet } from '@/components/chat/list/ChatFolders';
import { ChatListFilterEmpty, ChatListFilters } from '@/components/chat/list/ChatListChrome';

const SARA = '0x1111111111111111111111111111111111111111';
const MARC = '0x2222222222222222222222222222222222222222';
const GROUP = 'aabbccddeeff00112233445566778899';
const ID = 'mj3k2l0aaxyz';

const valid = (changes: Record<string, unknown>) => Object.entries(changes).every(([k, v]) => isValidOp([k, v, 1, 'device1']));

describe('reading the folders from the synced state (052)', () => {
  it('names and chats, in creation order, lower case, tombstones and strays skipped', () => {
    const folders = readFolders([
      ['folder:zzzzzz000001', 'Familia'],
      [`folder:${ID}`, '  Trabajo  '],
      [`infolder:${ID}:${SARA.toUpperCase().replace('0X', '0x')}`, true],
      [`infolder:${ID}:${MARC}`, null],
      [`infolder:${ID}:${GROUP}`, true],
      ['infolder:nosuchfolder:' + SARA, true],
      ['folder:gone00', null],
      ['folder:BAD', 'x'],
      ['folder:emptyy', '   '],
      ['archived:' + SARA, true],
    ]);
    expect(folders.map(f => f.name)).toEqual(['Trabajo', 'Familia']);
    expect(folders[0]).toEqual({ id: ID, name: 'Trabajo', peers: [SARA, GROUP].sort() });
    expect(folders[1].peers).toEqual([]);
  });
  it('accepts the store ops ([key, value, time, device]) as they are', () => {
    expect(readFolders([[`folder:${ID}`, 'A', 5, 'device1']])).toHaveLength(1);
    expect(readFolders([])).toEqual([]);
  });
});

describe('names (052)', () => {
  it('trims, collapses spaces, drops control characters and keeps 40 characters', () => {
    expect(cleanFolderName('  Mi   trabajo\n ')).toBe('Mi trabajo');
    expect(cleanFolderName('a\u0000b')).toBe('a b');
    expect(Array.from(cleanFolderName('ñ'.repeat(60)))).toHaveLength(40);
    expect(cleanFolderName(null)).toBe('');
  });
  it('an empty or repeated name is refused, a rename to its own name is not', () => {
    const folders: ChatFolder[] = [{ id: ID, name: 'Trabajo', peers: [] }];
    expect(folderNameProblem('   ', folders)).toBe('empty');
    expect(folderNameProblem('trabajo', folders)).toBe('duplicate');
    expect(folderNameProblem('Trabajo', folders, ID)).toBeNull();
    expect(folderNameProblem('Familia', folders)).toBeNull();
  });
});

describe('what each action writes (052)', () => {
  it('creates a folder with its chats, only keys the sync channel accepts', () => {
    const out = createFolder([], ' Trabajo ', [SARA, MARC.toUpperCase().replace('0X', '0x'), 'not-a-chat'], ID);
    if ('problem' in out) throw new Error(out.problem);
    expect(out.changes).toEqual({ [`folder:${ID}`]: 'Trabajo', [`infolder:${ID}:${SARA}`]: true, [`infolder:${ID}:${MARC}`]: true });
    expect(out.folder).toEqual({ id: ID, name: 'Trabajo', peers: [SARA, MARC] });
    expect(valid(out.changes)).toBe(true);
  });
  it('refuses the 21st folder and a repeated name', () => {
    const many = Array.from({ length: MAX_FOLDERS }, (_, i) => ({ id: `folder${String(i).padStart(4, '0')}`, name: `F${i}`, peers: [] }));
    expect(createFolder(many, 'Otra', [])).toEqual({ problem: 'too-many' });
    expect(createFolder([{ id: ID, name: 'Trabajo', peers: [] }], 'TRABAJO', [])).toEqual({ problem: 'duplicate' });
  });
  it('an edit writes only what changed', () => {
    const f: ChatFolder = { id: ID, name: 'Trabajo', peers: [SARA, MARC] };
    const same = editFolder([f], f, 'Trabajo', [MARC, SARA]);
    expect(same).toEqual({ changes: {} });
    const moved = editFolder([f], f, 'Oficina', [MARC, GROUP]);
    expect(moved).toEqual({ changes: { [`folder:${ID}`]: 'Oficina', [`infolder:${ID}:${GROUP}`]: true, [`infolder:${ID}:${SARA}`]: null } });
    if ('changes' in moved) expect(valid(moved.changes)).toBe(true);
  });
  it('deleting removes the folder and each of its chats, never the chats themselves', () => {
    const changes = deleteFolder({ id: ID, name: 'Trabajo', peers: [SARA, GROUP] });
    expect(changes).toEqual({ [`folder:${ID}`]: null, [`infolder:${ID}:${SARA}`]: null, [`infolder:${ID}:${GROUP}`]: null });
    expect(Object.keys(changes).some(k => /^(archived|deleted|cleared):/.test(k))).toBe(false);
    expect(valid(changes)).toBe(true);
  });
  it('two devices adding different chats at once keep both, and a delete reaches the other device', () => {
    const kv = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
    const phone = new DeviceStateStore(SARA, 'phonedevice1', kv());
    const laptop = new DeviceStateStore(SARA, 'laptopdevice1', kv());
    const made = createFolder([], 'Trabajo', [], ID);
    if ('problem' in made) throw new Error(made.problem);
    laptop.applyRemote(phone.set(made.changes));
    const a = phone.set({ [`infolder:${ID}:${MARC}`]: true });
    const b = laptop.set({ [`infolder:${ID}:${GROUP}`]: true });
    phone.applyRemote(b);
    laptop.applyRemote(a);
    for (const s of [phone, laptop]) expect(readFolders(s.snapshot())[0].peers).toEqual([MARC, GROUP].sort());
    laptop.applyRemote(phone.set(deleteFolder(readFolders(phone.snapshot())[0])));
    expect(readFolders(laptop.snapshot())).toEqual([]);
  });
});

describe('ids, filters and counts (052)', () => {
  it('ids sort by creation and fit the sync key', () => {
    const a = newFolderId(1_700_000_000_000, () => 0.5);
    const b = newFolderId(1_800_000_000_000, () => 0);
    expect(a < b).toBe(true);
    expect(a).toMatch(/^[a-z0-9]{6,24}$/);
    expect(isValidOp([`folder:${a}`, 'X', 1, 'device1'])).toBe(true);
  });
  it('the list filter goes there and back; fixed filters are not folders', () => {
    expect(folderIdOfFilter(folderFilter(ID))).toBe(ID);
    expect(folderIdOfFilter('payments')).toBeNull();
    expect(folderIdOfFilter('folder:../x')).toBeNull();
    expect(folderIdOfFilter(undefined)).toBeNull();
  });
  it('a chat is in a folder whatever its case; counts only the chats in your list', () => {
    const f: ChatFolder = { id: ID, name: 'Trabajo', peers: [SARA, MARC] };
    expect(inFolder(f, SARA.toUpperCase().replace('0X', '0x'))).toBe(true);
    expect(inFolder(null, SARA)).toBe(false);
    expect(folderChatCount(f, new Set([SARA]))).toBe(1);
    expect(folderCountLabel(1)).toEqual(['1 chat']);
    expect(folderCountLabel(6)).toEqual(['{count} chats', { count: 6 }]);
  });
  it('only chats the sync channel takes can be filed (addresses and XMTP group ids)', () => {
    expect(canFileChat(SARA)).toBe(true);
    expect(canFileChat(GROUP)).toBe(true);
    expect(canFileChat('community-x')).toBe(false);
    expect(canFileChat('')).toBe(false);
  });
});

const read = (p: string) => fs.readFileSync(p, 'utf8');
const v2 = read('components/terminal/LedgerChatV2.tsx');
const ui = read('components/chat/list/ChatFolders.tsx');
const chrome = read('components/chat/list/ChatListChrome.tsx');
const harness = read('components/chat/e2e/ChatListHarness.tsx');
const shots = read('scripts/ui/screenshots.mjs');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>);
const noop = () => undefined;

describe('the screens (052)', () => {
  const folders: ChatFolder[] = [{ id: ID, name: 'Trabajo', peers: [SARA, MARC] }, { id: 'zzzzzz000001', name: 'Familia', peers: [GROUP] }];
  it('the sheet: title, the folders with their count, Payments automatic, New folder and the note', () => {
    const html = renderToStaticMarkup(React.createElement(ChatFoldersSheet, {
      open: true, folders, countOf: (f: ChatFolder) => f.peers.length,
      onClose: noop, onOpenFolder: noop, onEditFolder: noop, onPayments: noop, onNewFolder: noop,
    }));
    expect(html).toContain('>Folders</h2>');
    expect(html).toContain('Sort your chats your way.');
    expect(html).toContain('Trabajo');
    expect(html).toContain('2 chats');
    expect(html).toContain('1 chat<');
    expect(html).toContain('Chats whose last message is a payment · automatic');
    expect(html).toContain('New folder');
    expect(html).toContain('reach your other devices end-to-end encrypted');
    expect(html).toContain('aria-label="Edit Trabajo"');
  });
  it('the editor: name, chats as checkboxes, Save and Delete folder', () => {
    const html = renderToStaticMarkup(React.createElement(ChatFolderEditor, {
      open: true, folder: folders[0], folders,
      chats: [{ peer: SARA, label: 'Sara' }, { peer: MARC, label: 'Marc' }, { peer: GROUP, label: 'Familia' }],
      onSave: noop, onDelete: noop, onClose: noop,
    }));
    expect(html).toContain('>Edit folder</h2>');
    expect(html).toContain('value="Trabajo"');
    expect(html).toContain('maxLength="40"');
    expect((html.match(/role="checkbox" aria-checked="true"/g) || []).length).toBe(2);
    expect((html.match(/role="checkbox" aria-checked="false"/g) || []).length).toBe(1);
    expect(html).toContain('Delete folder');
    const fresh = renderToStaticMarkup(React.createElement(ChatFolderEditor, { open: true, folder: null, folders, chats: [], onSave: noop, onClose: noop }));
    expect(fresh).toContain('>New folder</h2>');
    expect(fresh).toContain('Create folder');
    expect(fresh).not.toContain('Delete folder');
  });
  it('the filter row shows each folder and the Folders chip; an empty folder offers Add chats', () => {
    const row = renderToStaticMarkup(React.createElement(ChatListFilters, { value: folderFilter(ID), onChange: noop, folders, onFolders: noop }));
    expect(row).toContain(`data-chat-filter-folder="${ID}"`);
    expect(row).toMatch(/aria-pressed="true"[^>]*>Trabajo</);
    expect(row).toContain('data-chat-folders-open=""');
    const plain = renderToStaticMarkup(React.createElement(ChatListFilters, { value: 'all', onChange: noop }));
    expect(plain).not.toContain('data-chat-folders-open');
    const empty = renderToStaticMarkup(React.createElement(ChatListFilterEmpty, { filter: folderFilter(ID), onAddChats: noop }));
    expect(empty).toContain('No chats in this folder.');
    expect(empty).toContain('Add chats');
  });
});

describe('wired into the app (052)', () => {
  it('reads and writes through the device-sync store, not our server', () => {
    const hook = read('lib/chat/use-chat-folders.ts');
    expect(hook).toContain('setSynced(account, changes);');
    expect(hook).toContain('DEVICE_SYNC_EVENT');
    expect(hook).not.toMatch(/fetch\(|\/api\//);
    expect(read('lib/chat/chat-folders.ts')).not.toMatch(/fetch\(|\/api\//);
    expect(read('lib/sync/lww.ts')).toContain('{ re: /^folder:[a-z0-9]{6,24}$/');
  });
  it('the list filters by the folder; a folder deleted elsewhere sends the list back to All', () => {
    expect(v2).toContain(": chatFilter === 'payments' ? isPaymentChat(conv)\n                  : inFolder(activeFolder, conv.peerAddress))");
    expect(v2).toContain("useEffect(() => { if (folderIdOfFilter(chatFilter) && !activeFolder) setChatFilter('all'); }, [chatFilter, activeFolder]);");
    expect(v2).toContain('folders={chatFolders} onFolders={() => setFoldersOpen(true)}');
    expect(v2).toContain('onAddChats={activeFolder ? () => setFolderEdit(activeFolder.id) : undefined}');
  });
  it('Back closes the sheets; delete asks first with ConfirmDialog', () => {
    expect(v2).toContain('useBackLayer(foldersOpen, () => setFoldersOpen(false), compactLayout);');
    expect(v2).toContain('useBackLayer(!!folderEdit, () => setFolderEdit(null), compactLayout);');
    expect(ui).toContain('<ConfirmDialog');
    expect(ui).toContain('onConfirm={() => { setAskDelete(false); onDelete?.(); }}');
    expect(ui + v2).not.toMatch(/window\.confirm\(/);
  });
  it('follows the norm: ld pieces, no hover-only action, no motion, no legacy colours', () => {
    expect(ui).toContain('className="ld-icon-btn shrink-0 mr-2"');
    expect(ui).toContain('<LdSheet');
    expect(ui).not.toMatch(/hover:|group-hover|onMouseEnter|animate-|@keyframes/);
    expect(ui + chrome).not.toMatch(/#25D366|#2754D6|#d93036/i);
    expect(ui).not.toMatch(/eslint-disable|@ts-ignore|as any/);
  });
  it('has its texts in the four languages', () => {
    for (const key of ['Folders', 'Sort your chats your way.', 'Edit {name}', 'Chats whose last message is a payment · automatic',
      'You have no folders yet. Make one for work, family or anything else.', 'New folder',
      'You have {max} folders, the most there can be. Delete one to make another one.',
      'Folders are kept on this device and reach your other devices end-to-end encrypted. The people in your chats do not see your folders.',
      'Edit folder', 'For example, Work', 'Give the folder a name.', 'You already have a folder with that name.', 'You have no chats to add yet.',
      'Chats in this folder', 'Create folder', 'Delete folder', 'Delete the folder “{name}”?',
      'The chats stay in your list. Only the folder is removed, on all your devices.', 'No chats in this folder.', 'Add chats',
      'Folder created', 'Folder saved', 'Folder deleted', '1 chat', '{count} chats']) {
      for (const d of dicts) expect(d[key], key).toBeTruthy();
    }
    expect(dicts[0]['Folders']).toBe('Carpetas');
    expect(dicts[0]['New folder']).toBe('Nueva carpeta');
    for (const d of dicts) expect(d['Edit {name}']).toContain('{name}');
  });
  it('has harness states and shots', () => {
    expect(harness).toContain("const folderState = param('state') === 'folders' || param('state') === 'folder-edit';");
    expect(harness).toContain('<ChatFoldersSheet');
    expect(harness).toContain('<ChatFolderEditor');
    expect(shots).toContain("['harness-chatlist-folders', '/chat?e2e=chatlist&state=folders'],");
    expect(shots).toContain("['harness-chatlist-folder-edit', '/chat?e2e=chatlist&state=folder-edit'],");
  });
});
