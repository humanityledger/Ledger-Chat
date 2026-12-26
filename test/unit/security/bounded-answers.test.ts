/** Text that somebody else writes costs a time that has a limit (26 Dec 2026). The page of a link: html-head.test.ts. The answer of a push service: push/deliver.test.ts. */
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { previewText } from '@/lib/push/previewText';

vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: async () => ({ walletAddress: `0x${'a'.repeat(40)}` }) }));
vi.mock('@/lib/ops/counters', () => ({ bumpCounter: async () => {} }));
import { POST as report } from '@/app/api/chat/delivery-report/route';

const fastest = async (run: () => unknown) => { let best = Infinity; for (let i = 0; i < 3; i++) { const t = performance.now(); await run(); best = Math.min(best, performance.now() - t); } return best; };
afterEach(() => { vi.restoreAllMocks(); });

describe('text of others', () => {
  it('the notice of a message: its start, without the mark of a reply', () => {
    expect(previewText('__REPLY__abc::Hello')).toBe('Hello');
    expect(previewText('Hello')).toBe('Hello');
    expect(previewText('x'.repeat(5_000))).toHaveLength(100);
  });
  it.each(['_'.repeat(500_000), '__A__'.repeat(100_000), `__${'A'.repeat(400_000)}`, `__A__${'x'.repeat(400_000)}`])('and it does not depend on how long the message is', async (text) => {
    expect(await fastest(() => previewText(text))).toBeLessThan(50);
  });
  it('a report of a delivery problem, as long as it may be', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const body = JSON.stringify({ kind: 'send_failed', error: 'Some(Cursor {'.repeat(4_800) });
    const ms = await fastest(async () => expect((await report(new NextRequest('http://localhost/api/chat/delivery-report', { method: 'POST', body, headers: { 'content-type': 'application/json' } }))).status).toBe(204));
    expect(ms).toBeLessThan(50);
  });
});
