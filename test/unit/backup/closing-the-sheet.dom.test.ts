// @vitest-environment jsdom
/** Sealing the copy takes seconds since 26 Dec 2026 (Argon2id): closing the sheet meanwhile must mean "no". */
import { createElement } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let finish: (v: unknown) => void = () => {};
const slow = () => new Promise((ok) => { finish = ok; });
const restore = vi.fn(async () => ({ messages: 1, conversations: 1 }));
vi.mock('@/lib/backup/encrypted-archive', async (real) => ({ ...(await real<object>()), sealArchive: () => slow(), openArchive: () => slow() }));
vi.mock('@/lib/chat/indexeddb', () => ({ snapshotChatHistory: async () => ({ messages: [{ id: 'm', conversationId: 'dm-0xb', content: 'hola', sentAtNs: 1 }], conversations: [] }), restoreChatHistory: () => restore() }));
vi.mock('@/lib/i18n/client', () => ({ useT: () => (s: string) => s }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const saved = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
const type = (el: HTMLInputElement, v: string) => act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r)); });

describe('closing the sheet while it works', () => {
  let host: HTMLElement;
  beforeEach(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; host = document.body.appendChild(document.createElement('div')); saved.mockClear(); restore.mockClear(); URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {}; });
  afterEach(() => { host.remove(); });

  const open = async (mode: 'export' | 'restore') => {
    const { HistoryBackupSheet } = await import('@/components/chat/settings/HistoryBackupSheet');
    const onClose = vi.fn(), root = createRoot(host);
    await act(async () => root.render(createElement(HistoryBackupSheet, { onClose, account: '0xa', initialMode: mode })));
    if (mode === 'restore') {
      const file = host.querySelector<HTMLInputElement>('input[type=file]')!;
      Object.defineProperty(file, 'files', { value: [Object.assign(new File(['{}'], 'x.lcarchive'), { text: async () => '{}' })] });
      await act(async () => { file.dispatchEvent(new Event('change', { bubbles: true })); });
    }
    for (const el of host.querySelectorAll<HTMLInputElement>('input[type=password]')) await type(el, 'una frase bastante larga');
    const button = host.querySelector<HTMLButtonElement>('.ld-btn--primary')!;
    expect(button.disabled).toBe(false);
    await act(async () => { button.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await settle();
    return { onClose, root };
  };

  it('left open: the copy is saved, and the sheet closes', async () => {
    const { onClose, root } = await open('export');
    finish({}); await settle();
    expect(saved).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
  });
  it('closed: no file is saved, and whatever is open by then is not closed', async () => {
    const { onClose, root } = await open('export');
    await act(async () => root.unmount());
    finish({}); await settle();
    expect(saved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
  it('closed while it opens a copy: nothing is restored', async () => {
    const kept = await open('restore');
    finish({}); await settle();
    expect(restore).toHaveBeenCalledTimes(1);
    await act(async () => kept.root.unmount());
    const { onClose, root } = await open('restore');
    await act(async () => root.unmount());
    finish({}); await settle();
    expect(restore).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});
