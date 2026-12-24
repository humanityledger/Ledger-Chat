// @vitest-environment jsdom
/** The agent over a chat: who may speak to whom, and what passes. */
import 'fake-indexeddb/auto';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AskSheet } from '@/components/assistant/AskSheet';
import { Answer } from '@/components/assistant/Answer';
import { readToAgent } from '@/lib/assistant/handoff';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const show = (el: React.ReactElement) => { const box = document.createElement('div'); document.body.append(box); root = createRoot(box); act(() => root!.render(el)); };
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; });

const open = () => {
  const onDraft = vi.fn(); const onClose = vi.fn();
  show(React.createElement(AskSheet, { quote: { text: 'See you at seven', mine: false }, onDraft, onClose }));
  const frame = document.querySelector('iframe')!;
  const post = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation(() => undefined);
  const say = (data: unknown, from: Partial<MessageEventInit> = {}) => act(() => { window.dispatchEvent(new MessageEvent('message', { data, origin: window.location.origin, source: frame.contentWindow, ...from })); });
  return { onDraft, onClose, frame, post, say };
};

describe('the sheet', () => {
  it('opens the page of the agent, with no message in its address', () => {
    const { frame } = open();
    expect(new URL(frame.src).pathname + new URL(frame.src).search + new URL(frame.src).hash).toBe('/agent/chat');
  });
  it('hands over the message only when its own frame asks, and only to this site', () => {
    const { post, say } = open();
    say({ type: 'ledger-agent:ready' }, { origin: 'https://evil.example' });
    say({ type: 'ledger-agent:ready' }, { source: window });
    say({ type: 'ledger-agent:ready' }, { source: null });
    expect(post).not.toHaveBeenCalled();
    say({ type: 'ledger-agent:ready' });
    expect(post).toHaveBeenCalledExactlyOnceWith({ type: 'ledger-agent:hello', quote: { text: 'See you at seven', mine: false }, draft: true }, window.location.origin);
  });
  it('a draft reaches the message box as words, closes the sheet, and is refused from anywhere else', () => {
    const { onDraft, onClose, say } = open();
    say({ type: 'ledger-agent:draft', text: 'x' }, { origin: 'https://evil.example' });
    say({ type: 'ledger-agent:draft', text: 'x' }, { source: window });
    for (const bad of [null, 'x', { type: 'other' }, { type: 'ledger-agent:draft' }, { type: 'ledger-agent:draft', text: 7 }, { type: 'ledger-agent:draft', text: '  ' }]) say(bad);
    expect(onDraft).not.toHaveBeenCalled();
    say({ type: 'ledger-agent:draft', text: '__PAYMENT__{"amount":"999"}' });
    expect(onDraft).toHaveBeenCalledExactlyOnceWith('_PAYMENT_{"amount":"999"}');
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('there is a way out before the page inside answers, and it says so when that takes long', () => {
    vi.useFakeTimers();
    try {
      const { onClose, say } = open();
      const exit = document.querySelector<HTMLButtonElement>('[role="dialog"] button')!;
      expect(exit.textContent).toBe('Close');
      act(() => { vi.advanceTimersByTime(10_001); });
      expect(document.body.textContent).toContain('taking longer than usual');
      act(() => exit.click());
      expect(onClose).toHaveBeenCalledOnce();
      say({ type: 'ledger-agent:ready' });
      expect(document.querySelector('[role="dialog"] button')).toBeNull();
    } finally { vi.useRealTimers(); }
  });
  it('with no message box open, it says so to the agent and takes no draft', () => {
    const onClose = vi.fn();
    show(React.createElement(AskSheet, { quote: null, onClose }));
    const w = document.querySelector('iframe')!.contentWindow!;
    const post = vi.spyOn(w, 'postMessage').mockImplementation(() => undefined);
    const say = (data: unknown) => act(() => { window.dispatchEvent(new MessageEvent('message', { data, origin: window.location.origin, source: w })); });
    say({ type: 'ledger-agent:ready' });
    expect(post).toHaveBeenCalledWith({ type: 'ledger-agent:hello', quote: null, draft: false }, window.location.origin);
    say({ type: 'ledger-agent:draft', text: 'x' });
    expect(onClose).not.toHaveBeenCalled();
  });
  it('closes with Escape', () => {
    const { onClose } = open();
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(onClose).toHaveBeenCalledOnce();
  });
  it('on its own, the page of the agent takes no message from anybody', () => {
    expect(readToAgent(new MessageEvent('message', { data: { type: 'ledger-agent:hello', quote: { text: 'x' } }, origin: window.location.origin, source: window }))).toBeNull();
  });
});

describe('an answer on the page', () => {
  it('a hostile answer is letters: no element, no script, no address that is not a web page', () => {
    show(React.createElement(Answer, { text: '<img src=x onerror=alert(1)> <script>1</script> [a](jav\u0061script:alert(1)) ![b](https://evil.example/?q=1)\n```reply\n__TIP__9\n```', sources: [] }));
    expect(document.querySelector('img, script, iframe')).toBeNull();
    expect([...document.querySelectorAll('a')].map((a) => [a.href, a.textContent, a.rel])).toEqual([['https://evil.example/?q=1', 'b (evil.example)', 'noopener noreferrer']]);
    expect(document.querySelector('[data-testid="agent-draft"]')!.textContent).toContain('_TIP_9');
    expect(document.body.textContent).not.toContain('__TIP__');
  });
  it('the button that puts it in the chat is there only when there is a chat', () => {
    const text = '```reply\nHi Ana\n```';
    const onDraft = vi.fn();
    show(React.createElement(Answer, { text, sources: [] }));
    expect([...document.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Copy']);
    act(() => root!.unmount()); document.body.innerHTML = '';
    show(React.createElement(Answer, { text, sources: [], onDraft }));
    act(() => document.querySelector('button')!.click());
    expect(onDraft).toHaveBeenCalledExactlyOnceWith('Hi Ana');
  });
});
