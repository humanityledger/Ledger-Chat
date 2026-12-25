// @vitest-environment jsdom
/**
 * The list of chats in the reader's language. Until 25 Dec 2026 the last line of a chat said «Voice message» or «Photo» to
 * everybody, the notices of the phone too, and a screen reader said «End-to-end encrypted, Read» in every row of every language.
 */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { readDictionary } from '@/lib/i18n/fragments';
import { PREVIEW_LABELS, PREVIEW_PATTERNS, previewWords, statusWords } from '@/lib/i18n/preview';
import { sendStatusLabel } from '@/lib/chat/optimistic-send';

const es = readDictionary('es');
const t = ((k: string, v?: Record<string, string>) => (es[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => String(v?.[n] ?? ''))) as never;
vi.mock('@/lib/i18n/client', () => ({ useT: () => t }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('what stands in the place of a message', () => {
  it.each(['es', 'de', 'ru', 'zh'] as const)('%s: every one has its words', (l) => {
    const d = readDictionary(l);
    const states = ['sending', 'scheduled', 'sent', 'delivered', 'read'].map((s) => statusWords(sendStatusLabel(s), ((k: string) => k) as never));
    expect([...PREVIEW_LABELS, ...PREVIEW_PATTERNS.map(([, k]) => k), ...states, 'End-to-end encrypted'].filter((k) => !d[k])).toEqual([]);
  });
  it('is translated, and what a person wrote is not', () => {
    expect(['Voice message', 'Photo', 'Article: Photo', 'Disappearing: Voice message'].map((s) => previewWords(s, t))).toEqual(['Mensaje de voz', 'Foto', 'Artículo: Foto', 'Temporal: Mensaje de voz']);
    expect(['Photo of the house', 'Voice message?', 'hola', ''].map((s) => previewWords(s, t))).toEqual(['Photo of the house', 'Voice message?', 'hola', '']);
  });
  it('where the message itself is at hand, a person who wrote one of those words reads it as written', () => {
    expect([previewWords('Photo', t, 'Photo'), previewWords('Photo', t, '__ATTACHMENT__::…')]).toEqual(['Photo', 'Foto']);
  });
  it('the words formatMessagePreview can write are all on the list', () => {
    const src = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    const fn = src.slice(src.indexOf('export const formatMessagePreview'), src.indexOf('export const parseMessageText'));
    const said = [...fn.matchAll(/(?:return|\?|:) '([A-Z][^']*)'/g)].map((m) => m[1]!);
    expect(said.length).toBeGreaterThan(20);
    expect(said.filter((s) => !PREVIEW_LABELS.includes(s))).toEqual([]);
  });
  it('the row of a chat says its lock and its state in the language', async () => {
    const { RowLock, RowTicks } = await import('@/components/chat/ChatRowMeta');
    const box = document.createElement('div'); const root = createRoot(box);
    await act(async () => root.render(React.createElement('p', null, React.createElement(RowLock), React.createElement(RowTicks, { status: 'read', readReceipts: true }))));
    expect([...box.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'))).toEqual(['Cifrado de extremo a extremo', 'Leído']);
    await act(async () => root.unmount());
  });
});
