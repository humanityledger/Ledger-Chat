// @vitest-environment jsdom
/** Signing out in one tab closes the account in the others (K4, 26 Dec 2026). With two real tabs: scripts/ui/after-sign-out.mjs. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movesMoney } from '@/lib/aztec/single-flight';
import { followSignOut, justSignedOutElsewhere } from '@/lib/connect/signed-out-elsewhere';

const leave = vi.fn();
let stop = () => {};
const at = (path: string) => window.history.replaceState(null, '', path);
/** What the browser does in the other tabs: the store has changed, and it says so. */
const heard = (key: string | null, newValue: string | null) => { if (key === '__disconnected__' && newValue === '1') localStorage.removeItem('system_session_v2'); if (key && newValue !== null) localStorage.setItem(key, newValue); else if (key) localStorage.removeItem(key); window.dispatchEvent(new StorageEvent('storage', { key, newValue })); };

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); localStorage.setItem('system_session_v2', '{}'); leave.mockClear(); stop = followSignOut(leave); });
afterEach(() => { stop(); at('/'); });

describe('another tab signs out', () => {
  it.each(['/chat', '/chat?c=1', '/wallet', '/wallet/send', '/agent', '/settings', '/settings/notifications', '/operator'])('%s leaves', (path) => {
    at(path); heard('__disconnected__', '1');
    expect(leave.mock.calls).toEqual([['/connect']]);
    // A mark of this tab's own would make it delete the session of whoever signs in next, in all of them.
    expect(sessionStorage.getItem('__disconnected__')).toBeNull();
  });
  it('a page of reading that has the account open is drawn again where it is, without it', () => {
    at('/docs/calls'); sessionStorage.setItem('system_wallet_addr', '0xabc'); sessionStorage.setItem('portfolio_unlocked', 'true');
    heard('__disconnected__', '1');
    expect(leave.mock.calls).toEqual([[null]]);
    expect([sessionStorage.getItem('system_wallet_addr'), sessionStorage.getItem('portfolio_unlocked')]).toEqual([null, null]);
  });
  it('leaves at the first word, when the session of the other tab is not erased yet', () => {
    at('/chat'); localStorage.setItem('__disconnected__', '1');
    window.dispatchEvent(new StorageEvent('storage', { key: '__disconnected__', newValue: '1' }));
    expect(localStorage.getItem('system_session_v2')).not.toBeNull(); expect(leave.mock.calls).toEqual([['/connect']]);
  });
  it('a tab that reads, or that is signing in, stays', () => {
    for (const path of ['/', '/docs/calls', '/privacy', '/play', '/security', '/account/delete', '/chatter', '/connect']) { at(path); heard('__disconnected__', '1'); }
    at('/connect'); sessionStorage.setItem('system_wallet_addr', '0xabc'); heard('__disconnected__', '1');
    expect(leave).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('__disconnected__')).toBeNull();
  });
  it('nothing else that changes in the store closes it: signing in again takes the mark away', () => {
    at('/chat');
    heard('__disconnected__', null); heard('system_session_v2', '1'); heard(null, null); heard('ledger_haptics', '1');
    expect(leave).not.toHaveBeenCalled();
  });
  it('a tab that slept and hears it late, when somebody signed in again, stays', () => {
    at('/chat'); sessionStorage.setItem('system_wallet_addr', '0xabc');
    window.dispatchEvent(new StorageEvent('storage', { key: '__disconnected__', newValue: '1' }));
    expect(leave).not.toHaveBeenCalled(); expect(sessionStorage.getItem('system_wallet_addr')).toBe('0xabc');
  });
  it('a payment on its way is let finish, and then it leaves, once', async () => {
    vi.useFakeTimers();
    try {
      let busy = true; movesMoney(() => busy);
      at('/wallet'); heard('__disconnected__', '1'); heard('__disconnected__', '1');
      await vi.advanceTimersByTimeAsync(5_000); expect(leave).not.toHaveBeenCalled();
      busy = false; await vi.advanceTimersByTimeAsync(3_000); expect(leave.mock.calls).toEqual([['/connect']]);
    } finally { vi.useRealTimers(); }
  });
  it('unless somebody signed in again meanwhile, or the page is gone', async () => {
    vi.useFakeTimers();
    try {
      let busy = true; movesMoney(() => busy);
      at('/wallet'); heard('__disconnected__', '1'); localStorage.removeItem('__disconnected__'); localStorage.setItem('system_session_v2', '{}');
      busy = false; await vi.advanceTimersByTimeAsync(3_000); expect(leave).not.toHaveBeenCalled();
      busy = true; heard('__disconnected__', '1'); stop(); busy = false; await vi.advanceTimersByTimeAsync(3_000); expect(leave).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
  it('a connected wallet that takes the mark away meanwhile does not keep it open', async () => {
    vi.useFakeTimers();
    try {
      let busy = true; movesMoney(() => busy);
      at('/wallet'); heard('__disconnected__', '1'); localStorage.removeItem('__disconnected__');
      busy = false; await vi.advanceTimersByTimeAsync(3_000); expect(leave.mock.calls).toEqual([['/connect']]);
    } finally { vi.useRealTimers(); }
  });
  it('the sign-in page knows for a minute that this tab has just left, and no longer', () => {
    vi.useFakeTimers();
    try {
      expect(justSignedOutElsewhere()).toBe(false);
      at('/chat'); heard('__disconnected__', '1'); expect(justSignedOutElsewhere()).toBe(true);
      vi.advanceTimersByTime(61_000); expect(justSignedOutElsewhere()).toBe(false);
    } finally { vi.useRealTimers(); }
  });
  it('the payments on Ethereum count as money on its way', () => {
    expect(readFileSync('components/chat/NativeCryptoSendModal.tsx', 'utf8')).toContain('const handleSend = useCallback(() => once(async () => {');
    expect(readFileSync('components/chat/SendTipModal.tsx', 'utf8')).toContain('const handleSendTip = () => once(async () => {');
  });
  it('a frame inside the chat does not go on its own', () => {
    const parent = Object.getOwnPropertyDescriptor(window, 'parent'); Object.defineProperty(window, 'parent', { value: {}, configurable: true });
    try { at('/agent/chat'); heard('__disconnected__', '1'); expect(leave).not.toHaveBeenCalled(); } finally { if (parent) Object.defineProperty(window, 'parent', parent); }
  });
  it('stops listening with the page', () => { at('/chat'); stop(); heard('__disconnected__', '1'); expect(leave).not.toHaveBeenCalled(); });
  it('every page listens, and signing out writes the mark before it does anything slow', () => {
    expect(readFileSync('components/layout/ClientLayout.tsx', 'utf8')).toContain('useEffect(() => followSignOut(), []);');
    const hook = readFileSync('hooks/useSystemSignOut.ts', 'utf8');
    expect(readFileSync('lib/connect/signed-out-elsewhere.ts', 'utf8')).toContain('if (to) window.location.replace(to); else window.location.reload();');
    // The sign-in page, where the other tabs arrive, does not mend a session that is being closed.
    expect(readFileSync('components/landing/ConnectPage.tsx', 'utf8')).toMatch(/if \(!readDisconnectGuard\(\) && !justSignedOutElsewhere\(\) && !document\.cookie\.includes\("system_handshake="\)\) \{\s*fetch\("\/api\/auth\/session-heal"/);
    expect(hook.indexOf("localStorage.setItem('__disconnected__', '1')")).toBeLessThan(hook.indexOf('await '));
  });
});
