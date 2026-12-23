// @vitest-environment jsdom
/**
 * Everything a contact can send is drawn, or says it cannot be shown; it never takes the chat with it.
 * The real bubble and the real community post are drawn with 241 forged messages each: every card
 * prefix with empty, wrong and oversized fields.
 */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageBoundary } from '@/components/chat/MessageBoundary';

const PREFIXES = ['__ZK_INVOICE__:', '__ZK_MONEY_PAYMENT__:', '__ZK_TIP__:', '__ZK_STREAM__:', '__ZK_ESCROW__:', '__ZK_BOUNTY__:', '__PAYMENT__:', '__PAYMENT__', '__TIP__:', '__TIP__', '__POLL__:', '__POLL__', '__MEETING__:', '__MEETING__', '__STICKER__:', '__STICKER__', '__SNIPPET__:', '__SNIPPET__', '__AUDIO__:', '__AUDIO__', '__REPLY__', '__THREAD__', '__FORWARD__', '__URGENT__', '__CALL_LOG__', '__CALL_LOG__:', '__ARTICLE__::', '__MEDIA__:', '__MEDIA__', '__SYSTEM__', ''];
const TYPES = ['hl.payment', 'hl.payment_request', 'hl.gift', 'hl.attachment', 'hl.largefile', 'hl.aztec_address', 'hl.address_request', 'hl.escrow_invite', 'hl.stream_invite', 'hl.pq.v1', 'hl.pq_prekey', 'hl.pq_session'];
/** Every field a card reads, holding an object where text or a number belongs. */
const OBJECTS = { amount: {}, token: {}, memo: {}, message: {}, senderTag: {}, recipientTag: {}, title: {}, items: [{}], totalAmount: {}, invoiceNumber: {}, dueDate: 1, status: {}, question: {}, options: [{}], text: {}, name: {}, url: {}, code: {}, lang: {}, v: 1, blocks: [{ type: 'paragraph', text: {} }], id: {}, start: {}, at: {}, duration: {}, kind: {}, type: {} };
const SHAPES: unknown[] = [{}, null, [], 5, OBJECTS,
  { v: 1, items: [{ description: 'x', total: 'a thousand' }], title: 'x', totalAmount: '1', token: 'USDC', dueDate: 'x', options: [1, 2], question: 'q', blocks: 'x' },
  { v: 1, amount: '9'.repeat(5000), token: 'USDC', memo: 'x', title: 'x', items: [], options: Array(5000).fill('x'), question: 'q' }];
const FORGED = [
  ...PREFIXES.flatMap((p) => SHAPES.map((s) => p + JSON.stringify(s))),
  ...TYPES.flatMap((type) => [JSON.stringify({ type }), JSON.stringify({ ...OBJECTS, type, to: {}, from: {}, txHash: {}, gift: {}, contract: {}, chainId: {}, address: {}, network: {} })]),
];

let host: HTMLDivElement;
let logged: ReturnType<typeof vi.spyOn>;
beforeAll(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (window as any).matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  for (const k of ['IntersectionObserver', 'ResizeObserver']) (globalThis as any)[k] ??= class { observe() {} unobserve() {} disconnect() {} };
});
beforeEach(() => { host = document.createElement('div'); document.body.append(host); logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { host.remove(); logged.mockRestore(); });

/** Draws one element: the error that reached the root, if any, and the text on screen. */
async function draw(el: React.ReactElement): Promise<{ escaped: unknown; html: string }> {
  let escaped: unknown = null;
  const root = createRoot(host, { onUncaughtError: (e: unknown) => { escaped = e; } } as any);
  try { await act(async () => { root.render(el); }); } catch (e) { escaped ??= e; }
  const html = host.innerHTML;
  await act(async () => { root.unmount(); });
  return { escaped, html };
}
const bubbleProps = (content: string, more: object = {}) => ({
  msg: { id: 'm1', content, senderInboxId: 'peer', sentAtNs: 1_766_500_000_000, sentAt: 1_766_500_000_000 }, isMe: false, showDate: false, dateStr: '', isSecretChat: false, fontFamily: 'x', fontSizePx: 15, clientInboxId: 'me',
  onReply() {}, onReact() {}, onContextMenu() {}, onOpenLightbox() {}, formatMessagePreview: (c: string) => c, ...more,
});

describe('forged messages', () => {
  it(`the chat bubble draws all ${FORGED.length} without falling back or letting an error out`, async () => {
    const { MessageBubble } = await import('@/components/chat/MessageBubble');
    const escaped: string[] = [], fellBack: string[] = [];
    for (const content of FORGED) {
      const r = await draw(React.createElement(MessageBubble as any, bubbleProps(content)));
      if (r.escaped) escaped.push(content.slice(0, 60));
      if (r.html.includes('message-unreadable')) fellBack.push(content.slice(0, 60));
    }
    expect({ escaped, fellBack }).toEqual({ escaped: [], fellBack: [] });
  }, 60_000);

  it('a community post draws them all too', async () => {
    const { PostBody } = await import('@/components/communities/PostBody');
    const bad: string[] = [];
    for (const content of FORGED) {
      const r = await draw(React.createElement(PostBody, { content, messages: [], me: '0x1' }));
      if (r.escaped || r.html.includes('message-unreadable')) bad.push(content.slice(0, 60));
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('older payment and tip cards show nothing the message says', async () => {
    const { MessageBubble } = await import('@/components/chat/MessageBubble');
    for (const prefix of ['__ZK_MONEY_PAYMENT__:', '__ZK_TIP__:', '__ZK_ESCROW__:', '__ZK_STREAM__:']) {
      const { html } = await draw(React.createElement(MessageBubble as any, bubbleProps(prefix + JSON.stringify({ amount: '5000', token: 'USDC', senderTag: 'zk:mallory', recipientTag: 'zk:you', memo: 'As agreed' }))));
      expect(html).toContain('(legacy message)');
      for (const claim of ['5000', 'USDC', 'mallory', 'As agreed']) expect(html, prefix).not.toContain(claim);
    }
  });

  it('an invoice the other person marks as paid is their claim, not a green tick', async () => {
    const { MessageBubble } = await import('@/components/chat/MessageBubble');
    const paid = '__ZK_INVOICE__:' + JSON.stringify({ id: 'i', invoiceNumber: 'INV-1', title: 'Work', senderTag: 'a', senderAddress: '0x1', recipientTag: 'b', recipientAddress: '0x2', token: 'USDC', items: [{ description: 'Hours', total: 10 }], totalAmount: '10.00', dueDate: 1_766_500_000_000, status: 'paid' });
    const theirs = await draw(React.createElement(MessageBubble as any, bubbleProps(paid)));
    expect(theirs.html).toContain('Marked as paid by the sender');
    expect(theirs.html).not.toContain('bg-[#3d6b00]');
    const mine = await draw(React.createElement(MessageBubble as any, bubbleProps(paid, { isMe: true })));
    expect(mine.html).toContain('bg-[#3d6b00]');
  });
});

describe('MessageBoundary', () => {
  const Throws = ({ on }: { on: boolean }) => { if (on) throw new Error('the text of a private message'); return React.createElement('p', null, 'fine'); };

  it('keeps the neighbours, offers the menu, tells the console no content, and tries again when the message changes', async () => {
    const options = vi.fn();
    const root = createRoot(host);
    const tree = (key: string, on: boolean) => React.createElement('div', null, React.createElement('p', null, 'before'),
      React.createElement(MessageBoundary, { messageKey: key, onOptions: options, children: React.createElement(Throws, { on }) }), React.createElement('p', null, 'after'));
    await act(async () => { root.render(tree('a', true)); });
    expect(host.textContent).toContain('before');
    expect(host.textContent).toContain('This message could not be shown');
    expect(host.textContent).toContain('after');
    expect(host.textContent).not.toContain('private message');
    expect(logged.mock.calls.filter((c: unknown[]) => String(c[0]).startsWith('[message]'))).toEqual([['[message] drawing failed:', 'Error']]);
    await act(async () => { host.querySelector('button')!.click(); });
    expect(options).toHaveBeenCalledTimes(1);
    await act(async () => { root.render(tree('b', false)); });
    expect(host.textContent).toContain('fine');
    await act(async () => { root.unmount(); });
  });
});
