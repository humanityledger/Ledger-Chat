/**
 * What is on the screen while the chat arrives (26 Dec 2026): the list of chats in still blocks, already in the server's HTML, and nothing of
 * the person, because it is also what stands before the PIN.
 */
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let at = '/chat';
vi.mock('next/navigation', () => ({ usePathname: () => at, useRouter: () => ({ push() {} }), useSearchParams: () => new URLSearchParams() }));
Object.assign(globalThis, { React });
const read = (p: string) => readFileSync(p, 'utf8');
const words = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, '|').split('|').map((s) => s.trim()).filter(Boolean);

describe('the still list', () => {
  it('is in the HTML of the server, where there was an empty page', async () => {
    const { ChatKeepAlive } = await import('@/components/chat/surface/ChatKeepAlive');
    const html = renderToString(React.createElement(ChatKeepAlive));
    expect(html).toContain('data-testid="chat-still"');
    expect(html.match(/min-h-\[72px\]/g)).toHaveLength(8);
    try { for (const p of ['/', '/connect', '/wallet', '/docs/overview', '/chats']) { at = p; expect(renderToString(React.createElement(ChatKeepAlive)), p).toBe(''); } } finally { at = '/chat'; }
  });
  it('covers the whole screen before the PIN, with nothing under it', async () => {
    const { TuringShieldGate } = await import('@/components/auth/TuringShieldGate');
    const gate = renderToString(React.createElement(TuringShieldGate, null, 'A NAME')).replace(/<link[^>]*>/g, '');
    expect(gate).toMatch(/^<div class="fixed inset-0 z-\[99999\] flex bg-white"><div class="[^"]* bg-white" data-testid="chat-opening">/);
    expect(gate).not.toContain('A NAME');
  });
  it('says nothing in its attributes either', async () => {
    const { ChatOpening } = await import('@/components/layout/ChatOpening');
    const html = renderToString(React.createElement(ChatOpening)).replace(/<link[^>]*>/g, '');
    expect([...new Set([...html.matchAll(/ ([a-z-]+)="/g)].map((m) => m[1]))].sort()).toEqual(['alt', 'aria-hidden', 'aria-label', 'class', 'data-testid', 'decoding', 'draggable', 'height', 'role', 'src', 'style', 'width']);
  });
  it('leaves the notice of a slow start on the screen, also with the phone on its side', () => {
    expect(read('components/layout/BootWait.tsx')).toContain('className="absolute inset-x-0 bottom-[max(24px,env(safe-area-inset-bottom))]');
    expect(read('components/chat/surface/ChatSurface.tsx')).not.toContain('min-h-[400px]');
  });
  it('knows nothing of the person: the only words are the ones of the app', async () => {
    const { ChatOpening } = await import('@/components/layout/ChatOpening');
    expect(words(renderToString(React.createElement(ChatOpening)))).toEqual(['Opening Ledger Chat', 'Chats', 'Ledger Chat']);
    // And it could not know: it reads no store, no cookie, no account, and takes only the sentence for a screen reader.
    const source = read('components/layout/ChatOpening.tsx');
    expect(source).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.|window\.|fetch\(|useAccount|useSystemAccount|useEffect|useState|store/i);
    expect(source.match(/^import .*$/gm)).toEqual(["import { BootMark } from '@/components/layout/BootMark';", "import { useT } from '@/lib/i18n/client';"]);
    expect(source).toContain('export function ChatListStill() {');
    expect(source).toContain("export function ChatOpening({ label = 'Opening Ledger Chat' }: { label?: string }) {");
  });
  it('is read once, as one sentence, and its blocks are not read', async () => {
    const { ChatOpening } = await import('@/components/layout/ChatOpening');
    const html = renderToString(React.createElement(ChatOpening, { label: 'Loading your account' }));
    expect(html.match(/<div role="status" class="sr-only">Loading your account<\/div>/g)).toHaveLength(1);
    expect(html).toMatch(/<div aria-hidden="true" data-testid="chat-still"/);
    expect(html).toMatch(/class="hl-opening-out[^"]*" aria-hidden="true"/);
  });
  it('has no movement (NORMA §5)', () => { expect(read('components/layout/ChatOpening.tsx')).not.toMatch(/animate-|animation|transition|shimmer"/); });
  it('stands where the real one stands: the same columns, header and rows', () => {
    const still = read('components/layout/ChatOpening.tsx'), chat = read('components/terminal/LedgerChatV2.tsx'), row = read('components/chat/list/ChatListRow.tsx'), section = read('components/chat/list/ChatListChrome.tsx');
    for (const same of ['min-[900px]:flex-none min-[900px]:w-[calc(50vw-76px)] lg:w-96 flex-col border-r border-black/[0.06] bg-transparent shrink-0 h-full overflow-hidden', 'hidden md:flex w-[76px] shrink-0 flex-col items-center gap-1.5 py-5', 'px-4 py-3 md:px-5 md:pt-5 md:pb-3 flex flex-col gap-3 md:gap-4']) {
      expect(chat, 'the real list has moved: move the still one with it').toContain(same);
      expect(still).toContain(same);
    }
    expect(row).toContain('px-4 min-h-[72px] py-3'); expect(section).toContain('px-4 md:px-3 pt-3');
    for (const same of ['px-4 min-h-[72px] py-3', 'px-4 md:px-3 pt-3']) expect(still).toContain(same);
  });
});

describe('who sees it', () => {
  it('somebody who is signed in; the others see the mark, on their way to the sign-in', () => {
    expect(read('app/layout.tsx')).toContain("const signedIn = (await cookies()).has('hl_session');");
    expect(read('app/layout.tsx')).toContain("data-signed-in={signedIn ? '' : undefined}>");
    const css = read('app/globals.css');
    for (const rule of ['.hl-opening-in { display: none; }', '.hl-opening-out { display: grid; }', 'html[data-signed-in] .hl-opening-in { display: flex; }', 'html[data-signed-in] .hl-opening-out { display: none; }']) expect(css).toContain(rule);
  });
});
