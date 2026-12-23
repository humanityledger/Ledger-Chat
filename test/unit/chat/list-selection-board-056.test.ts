/**
 * Design 056 (22 Dec 2026): several chats selected in the list. The same actions as one chat
 * (archive, mute, mark as read, delete), applied to each; delete asks first. Ficha:
 * docs/plan/fichas/056-seleccion-multiple.md. Nothing new is stored or sent.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  bulkNotice, deleteQuestion, liveSelection, planSelection, selectedTitle, startChatSelection, toggleChatSelection,
} from '@/lib/chat/list-selection';
import { ChatSelectionActions, ChatSelectionHeader } from '@/components/chat/list/ChatSelection';
import { ChatListRow } from '@/components/chat/list/ChatListRow';

const SARA = '0x1111111111111111111111111111111111111111';
const MARC = '0x2222222222222222222222222222222222222222';
const GROUP = 'group-abc';

describe('who is selected (056)', () => {
  it('starts empty, or with the chat the menu was opened on, in lower case', () => {
    expect([...startChatSelection()]).toEqual([]);
    expect([...startChatSelection(null)]).toEqual([]);
    expect([...startChatSelection(SARA.toUpperCase().replace('0X', '0x'))]).toEqual([SARA]);
  });
  it('a tap marks a chat and a second tap unmarks it, whatever the case', () => {
    const a = toggleChatSelection(null, SARA);
    expect([...a]).toEqual([SARA]);
    const b = toggleChatSelection(a, SARA.toUpperCase().replace('0X', '0x'));
    expect(b.size).toBe(0);
    expect(b).not.toBe(a);
    expect([...toggleChatSelection(a, '')]).toEqual([SARA]);
  });
  it('only chats still in the list count, in the order they were marked, once each', () => {
    const sel = new Set([MARC, 'gone', SARA, MARC.toUpperCase()]);
    expect(liveSelection(sel, (k) => k !== 'gone')).toEqual([MARC, SARA]);
    expect(liveSelection(null, () => true)).toEqual([]);
    expect(liveSelection(new Set(['', '  ']), () => true)).toEqual([]);
  });
});

describe('what the buttons do (056)', () => {
  const unread: Record<string, number> = { [SARA]: 3, [MARC]: 0, [GROUP]: 1 };
  const ctx = (muted: string[], archivedView = false) => ({ muted: new Set(muted), unreadOf: (k: string) => unread[k] ?? 0, archivedView });
  it('archive in the inbox, Move to inbox in Archived', () => {
    expect(planSelection([SARA], ctx([])).archive).toBe('archive');
    expect(planSelection([SARA], ctx([], true)).archive).toBe('unarchive');
  });
  it('mutes those not muted yet; when all are muted, turns their sound back on', () => {
    const some = planSelection([SARA, MARC], ctx([SARA]));
    expect(some.mute).toBe('mute');
    expect(some.toMute).toEqual([MARC]);
    const all = planSelection([SARA, MARC], ctx([SARA, MARC]));
    expect(all.mute).toBe('unmute');
    expect(all.toMute).toEqual([]);
  });
  it('Read applies only to chats with unread messages, and is off when there are none', () => {
    expect(planSelection([SARA, MARC, GROUP], ctx([])).unread).toEqual([SARA, GROUP]);
    expect(planSelection([MARC], ctx([])).unread).toEqual([]);
  });
  it('nothing selected: nothing to do, and an empty selection is never "all muted"', () => {
    const p = planSelection([], ctx([]));
    expect(p.count).toBe(0);
    expect(p.mute).toBe('mute');
    expect(p.unread).toEqual([]);
  });
  it('says 1 or N, and for one chat the same words as acting on that chat alone', () => {
    expect(selectedTitle(1)).toEqual(['1 chat selected']);
    expect(selectedTitle(2)).toEqual(['{count} chats selected', { count: 2 }]);
    expect(selectedTitle(-3)).toEqual(['{count} chats selected', { count: 0 }]);
    expect(bulkNotice('archive', 1)).toEqual(['Archived']);
    expect(bulkNotice('unarchive', 1)).toEqual(['Moved to your inbox']);
    expect(bulkNotice('delete', 1)).toEqual(['Chat deleted']);
    expect(bulkNotice('mute', 4)).toEqual(['{count} chats muted', { count: 4 }]);
    expect(deleteQuestion(1).title).toEqual(['Delete this chat?']);
    expect(deleteQuestion(3).title).toEqual(['Delete {count} chats?', { count: 3 }]);
    expect(deleteQuestion(3).confirm).toEqual(['Delete chats']);
  });
});

describe('the selection header, bar and rows (056)', () => {
  const plan = planSelection([SARA, MARC], { muted: new Set(), unreadOf: (k) => (k === SARA ? 2 : 0), archivedView: false });
  const noop = () => undefined;
  it('header: Stop selecting (44 px) and one h1 with how many', () => {
    const html = renderToStaticMarkup(React.createElement(ChatSelectionHeader, { count: 2, onClose: noop }));
    expect(html).toContain('aria-label="Stop selecting"');
    expect(html).toContain('class="ld-icon-btn"');
    expect(html).toMatch(/<h1 class="ld-title"[^>]*>2 chats selected<\/h1>/);
    expect(renderToStaticMarkup(React.createElement(ChatSelectionHeader, { count: 1, onClose: noop }))).toContain('>1 chat selected<');
  });
  it('bar: Archive, Mute, Read and Delete, each an icon and a word; Read off with nothing unread', () => {
    const html = renderToStaticMarkup(React.createElement(ChatSelectionActions, { plan, onArchive: noop, onMute: noop, onRead: noop, onDelete: noop }));
    for (const w of ['Archive', 'Mute', 'Mark read', 'Delete']) expect(html).toContain(`</svg>${w}</button>`);
    expect(html).not.toContain('disabled=""');
    const none = planSelection([MARC], { muted: new Set([MARC]), unreadOf: () => 0, archivedView: true });
    const off = renderToStaticMarkup(React.createElement(ChatSelectionActions, { plan: none, onArchive: noop, onMute: noop, onRead: noop, onDelete: noop }));
    expect(off).toContain('</svg>Move to inbox</button>');
    expect(off).toContain('</svg>Unmute</button>');
    expect((off.match(/disabled=""/g) || []).length).toBe(1);
    const empty = renderToStaticMarkup(React.createElement(ChatSelectionActions, { plan: planSelection([], { muted: new Set(), unreadOf: () => 0, archivedView: false }), onArchive: noop, onMute: noop, onRead: noop, onDelete: noop }));
    expect((empty.match(/disabled=""/g) || []).length).toBe(4);
  });
  it('a row becomes a checkbox while selecting, and stays a plain button otherwise', () => {
    const props = {
      peerAddress: SARA, displayLabel: 'Sara Ruiz', verified: false, isMuted: false, isPinned: false, isActive: false, online: false,
      timeLabel: '09:41', preview: 'Perfecto, gracias.', isDm: true, lastMine: null, readReceipts: true, unreadCount: 0,
      avatar: null, onClick: noop, onContextMenu: noop,
    };
    const on = renderToStaticMarkup(React.createElement(ChatListRow, { ...props, selected: true }));
    expect(on).toContain('role="checkbox"');
    expect(on).toContain('aria-checked="true"');
    const off = renderToStaticMarkup(React.createElement(ChatListRow, { ...props, selected: false }));
    expect(off).toContain('aria-checked="false"');
    const plain = renderToStaticMarkup(React.createElement(ChatListRow, props));
    expect(plain).not.toContain('role="checkbox"');
    expect(plain).not.toContain('aria-checked');
  });
});

const read = (p: string) => fs.readFileSync(p, 'utf8');
const v2 = read('components/terminal/LedgerChatV2.tsx');
const bars = read('components/chat/list/ChatSelection.tsx');
const swipe = read('components/chat/SwipeableConversationRow.tsx');
const harness = read('components/chat/e2e/ChatListHarness.tsx');
const shots = read('scripts/ui/screenshots.mjs');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>);

describe('wired into the app (056)', () => {
  it('runs the same per-chat actions as the swipe and the menu', () => {
    const bulk = v2.slice(v2.indexOf('// ── Design 056: several chats at once.'), v2.indexOf('const markConversationAsRead = useCallback'));
    expect(bulk).toContain('for (const k of keys) applyArchive(k, on);');
    expect(bulk).toContain('for (const k of keys) applyMute(k, true, until);');
    expect(bulk).toContain('for (const k of unread) markConversationAsRead(k, true);');
    expect(bulk).toContain('if (deleteConversation(k, true)) done++;');
    // Undo for archive and mute, like one chat (043); delete has none, like one chat.
    expect((bulk.match(/undoToastOptions\(tr\("Undo"\)/g) || []).length).toBe(3);
  });
  it('asks before deleting, with ConfirmDialog, never window.confirm', () => {
    expect(v2).toContain('open={!!confirmBulkDelete && confirmBulkDelete.length > 0}');
    expect(v2).toContain('onConfirm={bulkDelete}');
    expect(v2).toContain('if (keys.length) setConfirmBulkDelete(keys);');
    expect(v2).not.toMatch(/window\.confirm\(/);
  });
  it('enters from More and from the chat menu; ends with Back, Escape or a change of list', () => {
    expect(v2).toContain('label: tr("Select chats")');
    expect(v2).toContain('setChatSelection(startChatSelection(p));');
    expect(v2).toContain('useBackLayer(!!chatSelection, () => setChatSelection(null), compactLayout);');
    expect(v2).toContain('useEffect(() => { setChatSelection(null); }, [sidebarTab, showArchived, chatFilter]);');
    expect(v2).toContain("if (e.key === 'Escape') setChatSelection(null);");
  });
  it('a tap marks instead of opening; rows do not slide; the bar replaces the dock', () => {
    expect(v2).toContain('if (chatSelection) { setChatSelection(prev => toggleChatSelection(prev, conv.peerAddress)); return; }');
    expect(v2).toContain('disabled={!!chatSelection}');
    expect(swipe).toContain('dragListener={!disabled}');
    expect(swipe).toContain('const slides = touch && !disabled;');
    expect(v2).toContain("<div className={chatSelection && sidebarTab === 'chats' ? 'hidden' : 'md:hidden'}>");
  });
  it('mutes several with the same sheet and its choices', () => {
    expect(v2).toContain('open={!!muteSheetPeer || !!muteManyPeers}');
    expect(v2).toContain('onMute={muteManyPeers ? muteManyFor : muteFor}');
  });
  it('follows the norm: ld pieces, no hover-only action, no motion, no legacy colours', () => {
    expect(bars).toContain('className="ld-icon-btn"');
    expect(bars).toContain('className="ld-bar flex gap-1"');
    expect(bars).toMatch(/min-h-\[52px\] min-w-\[64px\]/);
    expect(bars).not.toMatch(/hover:|group-hover|onMouseEnter|animate-|@keyframes/);
    expect(bars).not.toMatch(/#25D366|#2754D6|#d93036/i);
    expect(bars).toContain("color: 'var(--ld-danger)'");
  });
  it('has its texts in the four languages', () => {
    for (const key of ['Select chats', 'Select', '1 chat selected', '{count} chats selected', 'Selected chats', 'Stop selecting',
      'Actions for the selected chats', 'Mark read', '{count} chats archived', '{count} chats moved to your inbox', '{count} chats muted',
      '{count} chats unmuted', '{count} chats marked as read', '{count} chats deleted', 'Delete {count} chats?', 'Delete chats',
      'The chats and their messages are removed from your devices. The other people keep their copy. If someone writes again, their chat comes back.',
      'Some chats could not be deleted on this device. They are still in your list.']) {
      for (const d of dicts) expect(d[key], key).toBeTruthy();
    }
    expect(dicts[0]['{count} chats selected']).toBe('{count} seleccionados');
    for (const d of dicts) expect(d['{count} chats selected']).toContain('{count}');
  });
  it('has a harness state and a shot', () => {
    expect(harness).toContain("const select = param('state') === 'select';");
    expect(harness).toContain('<ChatSelectionActions');
    expect(shots).toContain("['harness-chatlist-select', '/chat?e2e=chatlist&state=select'],");
  });
});
