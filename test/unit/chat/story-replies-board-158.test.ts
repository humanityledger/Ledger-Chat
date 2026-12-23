/**
 * Design 158 (23 Dec 2026): replies to your story. Ficha docs/plan/fichas/158-respuestas-a-tu-historia.md.
 * Worked out on this device from the messages it keeps: the replies other people sent you that quote
 * one of your stories (design 151). Nothing is fetched or stored, and nothing new reaches our server.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { groupStoryReplies, readStoryReply, REPLY_TEXT_MAX, storyRepliesFrom, storyReplyBody } from '@/lib/chat/story-replies';
import { storyReplyContext } from '@/lib/chat/story-reply';

const ME = '0xAbCdEf0000000000000000000000000000000001';
const me = ME.toLowerCase();
const SARA = '0x1111111111111111111111111111111111111111';
const MARC = '0xABCDEFabcdef0000000000000000000000000002';
const marc = MARC.toLowerCase();
const STORY = 'ckstoryfixture0003';
const OTHER_STORY = 'ckstoryfixture0009';
const NOW = 1_766_500_000_000;

const read = (p: string) => fs.readFileSync(p, 'utf8');
const lib = read('lib/chat/story-replies.ts');
const hook = read('components/chat/status/useStoryReplies.ts');
const viewer = read('components/chat/status/StoryViewer.tsx');
const tab = read('components/chat/LedgerUpdatesTab.tsx');
const harness = read('components/chat/e2e/ChatSheetsHarness.tsx');
const shots = read('scripts/ui/screenshots.mjs');
const map = read('docs/design/INTEGRATION_MAP.md');

/** The wrapper exactly as LedgerChatV2 builds it from `replyingTo` (send and voice note paths). */
const wrap = (storyId: string, body: string, text = 'Domingo de lectura') => {
  const ctx = storyReplyContext({ id: storyId, mediaType: 'text', contentUrl: text })!;
  const snippet = (ctx.content || '').replace(/__/g, '').slice(0, 80);
  return `__REPLY__${ctx.id}__SNIPPET__${snippet}__::${body}`;
};
const received = (id: string, from: string, content: string, atMs: number, extra: Record<string, unknown> = {}) =>
  ({ id, senderAddress: from.toLowerCase(), conversationId: `dm-${from.toLowerCase()}`, content, sentAtNs: atMs, ...extra });

describe('reading a reply to a story (158)', () => {
  it('reads the quote alone, inside a disappearing wrapper and inside a thread', () => {
    expect(readStoryReply(wrap(STORY, '¿Qué libro es?'))).toEqual({ storyId: STORY, body: '¿Qué libro es?' });
    expect(readStoryReply(`__BURN_15__::${wrap(STORY, 'hola')}`)).toEqual({ storyId: STORY, body: 'hola' });
    expect(readStoryReply(`__THREAD__m1__::${wrap(STORY, 'hola')}`)).toEqual({ storyId: STORY, body: 'hola' });
    expect(readStoryReply(`__BURN_300__::__THREAD__msg-1-0.5__::${wrap(STORY, 'a __:: b')}`)).toEqual({ storyId: STORY, body: 'a __:: b' });
  });
  it('a snippet ending in an underscore still splits at the right place', () => {
    expect(readStoryReply(`__REPLY__story-text-${STORY}__SNIPPET__nota_final___::cuerpo`)).toEqual({ storyId: STORY, body: 'cuerpo' });
    expect(readStoryReply(`__REPLY__story-image-${STORY}__SNIPPET____::Qué vistas`)).toEqual({ storyId: STORY, body: 'Qué vistas' });
  });
  it('an ordinary quoted reply, a forward, a plain message or a broken wrapper is not a story reply', () => {
    expect(readStoryReply('__REPLY__m1__SNIPPET__Hola__::Vale')).toBeNull();
    expect(readStoryReply(`[Forwarded] ${wrap(STORY, 'x')}`)).toBeNull();
    expect(readStoryReply('¿Qué libro es?')).toBeNull();
    expect(readStoryReply(`__REPLY__story-text-${STORY}__SNIPPET__sin fin`)).toBeNull();
    expect(readStoryReply(`__REPLY__story-gif-${STORY}__SNIPPET__x__::y`)).toBeNull();
    expect(readStoryReply(null)).toBeNull();
    expect(readStoryReply(42)).toBeNull();
  });
  it('the body: words on one line and cut, a voice note, or something else', () => {
    expect(storyReplyBody('  Qué\n\nbien  ')).toEqual({ kind: 'text', text: 'Qué bien' });
    const long = storyReplyBody('a'.repeat(400));
    expect(long.kind).toBe('text');
    if (long.kind === 'text') { expect(Array.from(long.text)).toHaveLength(REPLY_TEXT_MAX); expect(long.text.endsWith('…')).toBe(true); }
    expect(storyReplyBody('')).toEqual({ kind: 'other' });
    expect(storyReplyBody('__CALL_MISSED__:x')).toEqual({ kind: 'other' });
    expect(storyReplyBody('[LOCATION]40.4,-3.7')).toEqual({ kind: 'other' });
    expect(storyReplyBody('{"not":"an attachment"}')).toEqual({ kind: 'other' });
  });
});

describe('which replies are listed (158)', () => {
  const messages = [
    received('a', SARA, wrap(STORY, '¿Qué libro es?'), NOW - 12 * 60_000),
    received('b', MARC, wrap(STORY, 'Me apunto el título.'), NOW - 40 * 60_000),
    received('c', MARC, wrap(OTHER_STORY, 'Otra historia que no es tuya'), NOW - 5 * 60_000),
    // Sent by me: filed under the other person, never counted.
    { id: 'd', senderAddress: me, conversationId: `dm-${marc}`, content: wrap(STORY, 'Yo'), sentAtNs: NOW - 1000 },
    // Sent by another account on this browser to me: filed under me, not under its sender.
    { id: 'e', senderAddress: SARA, conversationId: `dm-${me}`, content: wrap(STORY, 'Otra cuenta'), sentAtNs: NOW - 2000 },
    // A disappearing reply already gone, and one still here.
    received('f', SARA, `__BURN_15__::${wrap(STORY, 'Se fue')}`, NOW - 60_000, { burnAtNs: NOW - 1 }),
    received('g', SARA, `__BURN_300__::${wrap(STORY, 'Aún está')}`, NOW - 30_000, { burnAtNs: NOW + 60_000 }),
    // The same message twice (saved from two paths), a normal message, junk.
    received('a', SARA, wrap(STORY, '¿Qué libro es?'), NOW - 12 * 60_000),
    received('h', SARA, 'Hola, ¿qué tal?', NOW - 100),
    null,
    { id: 7, content: wrap(STORY, 'x') },
  ];

  it('only replies received to your stories, newest first, each once', () => {
    const rows = storyRepliesFrom(messages, { me: ME, storyIds: [STORY], nowMs: NOW });
    expect(rows.map((r) => r.id)).toEqual(['g', 'a', 'b']);
    expect(rows.map((r) => r.from)).toEqual([SARA, SARA, marc]);
    expect(rows[1]).toEqual({ id: 'a', storyId: STORY, from: SARA, atMs: NOW - 12 * 60_000, body: { kind: 'text', text: '¿Qué libro es?' } });
  });
  it('addresses match in any case, and nanosecond times read as milliseconds', () => {
    const rows = storyRepliesFrom([
      { id: 'x', senderAddress: MARC, conversationId: `DM-${MARC}`, content: wrap(STORY, 'ok'), sentAtNs: (NOW - 5000) * 1e6 },
    ], { me: ME.toUpperCase().replace('0X', '0x'), storyIds: [STORY], nowMs: NOW });
    expect(rows).toHaveLength(1);
    expect(rows[0].from).toBe(marc);
    expect(Math.abs(rows[0].atMs - (NOW - 5000))).toBeLessThanOrEqual(1);
  });
  it('nothing without you or without stories', () => {
    expect(storyRepliesFrom(messages, { me: '', storyIds: [STORY], nowMs: NOW })).toEqual([]);
    expect(storyRepliesFrom(messages, { me: ME, storyIds: [], nowMs: NOW })).toEqual([]);
    expect(storyRepliesFrom([], { me: ME, storyIds: [STORY], nowMs: NOW })).toEqual([]);
  });
  it('groups by story without losing any, newest first in each', () => {
    const rows = storyRepliesFrom(messages, { me: ME, storyIds: [STORY, OTHER_STORY], nowMs: NOW });
    const by = groupStoryReplies(rows);
    expect([...by.keys()].sort()).toEqual([OTHER_STORY, STORY].sort());
    expect(by.get(STORY)!.map((r) => r.id)).toEqual(['g', 'a', 'b']);
    expect(by.get(OTHER_STORY)!.map((r) => r.id)).toEqual(['c']);
    expect([...by.values()].reduce((n, l) => n + l.length, 0)).toBe(rows.length);
  });
});

describe('screen (158)', () => {
  it('nothing fetched, nothing stored: the list comes from the messages on this device', () => {
    expect(lib).not.toMatch(/fetch\(|localStorage|indexedDB\.open|setSynced/);
    expect(hook).toContain("chatDB.getAll('messages')");
    expect(hook).not.toMatch(/fetch\(|localStorage|setSynced|saveMessages/);
    expect(viewer).not.toMatch(/replies[^\n]*fetch\(/);
  });
  it('the Stories tab passes the replies to your own viewer and opens the chat', () => {
    expect(tab).toContain('useStoryReplies(myAddress, mine, viewingMine)');
    expect(tab).toContain('replies={storyReplies}');
    expect(tab).toContain('onOpenReply={onOpenChat}');
  });
  it('only on your story; the story pauses while the list is open; a row is a button that opens the chat', () => {
    expect(viewer).toContain('const canListReplies = isMine && replies !== undefined;');
    expect(viewer).toMatch(/const paused = [^\n]*repliesOpen/);
    expect(viewer).toContain('data-testid="story-replies"');
    expect(viewer).toMatch(/data-testid="story-reply-row"/);
    expect(viewer).toContain('onOpenReply(r.from)');
    expect(read('components/chat/status/StoryViewer.module.css')).toMatch(/\.replyRow \{[^}]*min-height: 60px/);
  });
  it('every text goes through t(), with an icon and a word, nothing on hover only, nothing that pulses', () => {
    for (const key of ['Replies to your story', 'Replies', '1 reply', '{count} replies', 'No replies yet.', 'Voice message', 'Message',
      'Open your chat with {name}', 'Each reply arrives in your private chat. Nobody else sees it.', 'Only the replies in the chats on this device are listed.']) {
      expect(viewer.includes(`t('${key}'`), key).toBe(true);
    }
    const block = viewer.slice(viewer.indexOf('Design 158: the replies to this story'), viewer.indexOf('Design 156: the board'));
    expect(block).not.toMatch(/animate-|group-hover|opacity-0|onMouseEnter/);
    expect(block).toContain('<ReplyGlyph />');
  });
  it('the four dictionaries carry the new texts', () => {
    const keys = ['Replies to your story', 'Open your chat with {name}', 'Each reply arrives in your private chat. Nobody else sees it.',
      'Only the replies in the chats on this device are listed.', 'Replies', '1 reply', '{count} replies', 'No replies yet.'];
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const dict = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of keys) expect(typeof dict[k], `${lang}: ${k}`).toBe('string');
      expect(dict['Open your chat with {name}'], lang).toContain('{name}');
      expect(dict['{count} replies'], lang).toContain('{count}');
    }
  });
  it('harness, shot, board and map row', () => {
    expect(harness).toContain("case 'story-replies':");
    expect(harness).toContain('defaultRepliesOpen');
    expect(harness).toContain('storyRepliesFrom(');
    expect(shots).toContain("'story-replies'");
    const gen = read('docs/design/canvas/gen/s3.py');
    expect(gen).not.toContain('Le ha gustado · hace 40 min');
    expect(map).toMatch(/\| 158 \| Respuestas a tu historia \|[^\n]*\| Integrado \|/);
  });
});

describe('render (158)', () => {
  it('your story with the list open, drawn with the real viewer', async () => {
    const React = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { StoryViewer } = await import('@/components/chat/status/StoryViewer');
    const now = Date.now();
    const replies = groupStoryReplies(storyRepliesFrom([
      received('a', SARA, wrap(STORY, '¿Qué libro es?'), now - 12 * 60_000),
      received('b', MARC, wrap(STORY, 'Me apunto el título.'), now - 40 * 60_000),
    ], { me: ME, storyIds: [STORY], nowMs: now }));
    const names: Record<string, string> = { [SARA]: 'Sara Ruiz', [marc]: 'Marc Vidal' };
    const props = {
      stories: [{ id: STORY, authorAddress: ME, contentUrl: 'Domingo de lectura', mediaType: 'text', createdAt: now - 3_600_000, viewCount: 4 }],
      authorName: 'Yo', isMine: true, sendViewReceipts: false, onClose: () => undefined,
      replies, replyName: (a: string) => names[a] ?? a, onOpenReply: () => undefined, defaultRepliesOpen: true,
    };
    const html = renderToStaticMarkup(React.createElement(StoryViewer, props));
    expect(html).toContain('Replies to your story');
    expect(html).toContain('2 replies');
    expect(html).toContain('Domingo de lectura');
    expect(html.indexOf('Sara Ruiz')).toBeLessThan(html.indexOf('Marc Vidal')); // newest first
    expect(html).toContain('¿Qué libro es?');
    expect(html).toContain('Each reply arrives in your private chat. Nobody else sees it.');
    expect((html.match(/data-testid="story-reply-row"/g) || []).length).toBe(2);

    const loading = renderToStaticMarkup(React.createElement(StoryViewer, { ...props, replies: null }));
    expect(loading).toContain('>Replies<');
    expect(loading).toContain('Loading');
    const none = renderToStaticMarkup(React.createElement(StoryViewer, { ...props, replies: new Map() }));
    expect(none).toContain('No replies yet.');
    // Someone else's story, or a viewer not given replies: no button, no list.
    const theirs = renderToStaticMarkup(React.createElement(StoryViewer, { ...props, isMine: false, onReply: () => undefined }));
    expect(theirs).not.toContain('data-testid="story-replies"');
    const unwired = renderToStaticMarkup(React.createElement(StoryViewer, { ...props, replies: undefined }));
    expect(unwired).not.toContain('data-testid="story-replies"');
  });
});
