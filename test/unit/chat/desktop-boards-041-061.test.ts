/**
 * Designs 041 and 061 (15 Dec 2026): the desktop chat list with no chat open, and the
 * conversation's third column. Structure and the code behind each sentence.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { isApplePlatform, shortcutLabel } from '@/lib/chat/shortcut-keys';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const pane = read('components/chat/list/ChatPickPane.tsx');
const chat = read('components/terminal/LedgerChatV2.tsx');
const details = read('components/chat/ChatDetailsPanel.tsx');
const contact = read('components/chat/ContactInfoPanel.tsx');
const harness = read('components/chat/e2e/ChatListHarness.tsx');
const NEW_KEYS = [
  'Choose a chat',
  'Your messages are decrypted on this device.',
  'With a chat open, {search} searches in it. {all} shows every shortcut.',
  'See all shortcuts',
];

describe('shortcut labels (041)', () => {
  it('uses ⌘ on Apple platforms and Ctrl elsewhere', () => {
    expect(isApplePlatform('MacIntel')).toBe(true);
    expect(isApplePlatform('macOS')).toBe(true);
    expect(isApplePlatform('iPad')).toBe(true);
    expect(isApplePlatform('  iPhone ')).toBe(true);
    expect(isApplePlatform('Win32')).toBe(false);
    expect(isApplePlatform('Linux x86_64')).toBe(false);
    expect(isApplePlatform('')).toBe(false);
    expect(isApplePlatform(null)).toBe(false);
    expect(isApplePlatform(undefined)).toBe(false);
  });

  it('writes the key in capitals and leaves "/" alone', () => {
    expect(shortcutLabel('k', 'Win32')).toBe('Ctrl + K');
    expect(shortcutLabel('/', 'Win32')).toBe('Ctrl + /');
    expect(shortcutLabel('k', 'MacIntel')).toBe('⌘ K');
    expect(shortcutLabel('/', 'macOS')).toBe('⌘ /');
    expect(shortcutLabel('k', undefined)).toBe('Ctrl + K');
  });
});

describe('No chat open on a wide screen (041)', () => {
  it('LedgerChatV2 draws ChatPickPane, with New chat and the shortcuts guide wired', () => {
    expect(chat).toContain('<ChatPickPane');
    // Since wave 94 (design 054, decided by the operator on 26-12-2026) New chat opens its own sheet.
    expect(chat).toContain('onNewChat={() => setShowNewChat(true)}');
    expect(chat).toContain('onShowShortcuts={() => setShowShortcutsModal(true)}');
    // The old specification panel is gone: untranslated labels and "Peer to peer", which the
    // relay default (webrtc_ip_masking) contradicts.
    expect(chat).not.toContain("{ k: 'Calls', v: 'Peer to peer, DTLS-SRTP in transit' }");
  });

  it('has the board structure: the app mark, one h1, one line each, a text button', () => {
    expect(pane).toContain('<LedgerChatLogo variant="mark" size={56} />');
    expect(pane.match(/<h1\b/g)?.length).toBe(1);
    expect(pane).toContain('<h1 className="ld-title !mt-4">{tr("Choose a chat")}</h1>');
    expect(pane).toContain('tr("Your messages are decrypted on this device.")');
    expect(pane).toContain('className="ld-btn ld-btn--text" data-testid="chat-pick-shortcuts"');
    expect(pane).toContain('{tr("See all shortcuts")}');
  });

  it('only promises the shortcuts the key handler has (Ctrl/⌘ K in an open chat, Ctrl/⌘ /)', () => {
    expect(pane).toContain('tr("With a chat open, {search} searches in it. {all} shows every shortcut."');
    expect(pane).toContain("search: shortcutLabel('k', platform)");
    expect(pane).toContain("all: shortcutLabel('/', platform)");
    expect(chat).toMatch(/\(e\.metaKey \|\| e\.ctrlKey\) && e\.key\.toLowerCase\(\) === 'k'/);
    expect(chat).toMatch(/\(e\.metaKey \|\| e\.ctrlKey\) && e\.key === '\/'/);
    // Ctrl + K opens the search of the open chat only: InChatSearch is drawn inside {activePeer && …}.
    expect(chat).toMatch(/\{activePeer && \(\(\) => \{[\s\S]{0,400}<InChatSearch\s+open=\{showSearch\}/);
    expect(pane).not.toMatch(/Ctrl \+ N|⌘ N/);
  });

  it('is calm: nothing animated, nothing on hover only, no legacy green', () => {
    expect(pane).not.toMatch(/animate-|motion\.|Lottie|hover:/);
    expect(pane).not.toMatch(/#25D366/i);
  });

  it('the chat list harness shows the same pane on a wide screen', () => {
    expect(harness).toContain('<ChatPickPane');
    expect(harness).not.toContain('>Pick a chat<');
  });
});

describe('The conversation on a wide screen: third column (061)', () => {
  it('is 360 wide from 1400 px (NORMA §2), as before only on wide screens', () => {
    expect(details).toContain('hidden min-[1400px]:flex w-[360px] shrink-0');
  });

  it('heads the column with the avatar, the name as title, the address and "Verified person"', () => {
    expect(details).toContain('<PeerAvatar address={peerAddress} name={peerName} size={72} />');
    expect(details).toMatch(/<h2 className="ld-title[^"]*">/);
    expect(details).toContain('<GoldTickFor address={peerAddress}');
    // The address for a person; a group gets its members line instead (106, wave 40).
    expect(details).toContain("<p className={`ld-meta ${isGroup ? '' : 'font-mono tabular-nums'}`}>{isGroup ? groupMetaLine(group?.roster, t) : shortAddr(peerAddress)}</p>");
    // Icon and word, only for a verified person account, never for a group.
    expect(details).toContain('useVerifiedName(isGroupId(peerAddress) ? null : peerAddress)');
    expect(details).toContain('{verified && <div className="mt-1"><LdStatus kind="ok">{t("Verified person")}</LdStatus></div>}');
  });

  it('translates Mute and Unmute (they were passed untranslated) and translates each label once', () => {
    expect(details).toContain('label: isMuted ? t("Unmute") : t("Mute")');
    expect(details).not.toContain('{t(a.label)}');
    expect(details).toContain('key={a.id}');
  });

  it('keeps everything the column had: actions, safety glyphs, contact info and the credit', () => {
    expect(details).toContain('t("Safety glyphs")');
    expect(details).toContain('variant="column"');
    expect(details).toContain('<ChatCredit');
    expect(details).toContain('onReport={onReport}');
  });

  it('groups the column sections in cards; the sheet keeps its glass group', () => {
    expect(contact).toContain("variant === 'column' ? 'ld-card flex flex-col px-3' : 'lg-group rounded-[18px] overflow-hidden px-4'");
    expect(contact).toContain("variant === 'column' ? 'ld-label px-1 !mb-2'");
  });

  it('the conversation harness mounts the column', () => {
    expect(harness).toContain('<ChatDetailsPanel');
  });
});

describe('texts (041, 061)', () => {
  it('every new sentence is in the four dictionaries, with its placeholders', () => {
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const dict = JSON.parse(read(`lib/i18n/messages/${lang}.json`)) as Record<string, string>;
      for (const k of NEW_KEYS) {
        expect(dict[k], `${lang}:${k}`).toBeTruthy();
        for (const ph of k.match(/\{\w+\}/g) ?? []) expect(dict[k], `${lang}:${k}`).toContain(ph);
      }
      for (const k of ['Verified person', 'Mute', 'Unmute', 'New chat']) expect(dict[k], `${lang}:${k}`).toBeTruthy();
    }
  });
});
