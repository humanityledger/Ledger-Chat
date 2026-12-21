/**
 * Designs 161, 167 and 179 (14 Dec 2026): call status is an icon and a word (no coloured dot), and
 * "Message" on an incoming call offers four short replies that go to the caller's chat.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

const screens = fs.readFileSync('components/chat/call/CallScreens.tsx', 'utf8');
const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
const block = screens.slice(screens.indexOf('export const QUICK_REPLIES'), screens.indexOf('] as const;'));
const QUICK_REPLIES = [...block.matchAll(/^\s+("[^"]+"|'[^']+'),$/gm)].map((m) => m[1].slice(1, -1));
const es = JSON.parse(fs.readFileSync('lib/i18n/messages/es.json', 'utf8'));

describe('call status (161, 167)', () => {
  it('shows an icon beside the words, never a coloured dot', () => {
    expect(screens).not.toMatch(/className=\{`\$\{s\.dot\}/);
    expect(screens).toMatch(/className=\{s\.statusIcon\}/);
  });
});

describe('decline with a message (179)', () => {
  it('has the four replies of the board, each translated', () => {
    expect(QUICK_REPLIES).toHaveLength(4);
    for (const r of QUICK_REPLIES) expect(es[r], r).toBeTruthy();
  });
  it('sends the reply to the caller and declines; "Write another message" keeps the old path', () => {
    expect(chat).toMatch(/onQuickReply=\{\(text\) => \{\s*const caller = callPeerAddrRef\.current;\s*void declineCall\(\);/);
    expect(chat).toMatch(/executeSendRef\.current\?\.\(text, \{ to: caller \}\)/);
    expect(screens).toMatch(/onWrite=\{once\(onMessage\)\}/);
  });
  it('one tap per call still holds for the replies', () => {
    expect(screens).toMatch(/onPick=\{\(text\) => once\(\(\) => onQuickReply\(text\)\)\(\)\}/);
  });
});
