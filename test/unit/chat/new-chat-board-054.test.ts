/**
 * Design 054 (26 Dec 2026, wave 94): «New chat» opens a sheet of its own. The operator chose form B of
 * docs/plan/fichas/054-nuevo-chat.md in the chat on 26-12-2026 (docs/plan/DECISIONES_2026-12-26.md).
 * The filter runs on this device; the three rules that open a chat directly are the ones the list
 * search had; «New group» is not offered, because no screen creates a chat group.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { filterNewChatContacts, foldForMatch, startTarget } from '@/lib/chat/new-chat';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const A = '0x' + 'a'.repeat(40);
const B = '0x' + 'b'.repeat(40);
const C = '0x' + 'c'.repeat(40);
const D = '0x' + 'd'.repeat(40);
const contacts = [
  { peerAddress: B, name: 'Marc Vidal' },
  { peerAddress: A, name: 'irene alonso' },
  { peerAddress: C, name: 'José Pérez' },
  { peerAddress: D, name: '' },
  // The same person twice (different case) counts once.
  { peerAddress: A.toUpperCase().replace('0X', '0x'), name: 'Irene again' },
];
const verified = (addr: string) => (addr === B ? 'Marc Vidal Soler' : undefined);

describe('filterNewChatContacts (054)', () => {
  it('without text: every contact once, A to Z, nameless ones last; the verified name wins', () => {
    const rows = filterNewChatContacts(contacts, '', verified);
    expect(rows.map((r) => r.name)).toEqual(['irene alonso', 'José Pérez', 'Marc Vidal Soler', '']);
    expect(rows.find((r) => r.peerAddress === B)?.verified).toBe(true);
    expect(rows.filter((r) => r.verified)).toHaveLength(1);
  });

  it('matches without case or accents, on the saved name, the verified name and the address', () => {
    expect(filterNewChatContacts(contacts, 'JOSE', verified).map((r) => r.peerAddress)).toEqual([C]);
    expect(filterNewChatContacts(contacts, 'pérez', verified).map((r) => r.peerAddress)).toEqual([C]);
    expect(filterNewChatContacts(contacts, 'soler', verified).map((r) => r.peerAddress)).toEqual([B]);
    // The name you saved still finds a verified contact.
    expect(filterNewChatContacts(contacts, 'marc vidal', verified).map((r) => r.peerAddress)).toEqual([B]);
    expect(filterNewChatContacts(contacts, 'dddd', verified).map((r) => r.peerAddress)).toEqual([D]);
    // A leading @ does not stop a name from matching.
    expect(filterNewChatContacts(contacts, '@irene', verified).map((r) => r.peerAddress)).toEqual([A]);
  });

  it('a saved name that is only an address sorts with the nameless contacts, and still matches', () => {
    const rows = filterNewChatContacts([{ peerAddress: C, name: '0x3333…3333' }, { peerAddress: B, name: 'Zoe' }], '', () => undefined);
    expect(rows.map((r) => r.peerAddress)).toEqual([B, C]);
    expect(rows[1].name).toBe('');
    expect(filterNewChatContacts([{ peerAddress: C, name: '0x3333…3333' }], '0x3333', () => undefined)).toHaveLength(1);
  });

  it('nothing matches, and an empty list, give an empty result', () => {
    expect(filterNewChatContacts(contacts, 'zzz', verified)).toEqual([]);
    expect(filterNewChatContacts([], '', verified)).toEqual([]);
    expect(filterNewChatContacts([{ peerAddress: '', name: 'x' }], '', verified)).toEqual([]);
  });

  it('folds accents and case', () => {
    expect(foldForMatch('  Ñandú ÉLAN ')).toBe('nandu elan');
  });
});

describe('startTarget (054): the same three rules as the list search', () => {
  it('an address of 40 hex, a Ledger Chat link and an exact @username open a chat', () => {
    expect(startTarget(` ${A} `)).toEqual({ kind: 'address', address: A });
    expect(startTarget('https://ledgerchat.org/u#' + 'A'.repeat(22))).toEqual({ kind: 'link' });
    expect(startTarget('@Sara_Ruiz')).toEqual({ kind: 'username', username: 'sara_ruiz' });
  });
  it('free text, an empty field and a short hex do not', () => {
    expect(startTarget('')).toBeNull();
    expect(startTarget('   ')).toBeNull();
    expect(startTarget('Sara Ruiz')).toBeNull();
    expect(startTarget('0x1234')).toBeNull();
  });
});

describe('the New chat sheet and where it opens from (source)', () => {
  const sheet = read('components/chat/list/NewChatSheet.tsx');
  const v2 = read('components/terminal/LedgerChatV2.tsx');
  const harness = read('components/chat/e2e/ChatListHarness.tsx');

  it('has one header with Back and «New chat», closes with Escape, and focuses its field', () => {
    expect(sheet).toMatch(/<LdHeader title=\{tr\("New chat"\)\} onBack=\{onClose\} backLabel=\{tr\("Back"\)\}/);
    expect(sheet).toMatch(/e\.key === 'Escape'\) onClose\(\)/);
    expect(sheet).toMatch(/aria-modal="true"/);
    expect(sheet).toMatch(/inputRef\.current\?\.focus\(\)/);
  });

  it('offers no «New group», says «Verified person» only with the gold tick, and needs no hover', () => {
    expect(sheet).not.toMatch(/tr\("New group"\)/);
    expect(sheet).toMatch(/c\.verified \? tr\("Verified person"\)/);
    expect(sheet).not.toMatch(/group-hover|onMouseEnter|hover:opacity/);
    // Every visible word goes through tr().
    expect(sheet).not.toMatch(/>\s*[A-Z][a-z]+ [a-z]+[^<{]*</);
  });

  it('does not reach the network itself: the network search stays in «Add a contact»', () => {
    expect(sheet).not.toMatch(/fetch\(/);
    expect(read('lib/chat/new-chat.ts')).not.toMatch(/fetch\(/);
  });

  it('opens from the More menu, the desktop button and the content column; Ctrl/⌘ K stays on the list search', () => {
    expect(v2).toMatch(/label: tr\("New chat"\), icon: <SquarePen size=\{16\} strokeWidth=\{1\.75\} \/>, onClick: \(\) => setShowNewChat\(true\)/);
    expect(v2.match(/onNewChat=\{\(\) => setShowNewChat\(true\)\}/g)).toHaveLength(2);
    expect(v2).not.toMatch(/onNewChat=\{\(\) => document\.getElementById\('ledger-new-chat-input'\)/);
    expect(v2).toMatch(/document\.getElementById\('ledger-new-chat-input'\) as HTMLInputElement \| null;\s*field\?\.focus\(\);/);
    expect(v2).toMatch(/useBackLayer\(showNewChat, \(\) => setShowNewChat\(false\), compactLayout\)/);
  });

  it('the list search row is translated and uses the same rules', () => {
    expect(v2).toMatch(/const target = startTarget\(peerInput\);/);
    expect(v2).not.toMatch(/`Message \$\{formatAddress\(q\)\}`/);
    expect(v2).toMatch(/tr\("Message @\{username\}", \{ username: target\.username \}\)/);
  });

  it('the harness draws it at state=new-chat, and the shots list has it', () => {
    expect(harness).toMatch(/param\('state'\) === 'new-chat'/);
    expect(read('scripts/ui/screenshots.mjs')).toMatch(/\['harness-chatlist-new-chat', '\/chat\?e2e=chatlist&state=new-chat'\]/);
  });

  it('every new sentence is in the four dictionaries', () => {
    const keys = [
      'Username or name',
      'Message {name}',
      'Message @{username}',
      'Search Ledger Chat',
      'Looks up @usernames and addresses on our server. Filtering your contacts stays on this device.',
      'You have no contacts yet. Search Ledger Chat to find someone by @username.',
      'No contact matches "{query}".',
      'You are offline. Your contacts still filter here; opening someone new or searching Ledger Chat needs a connection.',
    ];
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`));
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
