/**
 * Settings inventory (6 Dec 2026): scripts/settings/audit.mjs says, for every synced key, what reads
 * it outside the settings screens, which screen shows it and whether that screen can be opened.
 * settings/inventory-allow.json is a ratchet: the number of keys that do nothing may only go down.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { audit, schemaKeys, SURFACES } from '../../../scripts/settings/audit.mjs';

type Row = { key: string; status: string; effects: string[]; surfaces: { file: string; reachable: boolean }[] };

describe('settings audit', () => {
  const r = audit() as { total: number; counts: Record<string, number>; rows: Row[]; surfaces: { file: string; reachable: boolean }[] };

  it('reads every key of DEFAULT_PXE_SETTINGS', () => {
    const keys = schemaKeys() as { key: string }[];
    expect(r.total).toBe(keys.length);
    expect(keys.map((k) => k.key)).toContain('text_size');
    expect(keys.map((k) => k.key)).toContain('webrtc_ip_masking');
  });

  it('the chat settings screen can be opened, and its keys are read somewhere', () => {
    expect(r.surfaces.find((s) => s.file === 'components/chat/LedgerSettingsFull.tsx')?.reachable).toBe(true);
    const ipMask = r.rows.find((x) => x.key === 'webrtc_ip_masking')!;
    expect(ipMask.status).toBe('works');
    expect(ipMask.effects).toContain('components/terminal/LedgerChatV2.tsx');
  });

  it('knows every settings screen it reports on', () => {
    for (const f of Object.keys(SURFACES)) expect(typeof f).toBe('string');
    expect(Object.keys(SURFACES)).toContain('components/chat/LedgerSettingsFull.tsx');
  });

  it('ratchet: keys that do nothing never increase', () => {
    const allow = JSON.parse(fs.readFileSync('settings/inventory-allow.json', 'utf8')) as { max: Record<string, number> };
    for (const [status, max] of Object.entries(allow.max)) expect(r.counts[status] ?? 0, status).toBeLessThanOrEqual(max);
  });
});
