/** One worker asks the network who can be written to, and none is left behind (lib/xmtp/inbox-lookup.ts). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createInboxLookup } from '@/lib/xmtp/inbox-lookup';

const id = (n: number) => ({ identifier: '0xAB' + String(n).padStart(38, '0'), identifierKind: 'Ethereum' as const });
/** Workers as the SDK makes them: `answer` decides what the network says. */
function shop(answer: (who: string) => Promise<string | undefined>) {
  const made: { open: boolean; asked: number; atOnce: number; most: number }[] = [];
  const make = () => {
    const w = { open: true, asked: 0, atOnce: 0, most: 0 }; made.push(w);
    return { getInboxIdForIdentifier: async (i: { identifier: string }) => { w.asked += 1; w.atOnce += 1; w.most = Math.max(w.most, w.atOnce); try { return await answer(i.identifier); } finally { w.atOnce -= 1; } }, close: () => { w.open = false; } };
  };
  return { made, make, open: () => made.filter((w) => w.open).length };
}

describe('who can be written to', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('answers like the SDK, with one worker for everybody', async () => {
    const s = shop(async (w) => (w.endsWith('1') ? 'inbox' : undefined)); const ask = createInboxLookup(s.make);
    const [a, b] = await Promise.all([ask([id(1), id(2)], 'production'), ask([id(3)], 'production')]);
    expect([...a]).toEqual([[id(1).identifier.toLowerCase(), true], [id(2).identifier.toLowerCase(), false]]);
    expect([...b.values()]).toEqual([false]); expect(s.made.length).toBe(1);
  });
  it('without a network, a hundred questions leave no more than one worker, and then none', async () => {
    const s = shop(async () => { throw new Error('offline'); }); const ask = createInboxLookup(s.make);
    for (let i = 0; i < 100; i++) await expect(ask([id(i)], 'production')).rejects.toThrow('offline');
    expect([s.made.length, s.open()]).toEqual([1, 1]);
    await vi.advanceTimersByTimeAsync(60_000); expect(s.open()).toBe(0);
    await expect(ask([id(1)], 'production')).rejects.toThrow('offline'); expect(s.made.length).toBe(2);
  });
  it('a worker that never answers is closed, and the next question gets another', async () => {
    let dead = true; const s = shop((w) => (dead ? new Promise(() => {}) : Promise.resolve(w))); const ask = createInboxLookup(s.make);
    const first = ask([id(1)], 'production'); const out = expect(first).rejects.toThrow('timeout'); await vi.advanceTimersByTimeAsync(20_000); await out;
    expect(s.open()).toBe(0); dead = false; expect((await ask([id(1)], 'production')).size).toBe(1); expect(s.open()).toBe(1);
  });
  it('is not closed while someone waits for it, however long ago the last answer was', async () => {
    let say = (_: string) => {}; const s = shop((w) => (w.endsWith('9') ? new Promise((r) => { say = r; }) : Promise.resolve('x'))); const ask = createInboxLookup(s.make, { answerMs: 200_000 });
    await ask([id(1)], 'production'); const slow = ask([id(9)], 'production'); await vi.advanceTimersByTimeAsync(90_000); expect(s.open()).toBe(1); say('inbox'); expect([...(await slow).values()]).toEqual([true]);
  });
  it('asks for a long list ten at a time', async () => {
    const s = shop(async () => 'x'); const ask = createInboxLookup(s.make); expect((await ask(Array.from({ length: 35 }, (_, i) => id(i)), 'production')).size).toBe(35); expect([s.made[0].asked, s.made[0].most]).toEqual([35, 10]);
  });
  it('nothing in the app uses the shortcuts of the SDK that leave a worker behind', () => {
    expect(readFileSync('lib/xmtp/client.ts', 'utf8')).not.toMatch(/Client(?: as any\))?\.(?:canMessage|inboxStateFromInboxIds|revokeInstallations)\(/);
  });
});
