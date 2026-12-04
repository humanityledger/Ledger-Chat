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
import os from 'node:os';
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
  'app/api/chat/devices/announce/route.ts',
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

  // ---- B6 hardening (2 Dec 2026) --------------------------------------------------------------
  /** Every module a file loads: static, re-export, dynamic import() and require(), resolved to a repo path. */
  const targets = (f: string): string[] => {
    const src = code(f);
    const specs = [...src.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    return specs.map((sp) => (sp.startsWith('@/') ? sp.slice(2) : sp.startsWith('.') ? path.posix.normalize(path.posix.join(path.posix.dirname(f.split(path.sep).join('/')), sp)) : sp));
  };
  const scripts = ['scripts/closure', 'scripts/load-tests', 'scripts/xmtp'].flatMap((d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((x) => /\.m?js$/.test(x)).map((x) => `${d}/${x}`) : []));

  it('no sneaking past the rule: dynamic, relative and re-exported imports are checked too, both ways', () => {
    for (const f of [...syncLayer, 'lib/xmtp/message-kind.ts', ...scripts]) {
      for (const t of targets(f)) expect(t, `${f} → ${t}`).not.toMatch(/^lib\/(aztec|g7)(\/|$)/);
    }
    for (const f of files('lib/aztec')) {
      for (const t of targets(f)) expect(t, `${f} → ${t}`).not.toMatch(/^lib\/(xmtp|sync|events|flags)(\/|$)/);
    }
  });

  it('the scanner itself catches each form (guards the guard)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'boundary-'));
    const f = path.join(dir, 'x.ts');
    fs.writeFileSync(f, ["import a from '@/lib/aztec/a';", "const b = await import('@/lib/g7/b');", "export { c } from '../aztec/c';", "const d = require('@/lib/aztec/d');"].join('\n'));
    const found = targets(f);
    expect(found.filter((t) => /lib\/(aztec|g7)\/|aztec\/c/.test(t))).toHaveLength(4);
  });

  it('spent_elsewhere: every way the node words a repeated nullifier, and nothing else', async () => {
    const { paymentReason } = await import('@/lib/aztec/wallet/payment-report');
    for (const m of ['Tx dropped: existing nullifier 0x2a', 'Error: Existing nullifier', 'duplicate nullifier in tx', 'Nullifier 0x1 already exists', 'Simulation error: nullifier already emitted',
      'Transaction reverted: existing nullifier']) {
      expect(paymentReason(new Error(m)), m).toBe('spent_elsewhere');
    }
    // checked before the generic "reverted"/"simulat" and "network" reasons, so the person gets "Already done…"
    expect(paymentReason({ shortMessage: 'Simulation failed: existing nullifier', message: 'fetch failed' })).toBe('spent_elsewhere');
    for (const [m, r] of [['No non-nullified L1 to L2 message found', 'claim_consumed'], ['Failed to get nullifier membership witness', 'other'], ['nullifier tree sync timeout ETIMEDOUT', 'network'], ['Assertion failed: balance too low', 'reverted']] as const) {
      expect(paymentReason(new Error(m)), m).toBe(r);
    }
  });

  it('spent_elsewhere reaches the operator without amounts: accepted by the report route and counted by /api/status/alpha', () => {
    const route = fs.readFileSync('app/api/wallet/payment-report/route.ts', 'utf8');
    expect(route).toContain('const REASONS = new Set<string>(PAYMENT_REASONS);');
    expect(route).toContain('bumpCounter(\'payment\', `failed_${reason}`)');
    const status = fs.readFileSync('app/api/status/alpha/route.ts', 'utf8');
    expect(status).toContain("readCounters('payment', PAYMENT_REASONS.map((r) => `failed_${r}`))");
    expect(code('app/api/wallet/payment-report/route.ts')).not.toMatch(/body\??\.(amount|to|recipient|address|hash)\b/);
  });
});
