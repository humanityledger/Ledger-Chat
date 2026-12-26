/**
 * Design 216 (23 Dec 2026): export one chat, from the chat's info › Export chat
 * (ficha docs/plan/fichas/216-exportar-un-chat.md). Every message of that chat this device keeps,
 * sealed with a passphrase in the same shape as the full history backup, so Restore a backup
 * opens it. The plain-text export stays as a second, labelled choice.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { chatConversationId, chatExportFileName, chatExportSnapshot, countVisibleMessages } from '@/lib/backup/chat-export';
import { openArchive, sealArchive } from '@/lib/backup/encrypted-archive';
import { restoreChatHistory, type ChatDatabase, type ChatHistorySnapshot } from '@/lib/chat/indexeddb';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const sheet = read('components/chat/settings/ChatExportSheet.tsx');
const info = read('components/chat/ContactInfoPanel.tsx');
const harness = read('components/chat/e2e/ChatSheetsHarness.tsx');
const shots = read('scripts/ui/screenshots.mjs');

const ME = '0xabcdef0000000000000000000000000000000001';
const SARA = '0x5a5a000000000000000000000000000000000005';
const JONAS = '0x2222222222222222222222222222222222222222';
const GROUP = 'b'.repeat(32);

const full: ChatHistorySnapshot = {
  kind: 'chat-history',
  exportedAt: '2026-12-01T00:00:00.000Z',
  account: ME,
  conversations: [
    { peerAddress: SARA, lastAt: 3 },
    { peerAddress: JONAS, lastAt: 2 },
    { peerAddress: GROUP, lastAt: 1 },
    { nope: true },
  ],
  messages: [
    { id: 'm1', conversationId: `dm-${SARA}`, content: 'Hola', sentAtNs: 1 },
    { id: 'm2', conversationId: `dm-${SARA.toUpperCase().replace('0X', '0x')}`, content: '__READ__m1', sentAtNs: 2 },
    { id: 'm3', conversationId: `dm-${JONAS}`, content: 'Not hers', sentAtNs: 3 },
    { id: 'm4', conversationId: `dm-${GROUP}`, content: 'Group', sentAtNs: 4 },
    { conversationId: `dm-${SARA}`, content: 'no id' },
    { id: 'm5', conversationId: `dm-${SARA}`, content: '__BURN_10__::se borra', sentAtNs: 5 },
  ],
};

describe('one chat out of the full history (216)', () => {
  it('keeps only that chat\'s messages and its row, whatever the case', () => {
    const snap = chatExportSnapshot(full, SARA.toUpperCase().replace('0X', '0x'), new Date('2026-12-23T09:00:00Z'));
    expect(snap.messages.map((m) => m.id)).toEqual(['m1', 'm2', 'm5']);
    expect(snap.conversations).toEqual([{ peerAddress: SARA, lastAt: 3 }]);
    expect(snap.kind).toBe('chat-history');
    expect(snap.account).toBe(ME);
    expect(snap.exportedAt).toBe('2026-12-23T09:00:00.000Z');
  });
  it('a group is found by its id, and an unknown chat gives an empty file', () => {
    expect(chatExportSnapshot(full, GROUP).messages.map((m) => m.id)).toEqual(['m4']);
    const none = chatExportSnapshot(full, '0x9999999999999999999999999999999999999999');
    expect(none.messages).toEqual([]);
    expect(none.conversations).toEqual([]);
    expect(chatConversationId(` ${SARA.toUpperCase().replace('0X', '0x')} `)).toBe(`dm-${SARA}`);
  });
  it('without an account in the snapshot, none is written', () => {
    const { account: _a, ...rest } = full;
    expect('account' in chatExportSnapshot(rest as ChatHistorySnapshot, SARA)).toBe(false);
  });
  it('counts what a person would call messages: not receipts or control lines', () => {
    expect(countVisibleMessages(chatExportSnapshot(full, SARA).messages)).toBe(2);
    expect(countVisibleMessages([{ content: '' }, { content: 5 }, {}, { content: '__TYPING__' }])).toBe(0);
  });
});

describe('the file (216)', () => {
  it('seals and opens with the same passphrase, and not with another', async () => {
    const snap = chatExportSnapshot(full, SARA);
    const sealed = await sealArchive(snap, 'una frase bastante larga', { m: 19_456, t: 1, p: 1 });
    expect(JSON.stringify(sealed)).not.toContain('Hola');
    expect(await openArchive<ChatHistorySnapshot>(sealed, 'una frase bastante larga')).toEqual(snap);
    await expect(openArchive(sealed, 'otra frase bastante larga')).rejects.toThrow('Wrong passphrase or damaged file.');
  }, 20_000);
  it('Restore a backup takes it like any backup, and refuses another account', async () => {
    const saved: any[] = [];
    const convs: any[] = [];
    const db = { saveMessages: async (m: any[]) => { saved.push(...m); }, saveConversation: async (c: any) => { convs.push(c); } } as unknown as ChatDatabase;
    const snap = chatExportSnapshot(full, SARA);
    expect(await restoreChatHistory(snap, db, ME)).toEqual({ conversations: 1, messages: 3 });
    expect(saved.map((m) => m.id)).toEqual(['m1', 'm2', 'm5']);
    await expect(restoreChatHistory(snap, db, JONAS)).rejects.toThrow('This archive belongs to another wallet.');
  });
  it('names the file after the chat, cleaned, with the date', () => {
    const d = new Date('2026-12-23T09:00:00Z');
    expect(chatExportFileName('Sara Ruiz', d)).toBe('ledger-chat-sara-ruiz-2026-12-23.lcarchive');
    expect(chatExportFileName('../etc/passwd 🙂\nx', d)).toBe('ledger-chat-etc-passwd-x-2026-12-23.lcarchive');
    expect(chatExportFileName('Сара 李', d)).toBe('ledger-chat-сара-李-2026-12-23.lcarchive');
    expect(chatExportFileName('', d)).toBe('ledger-chat-chat-2026-12-23.lcarchive');
    expect(chatExportFileName('🙂🙂', d)).toBe('ledger-chat-chat-2026-12-23.lcarchive');
    const long = chatExportFileName('a'.repeat(39) + ' bbbb', d);
    expect(long).toBe(`ledger-chat-${'a'.repeat(39)}-2026-12-23.lcarchive`);
  });
});

describe('the sheet is the board (216)', () => {
  it('the chat, the passphrase twice, two notes and Export', () => {
    expect(sheet).toContain('<UserAvatar address={peer} size={40} />');
    expect(sheet).toContain('{t("Passphrase to encrypt the file")}');
    expect(sheet).toContain('{t("Repeat it")}');
    expect(sheet).toContain('t("The file is encrypted with your passphrase and saved where your browser keeps downloads. Without it nobody can open the file, not even us.")');
    expect(sheet).toContain('t("Photos and files are not copied into it. Restore a backup opens it on a device signed in to this account.")');
    expect(sheet).toContain('{t("Export")}');
    expect(sheet).toContain('disabled={busy || !!weak || !pass || confirm !== pass}');
  });
  it('uses the archive of the full backup and reads only this chat; nothing is uploaded', () => {
    expect(sheet).toContain("import { passphraseProblem, sealArchive } from '@/lib/backup/encrypted-archive';");
    expect(sheet).toContain('chatExportSnapshot(await snapshotChatHistory(undefined, account), peer)');
    expect(sheet).toContain('a.download = chatExportFileName(name);');
    expect(sheet).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon/);
  });
  it('an empty chat says so and downloads nothing', () => {
    expect(sheet).toMatch(/if \(countVisibleMessages\(snap\.messages\) === 0\) \{ setError\(\{ key: "Nothing to export yet" \}\); return; \}/);
  });
  it('keeps plain text as a second choice that says it is not encrypted', () => {
    expect(sheet).toContain('t("Save as plain text instead")');
    expect(sheet).toContain('t("Not encrypted: anyone with the file can read it. Only the messages already loaded in the chat.")');
  });
  it('no hover-only actions, no pulsing, no raw strings', () => {
    expect(sheet).not.toMatch(/hover:|animate-pulse|animate-ping|window\.confirm/);
    expect(sheet).not.toMatch(/>\s*[A-Z][a-z]+[^<{]*</);
  });
  it('the chat\'s info opens it from Export chat, with plain text behind it', () => {
    expect(info).toContain("label={tr(\"Export chat\")} sublabel={tr(\"A file encrypted with a passphrase you choose\")} onTap={() => setModal('export')}");
    expect(info).toContain('<Modal title={tr("Export a chat")} onClose={() => setModal(null)}>');
    expect(info).toContain('onPlainText={() => { setModal(null); exportChat(); }}');
  });
  it('the harness and the screenshots know the sheet', () => {
    expect(harness).toContain("'export-chat'");
    expect(harness).toContain('<ChatExportSheet peer={FIXTURE_PEER.peerAddress}');
    expect(shots).toContain("'export-chat'");
  });
});
