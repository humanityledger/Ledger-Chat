/** The agent inside the app: its policy, its switch, and that it leaves with everything else. */
import 'fake-indexeddb/auto';
import { NextRequest } from 'next/server';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AGENT_CHAT_PATH } from '@/lib/assistant/config';
import { loadKey, saveKey } from '@/lib/assistant/store';

const get = async (path: string) => { const { middleware } = await import('@/middleware'); return middleware(new NextRequest(`https://ledgerchat.org${path}`)); };
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

describe('the page of the agent', () => {
  it('has its own policy, and no other page gets it', async () => {
    const own = (await get(AGENT_CHAT_PATH)).headers;
    expect(own.get('content-security-policy')).toMatch(/connect-src https:\/\/api\.anthropic\.com;/);
    expect(own.get('x-frame-options')).toBe('SAMEORIGIN');
    for (const p of ['/chat', '/lab', '/agent/chat/x', '/agent']) {
      const h = (await get(p)).headers;
      expect(h.get('content-security-policy') ?? '', p).not.toContain("default-src 'none'");
      expect(h.get('x-frame-options'), p).not.toBe('SAMEORIGIN');
    }
  });
  it('needs no session: it has nothing of ours to protect', async () => {
    const r = await get(AGENT_CHAT_PATH);
    expect([r.status, r.headers.get('location')]).toEqual([200, null]);
  });
  it('is a 404 until the build turns it on', async () => {
    vi.resetModules(); vi.stubEnv('NEXT_PUBLIC_AGENT_CHAT', '');
    const off = await import('@/app/agent/chat/page');
    expect(() => off.default()).toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    vi.resetModules(); vi.stubEnv('NEXT_PUBLIC_AGENT_CHAT', '1'); vi.stubGlobal('React', React); // the page's JSX is compiled by Next
    const on = await import('@/app/agent/chat/page');
    expect(() => on.default()).not.toThrow();
  });
  it('erasing the device erases the Anthropic key too', async () => {
    await saveKey('sk-ant-api03-' + 'x'.repeat(40));
    const { wipeLocalChatData } = await import('@/lib/settings/localWipe');
    await wipeLocalChatData('0x' + '1'.repeat(40));
    expect(await loadKey()).toBeNull();
  }, 20_000);
});
