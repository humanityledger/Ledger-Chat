// @vitest-environment jsdom
/**
 * Linking a computer is one flow on the phone (24 Dec 2026, the operator, iPhone):
 *   - the approval waited behind Settings, where the code had just been scanned (z 600 under z 1000);
 *   - the first computer ever linked was not listened to until the chat happened to redraw;
 *   - the earlier messages needed a second yes in a notice that was easy to close: every chat opened empty.
 * The real components run; only the network, the camera and the passkey are played.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

vi.mock('wagmi', () => ({
  useAccount: () => ({ address: undefined, isConnected: false, connector: undefined }),
  useSignMessage: () => ({ signMessageAsync: vi.fn() }),
  useSignTypedData: () => ({ signTypedDataAsync: vi.fn() }),
}));
vi.mock('@/lib/wallet/walletWindow', () => ({ useWalletWindow: () => ({ open: vi.fn() }) }));
vi.mock('@/lib/g8/passkeyAccount', () => ({
  isPasskeySession: () => true,
  signWithPasskey: async () => '0xabc123',
  signTypedDataWithPasskey: async () => '0xabc123',
}));
vi.mock('@/hooks/useSecureCamera', () => ({ useSecureCamera: () => ({ videoRef: { current: null }, canvasRef: { current: null }, error: 'none', startCamera: async () => {}, stopCamera: () => {} }) }));
vi.mock('@/lib/scan/parseScanPayload', () => ({ parseScanPayload: () => ({ type: 'session' }) }));
vi.mock('jsqr', () => ({ default: () => ({ data: 'code' }) }));
const link = vi.hoisted(() => ({ onLink: () => {} }));
vi.mock('@/lib/scan/sessionHandshake', () => ({
  previewLink: async () => ({ ok: true, label: 'Chrome on Windows', expiresAt: null }),
  completeSessionHandshake: async () => { link.onLink(); return { ok: true, deviceId: DEV }; },
}));

import { LinkedDeviceApprover } from '@/components/link/LinkedDeviceApprover';
import { LinkComputerScanner } from '@/components/link/LinkComputerScanner';
import { HistoryRequestSheet } from '@/components/link/HistoryRequestSheet';
import { addPeer, newChannelKey, open as unseal, seal } from '@/lib/link/channel';
import { historyConsent } from '@/lib/sync/history-consent';
import { HISTORY_REQUEST_EVENT } from '@/lib/sync/history-relay-runtime';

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
  localStorage.clear(); pending = []; posted = [];
  vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
    if (init?.method === 'POST') { posted.push(JSON.parse(String(init.body))); pending = []; return new Response('{"ok":true}'); }
    return new Response(JSON.stringify(String(u).includes('pending') ? { requests: pending } : {}));
  });
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

const ask = async () => { pending = [{ id: 'req1', deviceId: DEV, deviceLabel: 'Chrome on Windows', kind: 'xmtp', createdAt: Date.now(), ...(await seal(KEY, `req|${DEV}|xmtp`, { kind: 'xmtp', message: TEXT })) }]; };
const linkIt = () => addPeer(DEV, { key: KEY, label: 'Chrome on Windows', linkedAt: Date.now() });

describe('the approval', () => {
  it('starts with the first computer linked, over Settings, and the choice about earlier messages is kept for that computer only', async () => {
    await act(async () => root.render(React.createElement(LinkedDeviceApprover, { wallet: ME })));
    await ask();
    await wait(100);
    expect(text()).not.toContain('Turn on chats'); // no computer linked yet
    await act(async () => linkIt()); // nothing else redraws the chat
    await until(() => text().includes('Turn on chats on your computer'));
    const sheet = document.querySelector('[data-testid="link-approve"]') as HTMLElement;
    expect(host.contains(sheet)).toBe(false); // on the page itself, so no layer of the chat can cover it
    expect(sheet.className).toContain('z-[2000]');
    expect(document.querySelector('[data-testid="link-send-history"] [role="switch"]')?.getAttribute('aria-checked')).toBe('true');
    expect(historyConsent(ME, INST)).toBeNull(); // nothing before Face ID
    await click(button('Approve with Face ID'));
    await until(() => posted.length === 1 && !text().includes('Turn on chats'));
    expect(posted[0].action).toBe('answer');
    expect(await unseal(KEY, 'ans|req1|xmtp', posted[0].ciphertext, posted[0].iv)).toEqual({ signature: '0xabc123' });
    expect(historyConsent(ME, INST)).toBe(true);
    expect(historyConsent(ME, 'd'.repeat(64))).toBeNull();
    expect(historyConsent('0x' + 'b'.repeat(40), INST)).toBeNull();
    expect(historyConsent(ME, INST, Date.now() + 25 * 3600_000)).toBeNull();
  });

  it('turned off is a no, and declining keeps nothing', async () => {
    linkIt(); await ask();
    await act(async () => root.render(React.createElement(LinkedDeviceApprover, { wallet: ME })));
    await until(() => text().includes('Turn on chats'));
    await click(document.querySelector('[data-testid="link-send-history"] [role="switch"]') as HTMLElement);
    await click(button('Approve with Face ID'));
    await until(() => posted.length === 1);
    expect(historyConsent(ME, INST)).toBe(false);
    localStorage.removeItem('hl.devhist.consent.v1');
    await ask(); (pending[0] as any).id = 'req2';
    await until(() => text().includes('Turn on chats'));
    await click(button('Decline'));
    expect(posted[1]).toMatchObject({ action: 'decline', id: 'req2' });
    expect(historyConsent(ME, INST)).toBeNull();
  });
});

describe('the scanner', () => {
  const scan = async () => {
    vi.stubGlobal('Image', class { onload: () => void = () => {}; naturalWidth = 1; naturalHeight = 1; set src(_: string) { setTimeout(() => this.onload(), 0); } });
    URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {};
    HTMLCanvasElement.prototype.getContext = (() => ({ drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) })) as any;
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'q.png')], configurable: true });
    Object.defineProperty(input, 'value', { value: '', writable: true, configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    await until(() => !!button('Link this computer'));
    await click(button('Link this computer'));
  };

  it('stays for the last step, the question comes up over it, and it says when it is done', async () => {
    const onClose = vi.fn();
    link.onLink = linkIt;
    await act(async () => root.render(React.createElement(React.Fragment, null,
      React.createElement(LinkedDeviceApprover, { wallet: ME }), React.createElement(LinkComputerScanner, { isOpen: true, onClose, address: ME }))));
    await scan();
    await until(() => text().includes('One step left'));
    await wait(1_800);
    expect(onClose).not.toHaveBeenCalled(); // it used to close after 1.6 s
    await ask();
    await until(() => !!document.querySelector('[data-testid="link-approve"]'));
    await click(button('Approve with Face ID'));
    await until(() => text().includes('Keep Ledger Chat open on this phone'));
    await until(() => onClose.mock.calls.length > 0);
  }, 20_000);

  it('where nobody can approve (the sign-in page) it closes as before', async () => {
    const onClose = vi.fn();
    link.onLink = linkIt;
    await act(async () => root.render(React.createElement(LinkComputerScanner, { isOpen: true, onClose, address: ME })));
    await scan();
    expect(text()).not.toContain('One step left');
    await until(() => onClose.mock.calls.length > 0);
  }, 20_000);
});

describe('any other device that asks for the history', () => {
  it('is asked about in a sheet over everything; only Send is a yes', async () => {
    await act(async () => root.render(React.createElement(HistoryRequestSheet)));
    const respond = vi.fn(), second = vi.fn();
    await act(async () => {
      for (const [inst, r] of [[INST, respond], ['d'.repeat(64), second]] as const) window.dispatchEvent(new CustomEvent(HISTORY_REQUEST_EVENT, { detail: { inst, at: 1, respond: r } }));
    });
    expect((document.querySelector('[data-testid="history-request"]') as HTMLElement).className).toContain('z-[2000]');
    expect(respond).not.toHaveBeenCalled();
    await click(button("Don't send"));
    expect(respond).toHaveBeenCalledWith(false);
    await click(button('Send'));
    expect(second).toHaveBeenCalledWith(true);
    expect(document.querySelector('[data-testid="history-request"]')).toBeNull();
  });
});
