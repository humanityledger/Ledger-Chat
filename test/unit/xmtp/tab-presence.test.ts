import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { claimWins, watchOtherTabs, watchTabLease, PAUSED_TAB_PATH, type PresenceChannel } from '@/lib/xmtp/tab-presence';

/** A broadcast bus: what one tab posts, every other tab hears (like BroadcastChannel). */
function bus() {
  const tabs: Array<(ev: { data: unknown }) => void> = [];
  return (): PresenceChannel => {
    let mine: ((ev: { data: unknown }) => void) | null = null;
    return {
      postMessage(msg) { for (const fn of tabs) if (fn !== mine) fn({ data: msg }); },
      addEventListener(_t, fn) { mine = fn; tabs.push(fn); },
      close() { const i = tabs.indexOf(mine!); if (i >= 0) tabs.splice(i, 1); },
    };
  };
}

describe('Ledger Chat open in two tabs', () => {
  it('both tabs learn of each other, once each', () => {
    const open = bus();
    let a = 0, b = 0;
    watchOtherTabs(() => { a++; }, { channel: open(), tabId: 'a' });
    watchOtherTabs(() => { b++; }, { channel: open(), tabId: 'b' });
    expect(a).toBe(1); // heard b's hello
    expect(b).toBe(1); // heard a's answer
    watchOtherTabs(() => {}, { channel: open(), tabId: 'c' });
    expect([a, b]).toEqual([1, 1]);
  });

  it('a single tab hears nothing, and ignores its own and malformed messages', () => {
    const open = bus();
    let n = 0;
    const ch = open();
    watchOtherTabs(() => { n++; }, { channel: ch, tabId: 'solo' });
    ch.postMessage({ t: 'hello', from: 'solo' });
    expect(n).toBe(0);
    const other = open();
    other.addEventListener('message', () => {});
    other.postMessage({ t: 'nope', from: 'x' });
    other.postMessage('hello');
    expect(n).toBe(0);
  });

  it('stops after the returned function runs; no channel means no-op', () => {
    const open = bus();
    let n = 0;
    const stop = watchOtherTabs(() => { n++; }, { channel: open(), tabId: 'a' });
    stop();
    watchOtherTabs(() => {}, { channel: open(), tabId: 'b' });
    expect(n).toBe(0);
    expect(watchOtherTabs(() => {}, { channel: null })).toBeTypeOf('function');
  });

  it('is wired into the chat and reported; the paused tab leaves for a page without XMTP', () => {
    const chat = fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toMatch(/const lease = watchTabLease\(\(\) => \{/);
    expect(chat).toMatch(/reportDelivery\('multi_tab'/);
    expect(chat).toMatch(/window\.location\.replace\(PAUSED_TAB_PATH\)/);
    expect(chat).toMatch(/if \(callLive\) \{/);
    // Before the client starts: the start needs the database the other window holds (db-lock.ts).
    expect(chat).toMatch(/if \(!wantsMessages\) return;\s*const lease/);
    const page = fs.readFileSync('components/chat/OpenElsewhere.tsx', 'utf8');
    expect(page).toMatch(/window\.location\.assign\('\/chat'\)/);
    expect(page).not.toMatch(/@xmtp|getXmtpClient|animate-/);
    expect(fs.readFileSync('app/api/chat/delivery-report/route.ts', 'utf8')).toMatch(/'multi_tab'/);
  });

  it('one active tab: the newest claim wins, the others pause once, "Use here" takes it back', () => {
    const open = bus();
    let clock = 100;
    const now = () => clock;
    let pausedA = 0, pausedB = 0;
    const a = watchTabLease(() => { pausedA++; }, { channel: open(), tabId: 'a', now });
    clock = 200;
    const b = watchTabLease(() => { pausedB++; }, { channel: open(), tabId: 'b', now });
    expect([pausedA, pausedB]).toEqual([1, 0]); // the tab opened last is the active one
    clock = 300;
    a.claim(); // "Use here" in the first tab
    expect([pausedA, pausedB]).toEqual([1, 1]);
    b.stop(); a.stop();
    expect(claimWins({ at: 5, from: 'a' }, { at: 5, from: 'b' })).toBe(false);
    expect(claimWins({ at: 6, from: 'a' }, { at: 5, from: 'b' })).toBe(true);
    expect(PAUSED_TAB_PATH).toBe('/open-elsewhere');
    expect(watchTabLease(() => {}, { channel: null }).claim).toBeTypeOf('function');
  });
});
