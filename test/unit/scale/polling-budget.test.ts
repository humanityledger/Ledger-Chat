/**
 * Request budget per open tab (2 Dec 2026, docs/SCALABILITY_PLAN.md §6). Ledger Chat's own server is
 * asked on timers by every signed-in tab; at 200,000 open tabs every request per second per tab costs
 * 200,000 requests per second. These are the steady-state periods of a visible tab with a chat open.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { LIVE_FALLBACK_MS, ROTATE_MS } from '@/lib/events/config';

const read = (f: string) => fs.readFileSync(f, 'utf8');
const num = (src: string, re: RegExp) => { const m = src.match(re); if (!m) throw new Error(`not found: ${re}`); return Number(m[1].replace(/_/g, '')); };

describe('polling budget for 200k open tabs', () => {
  const chat = read('components/terminal/LedgerChatV2.tsx');
  const periods = {
    deviceKey: num(read('components/link/DeviceKeyApprover.tsx'), /export const POLL_VISIBLE_MS = ([\d_]+);/),
    settings: num(read('lib/wallet/SettingsEnginePXE.ts'), /export const SettingsEngine_REFRESH_MIN_MS = ([\d_]+);/),
    welcomer: num(read('hooks/useCommunityWelcomer.ts'), /const EVERY_MS = ([\d_]+);/),
    presence: num(read('hooks/useLedgerChatPresence.ts'), /const HEARTBEAT_INTERVAL_MS = ([\d_]+);/),
    contactRequests: num(chat, /const stopReqPoll = every\(([\d_]+), friendRequests\.poll\)/),
    notifications: num(chat, /const jitterMs = (\d+) \+ Math\.floor/),
  };

  it('each timer is at least as slow as agreed', () => {
    expect(periods.deviceKey).toBeGreaterThanOrEqual(30_000);
    expect(periods.settings).toBeGreaterThanOrEqual(30_000);
    expect(periods.welcomer).toBeGreaterThanOrEqual(20_000);
    expect(periods.presence).toBeGreaterThanOrEqual(25_000);
    expect(periods.contactRequests).toBeGreaterThanOrEqual(60_000);
    expect(periods.notifications).toBeGreaterThanOrEqual(60_000);
  });

  it('these timers stay under 0.2 requests per second per visible tab (40k/s at 200k tabs)', () => {
    const rps = Object.values(periods).reduce((s, ms) => s + 1000 / ms, 0);
    expect(rps).toBeLessThan(0.2);
  });

  it('phase 3: with the event stream live, a visible tab stays under 0.06 requests per second', () => {
    // presence keeps its heartbeat (it also reads the peer's presence); the rest run as a safety net,
    // plus one reconnect per stream rotation.
    const live = 1000 / periods.presence
      + Object.values(LIVE_FALLBACK_MS).reduce((s, ms) => s + 1000 / ms, 0)
      + 1000 / (ROTATE_MS * 0.8);
    expect(live).toBeLessThan(0.06);
    for (const f of ['components/link/DeviceKeyApprover.tsx', 'lib/wallet/SettingsEnginePXE.ts', 'hooks/useCommunityWelcomer.ts']) {
      expect(read(f)).toMatch(/userEvents\.isLive\(\) \? LIVE_FALLBACK_MS\./);
    }
    expect(chat).toContain('setInterval(inbox.poll, jitterMs)');
  });

  it('presence still shows "online" between two beats', () => {
    const win = num(read('lib/chat/presencePolicy.ts'), /export const ONLINE_WINDOW_MS = ([\d_]+);/);
    expect(win).toBeGreaterThanOrEqual(2 * periods.presence);
  });

  it('coming back to a tab still refreshes at once', () => {
    expect(chat).toContain('pxeEngine.refresh(effectiveAddress, { force: true })');
    expect(read('components/link/DeviceKeyApprover.tsx')).toMatch(/const onVis = \(\) => \{ if \(document\.visibilityState === 'visible'\) \{ last = Date\.now\(\); void tick\(\); \} \};/);
  });
});
