import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { runMessagingHealth, reportText, type HealthDeps } from '@/lib/xmtp/health';

const read = (p: string) => readFileSync(path.resolve(__dirname, '../../..', p), 'utf8');
const A = (n: number) => '0x' + String(n).padStart(40, '0');

function deps(over: Partial<HealthDeps> = {}, client: any = {}): HealthDeps {
  return {
    client: {
      inboxId: 'abcdef1234567890', installationId: 'i-1',
      preferences: { inboxState: async () => ({ installations: [{ id: 'i-1' }, { id: 'i-2' }] }) },
      conversations: { sync: async () => {} },
      ...client,
    },
    env: 'production', lastClientError: null, stream: 'open', streamSince: 0, lastStreamMessageAt: 0,
    contacts: async () => [A(1), A(2)],
    canMessage: async (a) => new Map(a.map((x) => [x.toLowerCase(), true])),
    timeoutMs: 200,
    ...over,
  };
}

describe('Messaging status: what this device can check by itself (2 Dec 2026)', () => {
  it('all good: same account code on every device, 2 devices, network, stream, contacts', async () => {
    const r = await runMessagingHealth(deps());
    expect(r.accountCode).toBe('ABCDEF12');
    expect(r.checks.map((c) => c.verdict)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
    expect(r.summary.text).toMatch(/Everything checked works/);
  });
  it('one device only: says the other device uses a different wallet', async () => {
    const r = await runMessagingHealth(deps({}, { preferences: { inboxState: async () => ({ installations: [{ id: 'i-1' }] }) } }));
    expect(r.summary.key).toBe('devices');
    expect(r.summary.text).toMatch(/signed in with a different wallet/);
  });
  it('this device missing from its account; network down; contacts not on XMTP', async () => {
    const r = await runMessagingHealth(deps({
      canMessage: async (a) => new Map(a.map((x) => [x.toLowerCase(), false])),
    }, {
      preferences: { inboxState: async () => ({ installations: [{ id: 'other' }] }) },
      conversations: { sync: () => new Promise(() => {}) },
    }));
    const by = Object.fromEntries(r.checks.map((c) => [c.key, c.verdict]));
    expect(by).toEqual({ client: 'ok', devices: 'fail', network: 'fail', stream: 'ok', contacts: 'fail' });
  });
  it('no client: says why, and the report carries no address or id', async () => {
    const r = await runMessagingHealth(deps({ client: null, lastClientError: 'XMTP_INIT_TIMEOUT' }));
    expect(r.summary.verdict).toBe('fail');
    expect(r.summary.vars).toEqual({ reason: 'XMTP_INIT_TIMEOUT' });
    const good = await runMessagingHealth(deps());
    const text = reportText(good, (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => String(v?.[k] ?? '')));
    expect(text).not.toMatch(/0x[0-9a-f]{8,}/i);
    expect(text).not.toMatch(/abcdef1234567890|i-1|i-2/);
  });
  it('is in Settings, reads only this tab, and every line is translated', () => {
    expect(read('components/chat/LedgerSettingsFull.tsx')).toMatch(/modal === 'messaging_status' && <MessagingStatusPanel/);
    const src = read('lib/xmtp/health.ts') + read('components/chat/settings/MessagingStatusPanel.tsx');
    expect(src).not.toMatch(/fetch\('\/api\/(?!chat\/contacts)/);
    const texts = [...read('lib/xmtp/health.ts').matchAll(/text: '([^']+)'/g)].map((m) => m[1])
      .concat([...read('components/chat/settings/MessagingStatusPanel.tsx').matchAll(/\bt\('([^']+)'/g)].map((m) => m[1]));
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const s of texts) expect(d[s], `${lang}: ${s}`).toBeTruthy();
    }
  });
});

describe('A revoked installation is detected and the device starts over (2 Dec 2026, production)', () => {
  it('a new database path only for a device that reconnected; same account elsewhere untouched', async () => {
    const { dbPathFor, KEEP_RECENT_INSTALLATIONS } = await import('@/lib/xmtp/client');
    expect(dbPathFor('production', '0xABC', 0)).toBeUndefined();
    expect(dbPathFor('production', '0xABC', 2)).toBe('xmtp-production-0xabc-g2.db3');
    expect(KEEP_RECENT_INSTALLATIONS).toBe(6);
  });
  it('checkInstallationActive flags a revoked installation once and raises the banner', async () => {
    const x = await import('@/lib/xmtp/client');
    const fired: string[] = [];
    (globalThis as any).window = { dispatchEvent: (e: any) => { fired.push(e.type); return true; } };
    (globalThis as any).CustomEvent = class { type: string; constructor(t: string) { this.type = t; } };
    const revoked = { installationId: 'AA', preferences: { inboxState: async () => ({ installations: [{ id: 'bb' }] }) } };
    expect(await x.checkInstallationActive(revoked)).toBe(false);
    expect(x.messagingHealth.installationRevoked).toBe(true);
    expect(await x.checkInstallationActive(revoked)).toBe(false);
    expect(fired).toEqual([x.REVOKED_EVENT]);
    const ok = { installationId: '0xBB', preferences: { inboxState: async () => ({ installations: [{ id: 'bb' }] }) } };
    expect(await x.checkInstallationActive(ok)).toBe(true);
    expect(x.messagingHealth.installationRevoked).toBe(false);
    expect(await x.checkInstallationActive({ installationId: 'aa', preferences: { inboxState: async () => ({ installations: [] }) } })).toBeNull();
    delete (globalThis as any).window;
  });
  it('the client opens the new path, the chat shows the banner, Settings offers Reconnect', () => {
    const c = read('lib/xmtp/client.ts');
    expect(c).toMatch(/const dbPath = dbPathFor\(String\(XMTP_ENV\), address, dbGeneration\(address\)\);[\s\S]*\.\.\.\(dbPath \? \{ dbPath \} : \{\}\)/);
    expect(c).toMatch(/void checkInstallationActive\(client\);/);
    expect(read('components/terminal/LedgerChatV2.tsx').split('<RevokedDeviceBanner address={address} />').length).toBe(3);
    expect(read('components/chat/settings/MessagingStatusPanel.tsx')).toMatch(/x\.reconnectThisDevice\(address\)/);
    expect(read('app/api/chat/delivery-report/route.ts')).toMatch(/'installation_revoked', 'installation_reconnected'/);
  });
});
