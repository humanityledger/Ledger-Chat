// @vitest-environment jsdom
/** The phone and the computers linked to it: a question on the screen for what it knows, and no question and no signature for the rest. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

const signed = vi.hoisted(() => [] as unknown[]);
vi.mock('wagmi', () => ({
  useAccount: () => ({ address: undefined, isConnected: false, connector: undefined }),
  useSignMessage: () => ({ signMessageAsync: vi.fn() }),
  useSignTypedData: () => ({ signTypedDataAsync: vi.fn() }),
}));
vi.mock('@/lib/wallet/walletWindow', () => ({ useWalletWindow: () => ({ open: vi.fn() }) }));
vi.mock('@/lib/g8/passkeyAccount', () => ({
  isPasskeySession: () => true,
  signWithPasskey: async (_: string, m: string) => { signed.push(m); return '0xabc123'; },
  signTypedDataWithPasskey: async (_: string, m: unknown) => { signed.push(m); return '0xabc123'; },
}));

import { LinkedDeviceApprover } from '@/components/link/LinkedDeviceApprover';
import { setCurrent } from '@/lib/same-person/service';
import { walletTypedData } from '@/lib/aztec/wallet/config';
import { addPeer, newChannelKey, seal } from '@/lib/link/channel';

const ME = '0x' + 'a'.repeat(40);
const DEV = 'dev_' + '1'.repeat(24);
const INST = 'c'.repeat(64);
const KEY = newChannelKey();
const TEXT = `XMTP : Authenticate to inbox\n\nInbox ID: ${'9'.repeat(64)}\nCurrent time: 2026-12-24T05:10:00Z\n\n- Grant messaging access to app\n (ID: ${INST})\n\nFor more info: https://xmtp.org/signatures`;

let root: Root, host: HTMLElement;
let pending: unknown[] = [];
let posted: Array<Record<string, string>> = [];
const text = () => document.body.textContent || '';
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement;
const wait = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const until = async (ok: () => boolean, ms = 6_000) => { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) throw new Error('never: ' + text().slice(0, 300)); await wait(40); } };
const click = async (b: HTMLElement) => { await act(async () => { b.click(); }); await wait(); };

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear(); pending = []; posted = []; signed.length = 0;
  vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
    if (init?.method === 'POST') { posted.push(JSON.parse(String(init.body))); pending = []; return new Response('{"ok":true}'); }
    return new Response(JSON.stringify(String(u).includes('pending') ? { requests: pending } : {}));
  });
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });


const ask = async (payload: { kind: string; [k: string]: unknown }) => {
  addPeer(DEV, { key: KEY, label: 'Chrome on Windows', linkedAt: Date.now() });
  pending = [{ id: 'req1', deviceId: DEV, deviceLabel: 'Chrome on Windows', kind: payload.kind, createdAt: Date.now(), ...(await seal(KEY, `req|${DEV}|${payload.kind}`, payload)) }];
  await act(async () => root.render(React.createElement(LinkedDeviceApprover, { wallet: ME })));
};
const sheet = () => document.querySelector('[data-testid="link-approve"]');
const approve = async () => { await until(() => !!sheet()); await click(button('Approve with Face ID')); await until(() => posted.length === 1); };

describe('what a linked computer can ask for', () => {
  it('its chats: signed as it came, and the earlier messages are asked about', async () => {
    await ask({ kind: 'xmtp', message: TEXT });
    await until(() => !!sheet());
    expect(text()).toContain('Turn on chats on your computer');
    expect(document.querySelector('[data-testid="link-send-history"]')).not.toBeNull();
    await approve();
    expect(signed).toEqual([TEXT]);
    expect(posted[0].action).toBe('answer');
  });
  it('to take other devices out: it says that, how many, and nothing about turning chats on', async () => {
    const message = TEXT.replace(/- Grant[\s\S]*?\)/, [1, 2].map((n) => `- Revoke messaging access from app\n  (ID: ${String(n).repeat(64)})`).join('\n'));
    await ask({ kind: 'xmtp', message });
    await until(() => !!sheet());
    expect(sheet()?.textContent).toMatch(/Sign other devices out of your chats.*How many: 2\./);
    expect(text()).not.toContain('Turn on chats');
    expect(document.querySelector('[data-testid="link-send-history"]')).toBeNull();
    await approve();
    expect(signed).toEqual([message]);
  });
  it('and says so when this phone is one of them', async () => {
    setCurrent({ inboxId: '9'.repeat(64), installationId: INST }, ME);
    await ask({ kind: 'xmtp', message: TEXT.replace('- Grant messaging access to app', '- Revoke messaging access from app') });
    await until(() => !!sheet());
    expect(sheet()?.textContent).toContain('This phone is one of them: its chats would close.');
    setCurrent(null, '');
  });
  it('a second question waits for the first one to be answered, also when both looks come back together', async () => {
    addPeer(DEV, { key: KEY, label: 'Chrome on Windows', linkedAt: Date.now() });
    const one = async (id: string, payload: { kind: string; [k: string]: unknown }) => ({ id, deviceId: DEV, deviceLabel: 'Chrome on Windows', kind: payload.kind, createdAt: Date.now(), ...(await seal(KEY, `req|${DEV}|${payload.kind}`, payload)) });
    const first = await one('r1', { kind: 'xmtp', message: TEXT }), second = await one('r2', { kind: 'aztec', typedData: walletTypedData() });
    const answers: Array<(r: Response) => void> = [], left = () => [first, second].filter((q) => !posted.some((p) => p.id === q.id));
    vi.stubGlobal('fetch', async (_: string, init?: RequestInit) => init?.method === 'POST' ? (posted.push(JSON.parse(String(init.body))), new Response('{"ok":true}'))
      : answers.length < 2 ? new Promise<Response>((r) => answers.push(r)) : new Response(JSON.stringify({ requests: left() })));
    await act(async () => root.render(React.createElement(LinkedDeviceApprover, { wallet: ME })));
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(answers).toHaveLength(2);
    await act(async () => { answers[0](new Response(JSON.stringify({ requests: [first] }))); answers[1](new Response(JSON.stringify({ requests: [second] }))); });
    await until(() => !!sheet()); await wait(100);
    const of = () => (text().includes('Turn on chats') ? 'r1' : 'r2'), shown = of();
    await click(button('Approve with Face ID'));
    await until(() => posted.length === 1);
    expect(posted[0]).toMatchObject({ action: 'answer', id: shown });
    await until(() => !!sheet()); // and the one that waited is asked about afterwards: it was not lost
    expect(of()).not.toBe(shown);
    await click(button('Approve with Face ID'));
    await until(() => posted.length === 2);
    expect(signed).toEqual(shown === 'r1' ? [TEXT, walletTypedData()] : [walletTypedData(), TEXT]);
  }, 20_000);
  it('the private wallet: this phone signs its own text', async () => {
    await ask({ kind: 'aztec', typedData: walletTypedData() });
    await approve();
    expect(signed).toHaveLength(1);
    expect(signed[0]).toBe(walletTypedData());
  });
  it.each([
    ['another text', { kind: 'xmtp', message: 'Another text' }],
    ['another structure', { kind: 'aztec', typedData: { ...walletTypedData(), primaryType: 'Other' } }],
  ])('%s: no question, no signature, and the computer hears no', async (_, payload) => {
    await ask(payload);
    await until(() => posted.length === 1);
    expect(posted[0]).toEqual({ action: 'decline', id: 'req1' });
    await wait(100);
    expect(sheet()).toBeNull();
    expect(signed).toEqual([]);
  });
});
