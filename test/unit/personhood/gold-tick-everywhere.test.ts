/**
 * 29 Nov 2026: the gold tick (identity verified with ZKPassport) is shown wherever Ledger Chat names a
 * person, and the green millisecond reading is gone. These checks keep both from slipping back.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');
const code = (p: string) => readFileSync(path.join(root, p), 'utf8');

describe('gold tick everywhere', () => {
  it('every screen that names a person shows the tick', () => {
    const withTick: Record<string, RegExp> = {
      'components/chat/ContactInfoPanel.tsx': /verifiedPerson\.verified \? <GoldTick size=\{22\} \/>/,
      'components/chat/ChatDetailsPanel.tsx': /<GoldTickFor address=\{peerAddress\}/,
      'components/chat/LedgerCallsTab.tsx': /<GoldTickFor address=\{call\.peerAddress\}/,
      'components/chat/LedgerUpdatesTab.tsx': /\{t\("My status"\)\}<GoldTickFor address=\{myAddress\}/,
      'components/chat/call/CallScreens.tsx': /<GoldTickFor address=\{peerAddress\} size=\{22\} \/>/,
      'components/chat/MessageBubble.tsx': /<GoldTickFor address=\{senderAddress\}/,
      'components/chat/LedgerChatUserSearch.tsx': /<GoldTickFor address=\{user\.address\}/,
      'components/chat/ContactRequestsPanel.tsx': /<GoldTickFor address=\{req\.user\.address\}/,
      'components/chat/CreateGroupModal.tsx': /<GoldTickFor address=\{addr\}/,
      'components/communities/CommunityReader.tsx': /<GoldTickFor address=\{p\.authorAddress\}/,
      'components/communities/MemberSheet.tsx': /<GoldTickFor address=\{m\.a\}/,
      'components/communities/CommunityManage.tsx': /<GoldTickFor address=\{a\} size=\{17\} \/>/,
    };
    for (const [file, re] of Object.entries(withTick)) expect(code(file), file).toMatch(re);
    const chat = code('components/terminal/LedgerChatV2.tsx');
    expect(chat).toContain("nameFor={(addr) => verifiedNameOf(addr) || resolveContactName(address || '', addr) || undefined}");
    // Your own name on phones: ChatListMobileBar draws the tick from the value LedgerChatV2 passes.
    expect(chat).toContain("verified={typeof verifiedNameOf(effectiveAddress) === 'string'}");
    expect(code('components/chat/list/ChatListHeader.tsx')).toContain('{p.verified ? <GoldTick size={15} /> : null}');
    // The Contacts tab is components/chat/list/ContactsList since design 188 (16 Dec 2026): the verified
    // part is the people verifiedNameOf names, each with the tick.
    expect(chat).toMatch(/<ContactsList\s+contacts=\{localContacts\}/);
    expect(code('components/chat/list/ContactsList.tsx')).toContain('{c.verified ? <GoldTick size={15} /> : null}');
    expect(code('lib/chat/contacts-list.ts')).toContain("if (typeof v === 'string' && v.trim()) verified.push(");
  });

  it('the older green "ZK verified" badges are gone from the people lists', () => {
    for (const f of ['components/communities/MemberSheet.tsx', 'components/communities/CommunityManage.tsx', 'components/chat/LedgerChatUserSearch.tsx', 'components/chat/ContactRequestsPanel.tsx']) {
      expect(code(f), f).not.toMatch(/t\('ZK verified'\)|t\("ZK Verified"\)|text-\[#30d158\]/);
    }
  });

  it('a list longer than 200 addresses is asked for in several requests, none dropped', () => {
    expect(code('lib/personhood/verified-names.ts')).toContain('for (const a of waiting.slice(200)) queue.add(a);');
  });

  it('shows no live millisecond reading', () => {
    expect(code('components/terminal/LedgerChatV2.tsx')).not.toContain('LiveLatency');
  });
});
