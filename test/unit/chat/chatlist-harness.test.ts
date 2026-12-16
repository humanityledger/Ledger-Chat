/**
 * The chat list and conversation harness (14 Dec 2026): test builds only, the same pure pieces that
 * LedgerChatV2 draws, fixtures that cover every row and message kind, and screenshots in CI.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatListRow, formatRowTime, type ChatListRowProps } from '@/components/chat/list/ChatListRow';
import { ChatListFilterEmpty, ChatListFilters, ChatListInboxEmpty } from '@/components/chat/list/ChatListChrome';
import { ConversationHeader } from '@/components/chat/conversation/ConversationHeader';
import { FIXTURE_CHATS, FIXTURE_MESSAGES } from '@/components/chat/e2e/chatFixtures';

const read = (p: string) => fs.readFileSync(p, 'utf8');
/** The code without its comments (a comment may name what the code avoids). */
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const row = (over: Partial<ChatListRowProps> = {}) => renderToStaticMarkup(React.createElement(ChatListRow, {
  peerAddress: '0x1111111111111111111111111111111111111111', displayLabel: 'Ana G.', verified: false, isMuted: false,
  isPinned: false, isActive: false, online: false, timeLabel: '09:41', preview: 'Hola', isDm: true, lastMine: null,
  readReceipts: true, unreadCount: 0, avatar: null, onClick: () => undefined, onContextMenu: () => undefined, ...over,
}));

describe('chat list harness: test builds only', () => {
  const surface = read('components/chat/surface/ChatSurface.tsx');
  it('is mounted only when NEXT_PUBLIC_E2E_HARNESS is 1, at /chat?e2e=chatlist and ?e2e=conversation', () => {
    expect(surface).toMatch(/const ChatListHarness = E2E \? dynamic\(\(\) => import\('@\/components\/chat\/e2e\/ChatListHarness'\)/);
    expect(surface).toMatch(/harnessName\(\) === 'chatlist' \|\| harnessName\(\) === 'conversation'/);
    expect(read('Dockerfile')).not.toMatch(/ARG NEXT_PUBLIC_E2E_HARNESS/);
  });
  it('the screenshots cover the three routes at 390×844, 412×915 and 1440×900, light and dark', () => {
    const shots = read('scripts/ui/screenshots.mjs');
    for (const s of ["'/chat?e2e=chatlist'", "'/chat?e2e=chatlist&state=empty'", "'/chat?e2e=conversation'", 'width: 390, height: 844', 'width: 412, height: 915', 'width: 1440, height: 900', "['light', 'dark']", 'colorScheme: scheme']) {
      expect(shots).toContain(s);
    }
    expect(read('.github/workflows/ui-shots.yml')).toMatch(/NEXT_PUBLIC_E2E_HARNESS: '1'/);
  });
  it('the harness uses no network client', () => {
    const h = read('components/chat/e2e/ChatListHarness.tsx') + read('components/chat/e2e/chatFixtures.ts');
    expect(h).not.toMatch(/@xmtp|fetch\(|wagmi|lib\/aztec/);
  });
});

describe('LedgerChatV2 draws the same pieces as the harness', () => {
  const v2 = read('components/terminal/LedgerChatV2.tsx');
  const harness = read('components/chat/e2e/ChatListHarness.tsx');
  it.each(['ChatListRow', 'ChatListSection', 'ChatListLoading', 'ChatListFilters', 'ChatListInboxEmpty', 'ChatListFilterEmpty', 'ChatListDesktopTitle', 'ChatListMobileBar', 'ChatListSearch', 'ConversationHeader'])('%s', (name) => {
    expect(v2).toContain(`<${name}`);
    expect(harness).toContain(`<${name}`);
  });
  it('no inline copy of the moved markup is left in LedgerChatV2', () => {
    expect(v2).not.toContain('placeholder={tr("Search or start a new chat")}');
    expect(v2).not.toContain('data-testid="verify-button"');
    expect(v2).not.toContain('{tr("Your inbox is empty")}');
    expect(v2).toMatch(/conversations\.length === 0 && isInitializing \? \(/);
    expect(v2).not.toMatch(/\['payments', 'Payments'\]\] as const\)\.map/);
  });
});

describe('fixtures cover every state the design pass compares', () => {
  it('rows: verified and not, pinned, muted, unread, groups, a community, no message yet, a long name', () => {
    expect(FIXTURE_CHATS.some(c => c.verified)).toBe(true);
    expect(FIXTURE_CHATS.some(c => !c.verified && c.kind === 'dm')).toBe(true);
    expect(FIXTURE_CHATS.some(c => c.pinned)).toBe(true);
    expect(FIXTURE_CHATS.some(c => c.muted && c.unread > 0)).toBe(true);
    expect(FIXTURE_CHATS.some(c => c.unread > 99)).toBe(true);
    expect(FIXTURE_CHATS.some(c => c.kind === 'group')).toBe(true);
    expect(FIXTURE_CHATS.some(c => c.kind === 'community')).toBe(true);
    expect(FIXTURE_CHATS.some(c => c.minutesAgo === null && c.preview === null)).toBe(true);
    expect(FIXTURE_CHATS.some(c => c.displayLabel.length > 40)).toBe(true);
  });
  it('messages: text, quoted reply, edited, attachment, voice note, payment and a reaction', () => {
    const c = FIXTURE_MESSAGES.map(m => m.content);
    expect(c.some(s => s.startsWith('__REPLY__') && s.includes('__SNIPPET__'))).toBe(true);
    expect(FIXTURE_MESSAGES.some(m => m.edited)).toBe(true);
    expect(c.some(s => s.startsWith('[ATTACHMENT:'))).toBe(true);
    expect(c.some(s => s.startsWith('__AUDIO__'))).toBe(true);
    expect(c.some(s => s.startsWith('__PAYMENT__'))).toBe(true);
    expect(FIXTURE_MESSAGES.some(m => m.reactions && Object.keys(m.reactions).length > 0)).toBe(true);
  });
});

describe('the pure pieces', () => {
  it('a row: gold tick only when verified, unread capped at 99+, no count when muted', () => {
    expect(row()).not.toContain('99+');
    expect(row({ unreadCount: 120 })).toContain('99+');
    expect(row({ unreadCount: 120, isMuted: true })).not.toContain('99+');
    expect(row({ unreadCount: 3 })).toContain('3 unread');
    expect(row({ verified: true })).not.toBe(row());
    expect(row({ timeLabel: null })).not.toContain('09:41');
    expect(row({ preview: null })).not.toContain('Hola');
  });
  it('a row keeps the virtual list cheap: no backdrop-filter, no heavy shadow; the card is static glass', () => {
    const src = code('components/chat/list/ChatListRow.tsx');
    expect(src).not.toMatch(/backdrop-blur|backdrop-filter|shadow-\[/);
    expect(code('components/chat/list/ChatListChrome.tsx')).not.toMatch(/backdrop-blur|backdrop-filter/);
    expect(read('app/glassmorphism.css')).toMatch(/\/\* Static glass: cards and the rows inside them \(no backdrop-filter, any count\)\. \*\/\n\.ld-card \{/);
  });
  it('the loading rows do not shimmer (NORMA §5)', () => {
    expect(code('components/chat/list/ChatListChrome.tsx')).not.toMatch(/animate-pulse|shimmer|animate-\[/);
  });
  it('the time: hours today, day and month before', () => {
    const now = new Date(2026, 11, 14, 12, 0);
    expect(formatRowTime(new Date(2026, 11, 14, 9, 41), now)).toMatch(/09.41|9.41/);
    expect(formatRowTime(new Date(2026, 11, 10, 9, 41), now)).toMatch(/10/);
    expect(formatRowTime(undefined, now)).toBe('');
  });
  it('filters and empty states', () => {
    const f = renderToStaticMarkup(React.createElement(ChatListFilters, { value: 'unread', onChange: () => undefined }));
    expect(f).toContain('aria-pressed="true"');
    expect((f.match(/<button/g) || []).length).toBe(4);
    const empty = renderToStaticMarkup(React.createElement(ChatListInboxEmpty, { onSearch: () => undefined, onShowCode: () => undefined }));
    expect(empty).toContain('You have no chats yet');
    expect(empty).toContain('Search for someone');
    expect(empty).toContain('Show my code');
    expect(renderToStaticMarkup(React.createElement(ChatListFilters, { value: 'all', onChange: () => undefined, unreadChats: 3 }))).toMatch(/Unread<span[^>]*> · (<!-- -->)?3<\/span>/);
    expect(renderToStaticMarkup(React.createElement(ChatListFilterEmpty, { filter: 'unread' }))).toContain('You are all caught up.');
  });
  it('the conversation header: Verify keeps its test id, Pay hides when payments are off', () => {
    const base = {
      displayName: 'Ana G.', avatar: null, verified: true, online: true, typing: false, idle: '', disappearing: false, secret: false,
      verifiedE2E: false, menuOpen: false, menu: null, onBack: () => undefined, onOpenContactInfo: () => undefined,
      onVerify: () => undefined, onVoiceCall: () => undefined, onVideoCall: () => undefined, onToggleMenu: () => undefined,
    };
    const withPay = renderToStaticMarkup(React.createElement(ConversationHeader, { ...base, pay: { title: 'Pay', onPay: () => undefined } }));
    const noPay = renderToStaticMarkup(React.createElement(ConversationHeader, { ...base, pay: null }));
    expect(withPay).toContain('data-testid="verify-button"');
    expect(withPay).toContain('Send a private payment');
    expect(noPay).not.toContain('Send a private payment');
    expect(withPay).toContain('aria-label="Back to chats"');
  });
});

describe('sheets over the conversation (069–075)', () => {
  it('every sheet the harness can open is shot by CI', () => {
    const h = read('components/chat/e2e/ChatSheetsHarness.tsx');
    const shots = read('scripts/ui/screenshots.mjs');
    const names = (h.match(/HARNESS_SHEETS = \[([^\]]+)\]/)?.[1] || '').match(/'[a-z-]+'/g) || [];
    expect(names.length).toBeGreaterThanOrEqual(24);
    for (const n of names) expect(shots).toContain(n);
    expect(h).not.toMatch(/@xmtp|fetch\(/);
  });
});

