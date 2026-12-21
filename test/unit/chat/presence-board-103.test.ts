/**
 * Design 103 (typing and presence): text only, in the reader's language, no animation, and the
 * typing_indicators setting still decides whether "typing…" is sent and shown.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { lastSeenText, presenceKind, presenceText } from '@/lib/chat/presence';
import { PeerTypingBubble, PresenceLine } from '@/components/chat/PresenceLine';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const echo = (text: string, vars?: Record<string, string | number>) =>
  vars ? `${text} ${JSON.stringify(vars)}` : text;

describe('presence text (103)', () => {
  it('typing wins over online, online over the idle text', () => {
    expect(presenceKind({ typing: true, online: true })).toBe('typing');
    expect(presenceText({ typing: true, online: true, idle: 'x' }, echo)).toBe('Typing…');
    expect(presenceText({ typing: false, online: true, idle: 'x' }, echo)).toBe('Online');
    expect(presenceText({ typing: false, online: false, idle: 'Last seen 3 Dec' }, echo)).toBe('Last seen 3 Dec');
  });

  it('last seen is a whole translated sentence: today, yesterday or a date', () => {
    const now = new Date(2026, 11, 15, 12, 0);
    const fmt = { time: () => '10:40', date: () => '3 Dec' };
    expect(lastSeenText(new Date(2026, 11, 15, 10, 40), now, echo, fmt)).toBe('Last seen today at {time} {"time":"10:40"}');
    expect(lastSeenText(new Date(2026, 11, 14, 23, 59).getTime(), now, echo, fmt)).toBe('Last seen yesterday at {time} {"time":"10:40"}');
    expect(lastSeenText(new Date(2026, 11, 3, 9, 0).toISOString(), now, echo, fmt)).toBe('Last seen {date} {"date":"3 Dec"}');
    // Just after midnight on the 1st: yesterday is the last day of the previous month.
    expect(lastSeenText(new Date(2026, 10, 30, 22, 0), new Date(2026, 11, 1, 0, 5), echo, fmt)).toContain('Last seen yesterday');
  });

  it('a value that is not a date gives null, so the chat falls back instead of "Invalid Date"', () => {
    expect(lastSeenText('not a date', new Date(), echo)).toBeNull();
    expect(lastSeenText(Number.NaN, new Date(), echo)).toBeNull();
  });

  it('every sentence is in es, de, ru and zh', () => {
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const m = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of ['Typing…', 'Online', '{name} is typing…', 'Last seen today at {time}', 'Last seen yesterday at {time}', 'Last seen {date}', 'Tap for contact info']) {
        expect(m[k], `${lang}: ${k}`).toBeTruthy();
      }
    }
  });
});

describe('presence on the board structure (103)', () => {
  it('the header line is text with a fixed height, no dot, no animation, no green', () => {
    const html = renderToStaticMarkup(React.createElement(PresenceLine, { typing: true, online: true, idle: '' }));
    expect(html).toContain('data-presence="typing"');
    expect(html).toContain('Typing…');
    expect(html).toContain('h-[18px]');
    const src = code('components/chat/PresenceLine.tsx');
    expect(src).not.toMatch(/Lottie|framer-motion|animate|hl-fade-in|#12804a|#12a150/);
    expect(code('components/chat/conversation/ConversationHeader.tsx')).not.toMatch(/OnlineDot/);
  });

  it('the thread says who is typing in a quiet bubble, inside the scroll flow', () => {
    const html = renderToStaticMarkup(React.createElement(PeerTypingBubble, { label: 'Sara is typing…' }));
    expect(html).toContain('role="status"');
    expect(html).toContain('data-testid="peer-typing"');
    expect(html).toContain('Sara is typing…');
    expect(html).toContain('ld-card');
    expect(code('components/chat/VirtualizedMessageList.tsx')).toMatch(/\{isTyping && <PeerTypingBubble label=\{typingLabel \|\| tr\("Typing…"\)\} \/>\}/);
  });

  it('the chat passes translated sentences and still honours typing_indicators', () => {
    const chat = read('components/terminal/LedgerChatV2.tsx');
    expect(chat).toContain('typingLabel={tr("{name} is typing…", { name: getDisplayName(activePeer!) })}');
    // A group shows who is in it instead (design 107, group-boards-106-107.test.ts).
    expect(chat).toMatch(/idle=\{activeGroup[\s\S]{0,200}?: \(peerStatus\.lastSeen \? lastSeenText\(peerStatus\.lastSeen, new Date\(\), tr\) : null\)/);
    expect(chat).not.toMatch(/`Last seen (today|yesterday)/);
    expect(chat).toMatch(/if \(ledgerSettings\?\.typing_indicators === false\) continue;/);
    expect(fs.existsSync('components/chat/TypingIndicator.tsx')).toBe(false);
  });

  it('the harness shows it at /chat?e2e=conversation&state=typing, with its screenshot', () => {
    const h = read('components/chat/e2e/ChatListHarness.tsx');
    expect(h).toContain("param('state') === 'typing'");
    expect(h).toContain('typing={typing}');
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-conversation-typing', '/chat?e2e=conversation&state=typing']");
  });
});
