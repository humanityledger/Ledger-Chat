import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { feeJuiceGuidance } from '@/components/zk/PaymentProgress';

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

describe('swipe does not run an action by itself', () => {
  it('settles on the actions and waits for a tap', () => {
    const src = read('components/chat/SwipeableConversationRow.tsx');
    expect(src).not.toMatch(/Deep full-swipe triggers/);
    expect(src).not.toMatch(/handleAction\("archive"/);
    expect(src).not.toMatch(/handleAction\("pin"/);
    expect(src).toMatch(/The person taps one to run it/);
    expect(src).toMatch(/dragMomentum=\{false\}/);
  });
});

describe('Ledger Studio is removed (17 Dec 2026)', () => {
  it('no page, no code, and old links go to the chat', async () => {
    const fs = await import('fs');
    for (const p of ['app/studio', 'components/studio', 'lib/studio', 'app/api/studio']) expect(fs.existsSync(p), p).toBe(false);
    const { retiredPageTarget } = await import('@/lib/security/retiredRoutes');
    expect(retiredPageTarget('/studio')).toBe('/chat');
  });

  it('studio APIs are refused in middleware', () => {
    expect(read('middleware.ts')).toMatch(/pathname\.startsWith\('\/api\/studio\/'\)/);
    expect(read('middleware.ts')).toMatch(/STUDIO_LOCKED/);
  });
});

describe('fee juice failure copy', () => {
  it('tells the person to add Fee Juice and that nothing was sent', () => {
    expect(feeJuiceGuidance('insufficient fee payer balance')).toMatch(/Fee Juice/);
    expect(feeJuiceGuidance('insufficient fee payer balance')).toMatch(/Nothing was sent/);
    expect(feeJuiceGuidance('note not found')).toBeNull();
  });
});
