// @vitest-environment jsdom
/** The page's logic with its real store: what happens when the person leaves, erases or stops half way. Only the network is replaced. */
import 'fake-indexeddb/auto';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAgent, type Agent } from '@/components/assistant/useAgent';
import { monthOf } from '@/lib/assistant/budget';
import { CONSENT, DEFAULT_PREFS, eraseAll, listChats, loadKey, saveKey, savePrefs, spentIn } from '@/lib/assistant/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const KEY = 'sk-ant-api03-' + 'k'.repeat(40);
let root: Root | null = null;
let agent: Agent;
const Probe = () => { agent = useAgent(false); return null; };
const until = async (ok: () => boolean | Promise<boolean>) => { for (let i = 0; i < 200; i++) { if (await ok()) return; await act(async () => { await new Promise((r) => setTimeout(r, 5)); }); } throw new Error('it never happened'); };

/** An answer that the test writes word by word. */
let say: (e: object) => void; let hang: () => void; let calls: Array<{ url: string; body: { messages: Array<{ content: Array<{ type: string }> }> } | null }>;
const stub = (count = 3_000) => vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
  calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : null });
  if (url.includes('/v1/models')) return new Response('{"data":[]}');
  if (url.includes('count_tokens')) return new Response(JSON.stringify({ input_tokens: count }));
  return new Response(new ReadableStream<Uint8Array>({
    start(c) {
      say = (e) => c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(e)}\n\n`));
      hang = () => c.close();
      init.signal!.addEventListener('abort', () => { try { c.error(new DOMException('x', 'AbortError')); } catch { /* closed already */ } });
    },
  }));
});
const begin = () => { say({ type: 'message_start', message: { usage: { input_tokens: 1_000, output_tokens: 1 } } }); say({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }); };
const word = (text: string) => say({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } });
const finish = () => { say({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 100 } }); say({ type: 'message_stop' }); hang(); };

beforeEach(async () => {
  calls = []; stub(); await eraseAll();
  await saveKey(KEY); await savePrefs({ ...DEFAULT_PREFS, consent: CONSENT });
  root = createRoot(document.createElement('div'));
  await act(async () => { root!.render(React.createElement(Probe)); });
  await until(() => agent.phase === 'ready');
});
afterEach(async () => { await act(async () => root?.unmount()); vi.unstubAllGlobals(); });

const ask = async (text: string, more: object = {}) => {
  const n = calls.filter((c) => c.url.endsWith('/v1/messages')).length;
  act(() => { void agent.send({ text, ...more }); });
  await until(() => calls.filter((c) => c.url.endsWith('/v1/messages')).length > n);
};
const spent = () => spentIn(monthOf());

describe('the agent', () => {
  it('answers, keeps the conversation and counts exactly what it cost', async () => {
    await ask('Hello'); begin(); word('Hi'); finish();
    await until(() => agent.live === null && agent.chat.turns.length === 2);
    expect(agent.chat.turns[1]).toMatchObject({ role: 'assistant', text: 'Hi', ending: 'done', micro: 3_000 });
    expect([agent.spent, await spent()]).toEqual([3_000, 3_000]);
    expect((await listChats())[0].turns).toHaveLength(2);
  });
  it('a conversation deleted while the answer is being written does not come back, and what it cost is still counted', async () => {
    await ask('Secret question'); begin(); word('Sec');
    await until(() => agent.live?.text === 'Sec');
    await act(async () => { await agent.remove(agent.chat); });
    await until(async () => (await spent()) > 0);
    await act(async () => { await new Promise((r) => setTimeout(r, 60)); });
    expect(await listChats()).toEqual([]);
    expect([agent.chats.length, agent.chat.turns.length, agent.live, agent.halt]).toEqual([0, 0, null, null]);
    expect(await spent()).toBeGreaterThanOrEqual(2_000);
  });
  it('erasing everything in the middle of an answer leaves no words and no key', async () => {
    await ask('Secret question'); begin(); word('Sec');
    await until(() => agent.live?.text === 'Sec');
    await act(async () => { await agent.erase(); await new Promise((r) => setTimeout(r, 60)); });
    expect([await listChats(), await loadKey(), agent.phase]).toEqual([[], null, 'setup']);
  });
  it('going to another conversation keeps the words so far in the first one, and does not jump back to it', async () => {
    await ask('First'); begin(); word('Half');
    await until(() => agent.live?.text === 'Half');
    const first = agent.chat.id;
    act(() => agent.fresh());
    const second = agent.chat.id;
    await until(async () => (await listChats())[0]?.turns.length === 2);
    expect(agent.chat.id).toBe(second);
    expect((await listChats())[0]).toMatchObject({ id: first, turns: [{ text: 'First' }, { text: 'Half', ending: 'stopped' }] });
    // The new conversation works at once.
    await ask('Second'); begin(); word('Ok'); finish();
    await until(() => agent.chat.turns.length === 2);
    expect(agent.chat).toMatchObject({ id: second, turns: [{ text: 'Second' }, { text: 'Ok' }] });
  });
  it('what the question cost is noted as soon as Anthropic counts it, in case the page is closed before the end', async () => {
    await ask('Hello'); begin(); word('H');
    await until(() => agent.live?.text === 'H');
    await until(async () => (await spent()) === 2_000);
    finish();
    await until(async () => (await spent()) === 3_000);
  });
  it('two presses of Send ask once', async () => {
    act(() => { void agent.send({ text: 'a' }); void agent.send({ text: 'a' }); });
    await until(() => calls.some((c) => c.url.endsWith('/v1/messages')));
    await act(async () => { await new Promise((r) => setTimeout(r, 40)); });
    expect(calls.filter((c) => c.url.endsWith('/v1/messages'))).toHaveLength(1);
    begin(); word('b'); finish();
    await until(() => agent.live === null && agent.chat.turns.length === 2);
  });
  it('after a line that drops, trying again replaces the half answer', async () => {
    await ask('Hello'); begin(); word('Hal'); hang();
    await until(() => agent.halt !== null);
    expect(agent.chat.turns[1]).toMatchObject({ ending: 'broken', text: 'Hal' });
    act(() => { void agent.again(); });
    await until(() => calls.filter((c) => c.url.endsWith('/v1/messages')).length === 2);
    begin(); word('Whole'); finish();
    await until(() => agent.chat.turns[1]?.role === 'assistant' && (agent.chat.turns[1] as { text: string }).text === 'Whole');
    expect(agent.chat.turns).toHaveLength(2);
  });
  it('a document is counted once by Anthropic, and a dear one waits for a yes', async () => {
    stub(200_000);
    const pdf = { kind: 'pdf' as const, name: 'a.pdf', mime: 'application/pdf', bytes: new Uint8Array([37, 80, 68, 70]), tokens: 2_000 };
    act(() => { void agent.send({ text: 'What is it?', files: [pdf] }); });
    await until(() => agent.halt?.kind === 'cost');
    expect(agent.halt).toEqual({ kind: 'cost', micro: 400_000 });
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(['/v1/messages/count_tokens']);
    act(() => { void agent.again(true); });
    await until(() => calls.length === 2);
    expect(calls[1].url).toMatch(/\/v1\/messages$/);
    expect(calls[1].body!.messages[0].content[0].type).toBe('document');
    begin(); word('A contract'); finish();
    await until(() => agent.chat.turns.length === 2);
  });
  it('past the limit nothing leaves', async () => {
    const { addSpend } = await import('@/lib/assistant/store');
    await addSpend(monthOf(), 4_999_999);
    act(() => { void agent.send({ text: 'Hello' }); });
    await until(() => agent.halt?.kind === 'limit');
    expect([calls, agent.halt]).toEqual([[], { kind: 'limit', left: 1 }]);
    act(() => agent.setPrefs({ cap: 10_000_000 }));
    expect(agent.halt).toBeNull();
  });
});
