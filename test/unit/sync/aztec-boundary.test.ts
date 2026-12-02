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
  ...files('lib/flags'),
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

  it('B6: the event channel has no payment kind; payment telemetry has no amount; double spends have their own reason', async () => {
    const { USER_EVENT_KINDS } = await import('@/lib/events/kinds');
    for (const k of USER_EVENT_KINDS) expect(k).not.toMatch(/pay|balance|amount|note|fee/);
    const report = fs.readFileSync('lib/aztec/wallet/payment-report.ts', 'utf8');
    expect(report).toContain('body: JSON.stringify({ stage, kind: info.kind, network: info.network, reason: info.reason, ms:');
    expect(code('lib/aztec/wallet/payment-report.ts')).not.toMatch(/amount|recipient|toAddress/); // comments may say "never an amount"
    const { paymentReason, PAYMENT_REASONS } = await import('@/lib/aztec/wallet/payment-report');
    expect(paymentReason(new Error('Tx dropped: existing nullifier 0x2a'))).toBe('spent_elsewhere');
    expect(PAYMENT_REASONS).toContain('spent_elsewhere');
    // and the person sees a clear message, not a raw error
    expect(fs.readFileSync('lib/aztec/wallet/client.ts', 'utf8')).toMatch(/existing nullifier\|duplicate nullifier[^\n]*Already done: this was settled or sent before\. Nothing new was sent\./);
  });

  it('B6: a new device gets the same account from the same root; nothing Aztec is stored by the sync layer', () => {
    const model = fs.readFileSync('docs/ACCOUNT_MODEL.md', 'utf8');
    expect(model).toMatch(/fee-juice-claim/);
    for (const f of syncLayer) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/pxeStore|aztec:pxe|hl\/aztec\/v1/);
  });

  it('telemetry codes cannot describe money or a person', () => {
    for (const c of SYNC_CODES) {
      expect(c).toMatch(/^[a-z0-9_]+$/);
      expect(c).not.toMatch(/0x|amount|balance|fee|note|address|inbox|wallet/);
    }
  });
});
