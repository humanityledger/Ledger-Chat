/**
 * Wave 35 (15 Dec 2026): designs 039 (what comes to a new device), 044 (archived chats) and
 * 053 (muted chats) on the board structure, with every sentence backed by the code.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { mutedRows, muteUntilLabel } from '@/lib/chat/muted-list';
import { muteEnd } from '@/lib/chat/mute';
import { readDictionary } from '@/lib/i18n/fragments';
import { NEW_DEVICE_CARRY, NEW_DEVICE_CARRY_NOTE } from '@/lib/link/new-device-carry';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, readDictionary(l)]));
const keysIn = (src: string) => [...src.matchAll(/\b(?:t|tr)\(\s*(["'])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));

const carry = read('components/link/NewDeviceCarry.tsx');
const panel = read('components/link/LinkedDevicesPanel.tsx');
const archived = read('components/chat/list/ArchivedChats.tsx');
const swipe = read('components/chat/SwipeableConversationRow.tsx');
const muted = read('components/chat/settings/MutedChatsSheet.tsx');
const settings = read('components/chat/LedgerSettingsFull.tsx');
const v2 = read('components/terminal/LedgerChatV2.tsx');

describe('053 muted chats: which and until when', () => {
  const now = new Date(2026, 11, 15, 18, 0).getTime();
  it('lists the muted chats, "always" first, then the one that ends soonest; an ended mute is gone', () => {
    const ends: Record<string, unknown> = { '0xb': now + 3_600_000, '0xc': now - 1, '0xd': now + 60_000 };
    const rows = mutedRows(['0xB', '0xa', '0xb', '0xc', '0xd'], (p) => ends[p], now);
    expect(rows).toEqual([{ peer: '0xa', until: null }, { peer: '0xd', until: now + 60_000 }, { peer: '0xb', until: now + 3_600_000 }]);
  });
  it('anything that is not a finite number is a mute without end, as lib/chat/mute.ts reads it', () => {
    expect(mutedRows(['g1', 'g2'], (p) => (p === 'g1' ? 'x' : Number.NaN), now)).toEqual([{ peer: 'g1', until: null }, { peer: 'g2', until: null }]);
    expect(mutedRows([], () => undefined, now)).toEqual([]);
  });
  it('says "Always", the time today, "tomorrow" or the day', () => {
    expect(muteUntilLabel(null, now)).toEqual({ key: 'Always' });
    expect(muteUntilLabel(muteEnd('8h', now - 7 * 3_600_000), now).key).toBe('Until {time}');
    expect(muteUntilLabel(muteEnd('8h', now), now).key).toBe('Until tomorrow, {time}');
    expect(muteUntilLabel(muteEnd('1w', now), now).key).toBe('Until {date}');
  });
  it('Unmute is a visible button beside each chat and clears both keys, like the chat does', () => {
    expect(muted).toContain('data-testid="muted-list"');
    expect(muted).toContain("setSynced(account, { [`muted:${peer}`]: null, [`muteuntil:${peer}`]: null });");
    expect(v2).toContain("setSynced(address, { [`muted:${key}`]: on ? true : null, [`muteuntil:${key}`]: on && until ? until : null });");
    expect(muted).toContain('onClick={() => unmute(r.peer)}');
    expect(muted).toContain('minHeight: 44');
    expect(muted).not.toMatch(/group-hover|hover:opacity|animate-spin/);
  });
  it('the chat list follows the change through the device-sync event (local and remote)', () => {
    expect(v2).toContain("d.keys.some(k => k.startsWith('pinned:') || k.startsWith('muted:'))) refreshPinMute();");
  });
  it('opens from Settings › Notifications', () => {
    expect(settings).toContain("onTap={() => setModal('muted_list')}");
    expect(settings).toContain("{modal === 'muted_list' && <MutedChatsSheet account={myAddress} onClose={() => setModal(null)} />}");
  });
});

describe('044 archived chats', () => {
  it('the archived view has Back, a title and how many; the list has the entry', () => {
    expect(archived).toContain('<h2 className="ld-title">{tr("Archived chats")}</h2>');
    expect(archived).toContain('aria-label={tr("Back to chats")}');
    expect(v2).toContain('<ArchivedHeader count={archivedChatCount} onBack={() => setShowArchived(false)} />');
    expect(v2).toContain('<ArchivedEntry count={archivedChatCount} onOpen={() => setShowArchived(true)} />');
    expect(v2).toContain('{showArchived && conversations.length > 0 && <ArchivedNote />}');
  });
  it('no "Keep archived" switch: the code always keeps them, and the note says so', () => {
    expect(archived).not.toMatch(/role="switch"|tr\("Keep archived/);
    expect(archived).toContain('Archived chats stay here when a new message arrives.');
    // Only toggleArchive changes the archived set: nothing unarchives on an incoming message.
    expect((v2.match(/setArchivedPeers\(/g) || []).length).toBe(4);
    expect(v2).toContain('const toggleArchive = (peer: string) => {');
  });
  it('in the archived view the swipe action says Move to inbox, which is what it does', () => {
    expect(v2).toContain('isArchived={showArchived}');
    expect(swipe).toContain('label: isArchived ? "Move to inbox" : "Archive"');
  });
});

describe('039 what comes to a new device', () => {
  it('each row answers with an icon and a word, and the notes row matches the sync code', () => {
    expect(carry).toContain('<LdStatus kind={row.kind}>{t(row.status)}</LdStatus>');
    const notes = NEW_DEVICE_CARRY.find((r) => r.id === 'notes');
    expect(notes).toMatchObject({ kind: 'ok', status: 'Yes, encrypted' });
    expect(read('lib/sync/runtime.ts')).toContain('serializeNoteForSync');
    const earlier = NEW_DEVICE_CARRY.find((r) => r.id === 'earlier');
    expect(earlier?.kind).not.toBe('ok');
    expect(earlier?.status).toBe('If you allow it'); // never without a yes on the other device (lib/sync/history-relay-runtime.ts)
    expect(read('lib/sync/history-relay-runtime.ts')).toContain('if (!yes) return;');
  });
  it('sits in Linked devices; loading and unlinking are words, not spinning wheels', () => {
    expect(panel).toContain('<NewDeviceCarry />');
    expect(panel).not.toContain('animate-spin');
    expect(panel).toContain("t('Unlinking…')");
  });
  it('the board no longer says "Private notes: No"', () => {
    const gen = read('docs/design/canvas/gen/s1.py');
    expect(gen).toContain("RST('Notas privadas', 'ok', 'Sí, cifradas')");
    expect(gen).not.toContain("RST('Notas privadas', 'warn', 'No')");
  });
});

describe('texts of the wave', () => {
  it('every key is in the four dictionaries', () => {
    const keys = [
      ...NEW_DEVICE_CARRY.flatMap((r) => [r.title, r.status, ...(r.detail ? [r.detail] : [])]), NEW_DEVICE_CARRY_NOTE,
      '1 chat', '{count} chats', 'Always', 'Until {time}', 'Until tomorrow, {time}', 'Until {date}', 'Move to inbox',
      ...keysIn(carry), ...keysIn(archived), ...keysIn(muted), "Unlinking…", 'Muted chats', 'Which chats are muted and until when',
    ];
    for (const l of LOCALES) for (const k of keys) expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
  });
  it('the harness shows the archived view and the muted sheet, and CI shoots them', () => {
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toContain("'/chat?e2e=chatlist&state=archived'");
    // In the list of sheets CI shoots, wherever later waves append theirs.
    expect(shots.match(/const HARNESS_SHEETS = \[([^\]]+)\]/)?.[1]).toContain("'muted'");
    expect(read('components/chat/e2e/ChatListHarness.tsx')).toContain("param('state') === 'archived'");
  });
});
