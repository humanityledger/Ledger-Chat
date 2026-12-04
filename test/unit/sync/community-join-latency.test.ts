import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { USER_EVENT_KINDS } from '@/lib/events/kinds';
import { SYNC_CODES, syncBucket } from '@/lib/sync/telemetry-codes';
import { syncCommunitiesMlsMembership } from '@/lib/communities/mls';
import { announceThisDevice, BURST_MS } from '@/hooks/useOwnDevicesCoverage';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const ME = '0x' + 'a'.repeat(40);

function memKv() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, size: () => m.size };
}

describe('community channel join: who hears that a device waits (2 Dec 2026)', () => {
  it('the waiting account itself gets the welcome event, so its own open devices add it', () => {
    const r = read('app/api/chat/communities/welcome-queue/route.ts');
    expect(r).toMatch(/publishUserEvent\(\[caller, \.\.\.who\], 'welcome'\)/);
    // The event is throttled per (community, account), the queue entry is not.
    expect(r).toMatch(/export const EVENT_EVERY_MS = 20_000;/);
    expect(r).toMatch(/if \(eventDue\(`\$\{communityId\}\|\$\{caller\}`\)\)/);
  });

  it('a new device announces itself once; the event carries nothing and goes to the same account only', () => {
    expect(USER_EVENT_KINDS).toContain('devices');
    const r = read('app/api/chat/devices/announce/route.ts');
    expect(r).toMatch(/requireWallet\(req\)/);
    expect(r).toMatch(/publishUserEvent\(me, 'devices'\)/);
    expect(r).not.toMatch(/req\.json|x-web3-address|x-forwarded-for/);
    expect(r).toMatch(/max: 6, windowSec: 60/);
  });

  it('announceThisDevice posts once per installation and retries after a failure', async () => {
    const kv = memKv();
    const calls: string[] = [];
    let ok = false;
    const post = (async (url: string) => { calls.push(url); return { ok, status: ok ? 204 : 500 }; }) as unknown as typeof fetch;
    const client = { installationId: '0xABCDEF' };
    expect(await announceThisDevice(client, kv, post)).toBe(false); // server error: not marked
    ok = true;
    expect(await announceThisDevice(client, kv, post)).toBe(true);
    expect(await announceThisDevice(client, kv, post)).toBe(false); // already announced
    expect(await announceThisDevice({}, kv, post)).toBe(false); // no installation yet
    expect(calls).toEqual(['/api/chat/devices/announce', '/api/chat/devices/announce']);
  });

  it('open devices check at once when they hear of a new device, then twice more', () => {
    expect([...BURST_MS]).toEqual([0, 4_000, 12_000]);
    const h = read('hooks/useOwnDevicesCoverage.ts');
    expect(h).toMatch(/userEvents\.on\('devices', onDevice\)/);
    expect(h).toMatch(/void announceThisDevice\(client, kv, fetch\)/);
  });
});

describe('community channel join: the welcoming device goes straight to the waiting community', () => {
  it('a targeted run fetches only the waiting communities, never the whole list', async () => {
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(url);
      if (url === '/api/chat/communities') return { ok: true, json: async () => ({ communities: [{ id: 'c1', communityMls: true, channels: [{ xmtpGroupId: 'g1' }] }, { id: 'c2', communityMls: true, channels: [{ xmtpGroupId: 'g2' }] }] }) };
      return { ok: true, json: async () => ({ community: { id: url.split('/').pop(), communityMls: true, ownerAddress: ME, members: [], channels: [] } }) };
    }) as unknown as typeof fetch;
    const client = { conversations: {} };
    await syncCommunitiesMlsMembership(client, ME, fetchImpl, 0, true, new Set(['c2']));
    expect(urls).toEqual(['/api/chat/communities/c2']);
    urls.length = 0;
    await syncCommunitiesMlsMembership(client, ME, fetchImpl, 0, true);
    expect(urls[0]).toBe('/api/chat/communities');
    expect(urls).toContain('/api/chat/communities/c1');
  });
});

describe('community channel join: measured and explained on the waiting device', () => {
  it('time-to-join is an anonymous bucket; a 2-minute wait is reported once', () => {
    for (const c of ['join_lt2s', 'join_lt8s', 'join_ge120s', 'join_stuck', 'devices_announced']) expect(SYNC_CODES).toContain(c);
    expect(syncBucket(1_500)).toBe('lt2s');
    const r = read('components/communities/CommunityReader.tsx');
    expect(r).toMatch(/const waited = Date\.now\(\) - waitingSince\.current;\s*reportSyncCode\(`join_\$\{syncBucket\(waited\)\}`\)/);
    expect(r).toMatch(/reportSyncCode\('join_stuck'\)/);
    expect(read('app/api/status/alpha/route.ts')).toMatch(/communityJoin: \{ p50: bucketPercentile\(syncCounts, 'join', 0\.5\)/);
  });

  it('the waiting screen listens for the welcome and polls only as a safety net', () => {
    const r = read('components/communities/CommunityReader.tsx');
    expect(r).toMatch(/for await \(const g of streamGroupCreations\(xmtpClient, ac\.signal\)\)/);
    expect(r).toMatch(/export const JOIN_POLL_FAST_MS = 3_000;/);
    expect(r).toMatch(/export const JOIN_POLL_SLOW_MS = 8_000;/);
    expect(r).toMatch(/data-testid="mls-access-why"/);
  });

  it('every new waiting text is translated', () => {
    const keys = [
      "Your other devices and members' devices asked to add this one",
      'This usually takes a few seconds when another of your devices or a member has Ledger Chat open.',
      'Waiting {seconds} s. Only a device already in the channel can add this one: open Ledger Chat on another of your devices, or ask a member to open it. Your posts stay here and go out then.',
    ];
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of keys) expect(d[k], `${lang}: ${k}`).toBeTruthy();
    }
  });
});
