// @vitest-environment jsdom
/** Reporting an answer of Ledger Chat Agent: the words go to Support in this tab, the person sees them, and only then can send them. */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepForReport, MAX_REPORTED, REPORT_PATH, takeForReport } from '@/lib/assistant/report';
import { BODY_MAX } from '@/lib/support/policy';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let search = '';
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(search), useRouter: () => ({ push() {}, replace() {}, back() {} }), usePathname: () => '/support' }));
const sent: Array<{ url: string; init?: RequestInit }> = [];
beforeEach(() => {
  sessionStorage.clear(); sent.length = 0; search = REPORT_PATH.split('?')[1];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => { sent.push({ url, init }); return new Response(JSON.stringify({ tickets: [] })); });
});
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });

const open = async () => {
  const { SupportCenter } = await import('@/components/support/SupportCenter');
  const box = document.body.appendChild(document.createElement('div'));
  const root = createRoot(box);
  await act(async () => { root.render(React.createElement(React.StrictMode, null, React.createElement(SupportCenter))); });
  return { root, subject: () => box.querySelector('input')!.value, body: () => box.querySelector('textarea')!.value };
};

describe('report an answer', () => {
  it('keeps the words once, cut to leave room for the person', () => {
    keepForReport(` ${'a'.repeat(9_000)} `);
    expect(takeForReport()).toHaveLength(MAX_REPORTED);
    expect(takeForReport()).toBe('');
    expect(MAX_REPORTED).toBeLessThan(BODY_MAX - 500);
  });
  it('opens the form with the answer in it, and sends nothing by itself', async () => {
    keepForReport('Something horrible');
    const { root, subject, body } = await open();
    expect(subject()).toBe('An answer from Ledger Chat Agent');
    expect(body()).toContain('What Ledger Chat Agent answered:\nSomething horrible');
    expect(sent.filter((x) => x.init?.method === 'POST')).toEqual([]);
    await act(async () => root.unmount());
  });
  it('a link somebody else sends cannot write in the form', async () => {
    search = 'category=abuse&from=agent&body=evil&subject=evil';
    const { root, subject, body } = await open();
    expect([subject(), body()]).toEqual(['An answer from Ledger Chat Agent', '']);
    await act(async () => root.unmount());
  });
  it('every answer has the button, and the page of the agent still talks to nobody but Anthropic', () => {
    const chat = readFileSync('components/assistant/AgentChat.tsx', 'utf8');
    expect(chat).toMatch(/turn\.text && <a [^>]*href=\{REPORT_PATH\} target="_top" onClick=\{\(\) => keepForReport\(plain\(turn\.text\)\)\}/);
    expect(chat).not.toMatch(/\/api\//);
  });
});
