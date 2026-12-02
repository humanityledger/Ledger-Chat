/**
 * Alignment with Aztec (2 Dec 2026, docs/architecture/SIMULTANEITY_CLOSURE_PLAN.md §3.5): the
 * multi-device sync layer never touches the Aztec account, and Aztec never depends on it.
 *
 *   - lib/sync, lib/events, own-installations and their hooks import nothing from lib/aztec or lib/g7;
 *   - lib/aztec imports nothing from lib/xmtp, lib/sync or lib/events;
 *   - no sync or event code mentions keys, notes, nullifiers, balances or amounts;
 *   - every telemetry code is free of anything that could describe money or a person.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SYNC_CODES } from '@/lib/sync/telemetry-codes';

function files(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

const syncLayer = [
  ...files('lib/sync'),
  ...files('lib/events'),
  'lib/xmtp/own-installations.ts',
  'hooks/useOwnDevicesCoverage.ts',
  ...(fs.existsSync('hooks/useUserEvents.ts') ? ['hooks/useUserEvents.ts'] : []),
  ...(fs.existsSync('app/api/chat/events/route.ts') ? ['app/api/chat/events/route.ts'] : []),
  'app/api/chat/sync-report/route.ts',
];

const code = (f: string) => fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('sync layer ⟂ Aztec', () => {
  it('the sync layer imports nothing from Aztec, G7 or the private wallet', () => {
    for (const f of syncLayer) {
      const src = fs.readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/from ['"]@\/lib\/(aztec|g7)\//);
      expect(src, f).not.toMatch(/from ['"]@\/lib\/aztec['"]/);
      expect(src, f).not.toMatch(/peer-binding|PrivateWallet|useAztecWallet/);
    }
  });

  it('Aztec imports nothing from XMTP, sync or the event channel', () => {
    for (const f of files('lib/aztec')) {
      const src = fs.readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/from ['"]@\/lib\/(xmtp|sync|events)\//);
    }
  });

  it('no sync or event code handles keys, notes, nullifiers, balances or amounts', () => {
    for (const f of syncLayer) {
      expect(code(f), f).not.toMatch(/\b(nullifier|noteHash|spendingKey|viewingKey|nsk|ivsk|feeJuice|balance|amount)\b/i);
    }
  });

  it('telemetry codes cannot describe money or a person', () => {
    for (const c of SYNC_CODES) {
      expect(c).toMatch(/^[a-z0-9_]+$/);
      expect(c).not.toMatch(/0x|amount|balance|fee|note|address|inbox|wallet/);
    }
  });
});
