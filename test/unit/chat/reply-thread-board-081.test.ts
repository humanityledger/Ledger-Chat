/**
 * Design 081, a thread of replies: a view over the quoted replies (080) and the replies sent in
 * thread that the chat already sends. Nothing new leaves the device; the thread is worked out from
 * the loaded messages (lib/chat/reply-thread.ts) and shown in ReplyThreadSheet.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { isOwnMessage, messageTimeMs, parentOf, threadIndex, threadLinkOf, threadOf } from '@/lib/chat/reply-thread';
import { ReplyThreadSheet } from '@/components/chat/conversation/ReplyThreadSheet';

// The sheet goes into document.body in the browser; here it is drawn in place to read its markup.
vi.mock('@/components/chat/ui/BodyPortal', () => ({ BodyPortal: ({ children }: { children: React.ReactNode }) => children, useIsClient: () => true }));

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

const reply = (to: string, body: string, snippet = 'hola') => `__REPLY__${to}__SNIPPET__${snippet}__::${body}`;
const inThread = (of: string, body: string) => `__THREAD__${of}__::${body}`;

describe('reading which message a message answers (081)', () => {
  it('reads a quote, a reply in thread and both, in the order the chat sends them', () => {
    expect(threadLinkOf(reply('a1', 'sí'))).toEqual({ replyTo: 'a1', inThread: null });
    expect(threadLinkOf(inThread('a1', 'sí'))).toEqual({ replyTo: null, inThread: 'a1' });
    expect(threadLinkOf(inThread('a1', reply('b2', 'sí')))).toEqual({ replyTo: 'b2', inThread: 'a1' });
    expect(parentOf(inThread('a1', reply('b2', 'sí')))).toBe('a1');
    expect(parentOf(reply('b2', 'sí'))).toBe('b2');
  });

  it('looks through the disappearing, forwarded and urgent wrappers', () => {
    expect(parentOf(`__BURN_30__::${inThread('a1', 'x')}`)).toBe('a1');
    expect(parentOf(`__BURN_15__::${reply('a1', 'x')}`)).toBe('a1');
    expect(parentOf(`__FORWARD__0xabc__::${reply('a1', 'x')}`)).toBe('a1');
    expect(parentOf(`[Forwarded] __URGENT__::${reply('a1', 'x')}`)).toBe('a1');
  });

  it('a plain message, a signal or a non-string answers nothing', () => {
    expect(parentOf('Hola')).toBeNull();
    expect(parentOf('__REACT__a1__::👍')).toBeNull();
    expect(parentOf('__REVOKE__a1')).toBeNull();
    expect(parentOf(undefined)).toBeNull();
    expect(parentOf({ text: 'x' })).toBeNull();
    // A body that happens to contain a wrapper later on is not a reply.
    expect(parentOf(`Mira: ${reply('a1', 'x')}`)).toBeNull();
  });
});

describe('the threads of a chat (081)', () => {
  const chat = [
    { id: 'a', content: 'El error venía del orden de las notas.' },
    { id: 'b', content: reply('a', '¿Lo añades a la guía?') },
    { id: 'c', content: 'Otra cosa' },
    { id: 'd', content: inThread('a', 'Yo lo añado esta noche.') },
    { id: 'e', content: reply('b', 'Gracias') }, // a reply to a reply: still a's thread
    { id: 'f', content: reply('c', 'Vale') },
  ];

  it('joins quotes, replies in thread and replies to replies, in the chat order', () => {
    const t = threadOf(chat, 'a');
    expect(t.root?.id).toBe('a');
    expect(t.replies.map(m => m.id)).toEqual(['b', 'd', 'e']);
    const i = threadIndex(chat);
    expect(i.anchorOf('e')).toBe('a');
    expect(i.countOf('a')).toBe(3);
    expect(i.countOf('c')).toBe(1);
    expect(i.hasThreadReply('a')).toBe(true);
    expect(i.hasThreadReply('c')).toBe(false);
  });

  it('a count shows under a message that starts a thread: one sent in thread, or two replies or more', () => {
    const i = threadIndex(chat);
    expect(i.shownCountOf('a')).toBe(3);
    // One quoted reply: its quote already shows right under the message.
    expect(i.shownCountOf('c')).toBe(0);
    // A reply never shows the count, even with replies of its own.
    expect(i.shownCountOf('b')).toBe(0);
    expect(threadIndex([{ id: 'x', content: 'x' }, { id: 'y', content: inThread('x', 'y') }]).shownCountOf('x')).toBe(1);
    expect(threadIndex([{ id: 'x', content: 'x' }, { id: 'y', content: reply('x', 'y') }, { id: 'z', content: reply('x', 'z') }]).shownCountOf('x')).toBe(2);
  });

  it('«View thread» only for a message with replies or that answers another', () => {
    const i = threadIndex(chat);
    expect(i.inAThread('a')).toBe(true);
    expect(i.inAThread('e')).toBe(true);
    expect(i.inAThread('f')).toBe(true);
    expect(threadIndex([{ id: 'z', content: 'solo' }]).inAThread('z')).toBe(false);
    expect(i.inAThread('not-loaded')).toBe(false);
  });

  it('a first message that is not loaded is still the thread, with no root', () => {
    const older = [{ id: 'r1', content: reply('gone', 'uno') }, { id: 'r2', content: inThread('gone', 'dos') }];
    const i = threadIndex(older);
    expect(i.anchorOf('r1')).toBe('gone');
    expect(i.anchorOf('r2')).toBe('gone');
    const t = threadOf(older, 'gone');
    expect(t.root).toBeNull();
    expect(t.replies.map(m => m.id)).toEqual(['r1', 'r2']);
  });

  it('a cycle or a message that quotes itself does not hang and is no thread', () => {
    const loop = [{ id: 'p', content: reply('q', 'p') }, { id: 'q', content: reply('p', 'q') }];
    const i = threadIndex(loop);
    expect(['p', 'q']).toContain(i.anchorOf('p'));
    expect(threadIndex([{ id: 's', content: reply('s', 'me') }]).inAThread('s')).toBe(false);
  });

  it('the signature changes when a reply arrives, so the list redraws its counts', () => {
    const before = threadIndex(chat.slice(0, 3)).signature;
    const after = threadIndex(chat).signature;
    expect(before).not.toBe(after);
    expect(threadIndex(chat).signature).toBe(after);
    expect(threadIndex([{ id: 'z', content: 'solo' }]).signature).toBe('');
  });

  it('messages with no id are left out', () => {
    expect(threadIndex([{ content: reply('a', 'x') }, { id: 'a', content: 'a' }]).countOf('a')).toBe(0);
  });
});

describe('time and «mine» (081)', () => {
  it('reads ms, real nanoseconds and older copies; no date is NaN, never «Invalid Date»', () => {
    expect(messageTimeMs({ sentAtNs: 1_766_400_000_000 })).toBe(1_766_400_000_000);
    expect(messageTimeMs({ sentAtNs: 1_766_400_000_000_000_000 })).toBe(1_766_400_000_000);
    expect(messageTimeMs({ sentAtNs: BigInt('1766400000000000000') as unknown as number })).toBe(1_766_400_000_000);
    expect(messageTimeMs({ sent: new Date(1_766_400_000_000) })).toBe(1_766_400_000_000);
    expect(Number.isNaN(messageTimeMs({}))).toBe(true);
  });

  it('«mine» is the message list rule, shared by both', () => {
    expect(isOwnMessage({ senderInboxId: 'ABC' }, 'abc', '0x1')).toBe(true);
    expect(isOwnMessage({ senderInboxId: 'def' }, 'abc', '0x1')).toBe(false);
    expect(isOwnMessage({ isMe: true }, null, null)).toBe(true);
    expect(isOwnMessage({ fromPeer: false }, null, null)).toBe(true);
    expect(isOwnMessage({ senderAddress: '0xAA' }, null, '0xaa')).toBe(true);
    expect(isOwnMessage({ senderInboxId: '' }, '', '')).toBe(false);
    expect(code('components/chat/VirtualizedMessageList.tsx')).toMatch(/isOwnMessage\(msg, clientInboxIdLower, myAddressLower\)/);
  });
});

describe('the thread sheet on the board structure (081)', () => {
  const html = renderToStaticMarkup(React.createElement(ReplyThreadSheet, {
    open: true, onClose: () => undefined, onReply: () => undefined, chatName: 'Noir y contratos',
    root: { id: 'a', name: 'Hugo Gil', isMe: false, time: '19:30', text: 'El error venía del orden de las notas.' },
    replies: [
      { id: 'b', name: 'Lena Novak', isMe: false, time: '19:34', text: '¿Lo añades a la guía?' },
      { id: 'c', name: '', isMe: true, time: '19:40', text: 'Yo lo añado esta noche.' },
    ],
  }));

  it('title, «N replies · chat», the first message, the replies and the button, as on the board', () => {
    expect(html).toContain('Thread');
    expect(html).toContain('2 replies · Noir y contratos');
    expect(html).toContain('Hugo Gil · <span class="tabular-nums">19:30</span>');
    expect(html).toContain('El error venía del orden de las notas.');
    expect(html).toContain('Replies');
    expect(html).toContain('Lena Novak');
    expect(html).toContain('Yo lo añado esta noche.');
    expect(html).toContain('data-testid="thread-reply"');
    expect(html).toContain('Reply in thread');
    // Your reply has no name over it.
    expect((html.match(/ld-meta font-medium/g) || []).length).toBe(1);
  });

  it('a first message that is not loaded says so; no reply says so', () => {
    const h = renderToStaticMarkup(React.createElement(ReplyThreadSheet, { open: true, onClose: () => undefined, onReply: () => undefined, chatName: 'Sara', root: null, replies: [] }));
    expect(h).toContain('The message that started this thread is not loaded on this device.');
    expect(h).toContain('No replies yet.');
    expect(h).toContain('0 replies · Sara');
    const one = renderToStaticMarkup(React.createElement(ReplyThreadSheet, { open: true, onClose: () => undefined, onReply: () => undefined, chatName: 'Sara', root: null, replies: [{ id: 'x', name: 'Sara', isMe: false, time: '', text: 'Hola' }] }));
    expect(one).toContain('1 reply · Sara');
  });

  it('the source keeps the structure', () => {
    const src = code('components/chat/conversation/ReplyThreadSheet.tsx');
    expect(src).toMatch(/title=\{t\('Thread'\)\}/);
    expect(src).toMatch(/t\('1 reply'\)/);
    expect(src).toMatch(/t\('\{count\} replies', \{ count \}\)\} · \$\{chatName\}/);
    expect(src).toMatch(/t\('Replies'\)/);
    expect(src).toMatch(/t\('Reply in thread'\)/);
    expect(src).toMatch(/t\('The message that started this thread is not loaded on this device.'\)/);
    expect(src).toMatch(/t\('No replies yet.'\)/);
    // Yours on the right with no name, as in the chat.
    expect(src).toMatch(/!r\.isMe && <span/);
    expect(src).toMatch(/self-end/);
  });

  it('no hover-only action, no animation of its own, no legacy green, tokens for colour', () => {
    const src = code('components/chat/conversation/ReplyThreadSheet.tsx');
    expect(src).not.toMatch(/hover:|group-hover|onMouseEnter/);
    expect(src).not.toMatch(/framer-motion|animate-|Lottie/);
    expect(src).not.toMatch(/#25D366|#12804a|#12a150/i);
    expect(src).toMatch(/var\(--ld-ink\)/);
    // Your reply: light text on the ink bubble, set inline so .ld-body's colour cannot hide it.
    expect(src).toMatch(/r\.isMe \? \{ background: 'var\(--ld-ink\)', color: 'var\(--ld-surface\)' \}/);
    expect(src).toMatch(/ld-btn ld-btn--primary/);
  });
});

describe('the thread in the chat (081)', () => {
  const chat = code('components/terminal/LedgerChatV2.tsx');
  const bubble = code('components/chat/MessageBubble.tsx');

  it('the bubble takes the thread off before the quote, so a reply in thread with a quote reads well', () => {
    expect(bubble.indexOf("content.startsWith('__THREAD__')")).toBeGreaterThan(-1);
    expect(bubble.indexOf("content.startsWith('__THREAD__')")).toBeLessThan(bubble.indexOf("content.startsWith('__REPLY__')"));
  });

  it('the count under a message and the thread line open the thread; the count is always visible', () => {
    expect(bubble).toMatch(/threadCount > 0 && onOpenThread/);
    expect(bubble).toMatch(/data-testid="thread-count"/);
    expect(bubble).toMatch(/tr\("\{count\} replies", \{ count: threadCount \}\)/);
    expect(chat).toMatch(/threadCount=\{threads\.shownCountOf\(String\(msg\.id\)\)\}/);
    expect(chat).toMatch(/onOpenThread=\{\(\) => setOpenThreadId\(threads\.anchorOf\(String\(msg\.id\)\)\)\}/);
    expect(chat).toMatch(/\|\$\{threads\.signature\}/);
  });

  it('the menu offers «View thread» only in a thread', () => {
    expect(chat).toMatch(/if \(!menuThreads\.inAThread\(id\)\) return null;/);
    expect(chat).toMatch(/tr\("View thread"\)/);
  });

  it('«Reply in thread» arms the existing reply in thread and goes back to the composer', () => {
    expect(chat).toMatch(/setThreadParentId\(openThreadId\);\s*setReplyingTo\(null\);\s*setOpenThreadId\(null\);/);
  });

  it('the thread wrapper goes inside the disappearing one, so the message still disappears', () => {
    expect(chat).toMatch(/const burn = \/\^__BURN_\\d\+__::\/\.exec\(finalContent\)/);
    expect(chat).toMatch(/`\$\{burn\}__THREAD__\$\{threadParentId\}__::\$\{finalContent\.slice\(burn\.length\)\}`/);
  });

  it('changing chat closes the thread and leaves the reply in thread unarmed', () => {
    expect(chat).toMatch(/useEffect\(\(\) => \{ setOpenThreadId\(null\); setThreadParentId\(null\); \}, \[activePeer\]\)/);
  });

  it('messages waiting to be sent later are not replies yet', () => {
    expect(chat).toMatch(/const threadSource = filteredMsgs\.filter\(m => m\.status !== 'scheduled'\)/);
  });

  it('the harness draws the sheet for the shot', () => {
    expect(read('components/chat/e2e/ChatSheetsHarness.tsx')).toMatch(/case 'thread':/);
    expect(read('scripts/ui/screenshots.mjs').match(/const HARNESS_SHEETS = \[([^\]]+)\]/)?.[1]).toContain("'thread'");
  });
});

describe('texts (081)', () => {
  it('every new sentence is in es, de, ru and zh', () => {
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const m = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of ['Thread', '1 reply', '{count} replies', 'View thread', 'First message', 'Someone in this chat', 'The message that started this thread is not loaded on this device.', 'Replies', 'No replies yet.', 'Reply in thread']) {
        expect(m[k], `${lang}: ${k}`).toBeTruthy();
      }
      expect(m['{count} replies']).toContain('{count}');
    }
  });
});
