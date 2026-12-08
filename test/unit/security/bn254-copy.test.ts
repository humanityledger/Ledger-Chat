/**
 * scripts/check-forbidden-copy.mjs refuses the claims the BN254 wave invites (7 Dec 2026): that
 * Vitalik, the Ethereum Foundation or Aztec Labs endorse Ledger Chat, that funds are "protected by
 * Oxide", AZTEC price talk, and "2-of-2" in the interface. Each fixture is scanned in a fresh folder,
 * the way the script scans the repository.
 */
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SCRIPT = path.resolve('scripts/check-forbidden-copy.mjs');

function scan(files: Record<string, string>): number {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'copy-'));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.join(dir, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  return r.status ?? -1;
}

describe('copy audit: BN254 and Oxide', () => {
  const refused = [
    'Vitalik endorses Ledger Chat.',
    'Ledger Chat, backed by the Ethereum Foundation.',
    'Ledger Chat is endorsed by Vitalik.',
    'Aztec Labs recommends Ledger Chat for private payments.',
    'Your funds are protected by Oxide.',
    'Fondos protegidos por Oxide.',
    'The price of AZTEC will moon.',
  ];
  for (const text of refused) {
    it(`refuses: ${text}`, () => {
      expect(scan({ 'docs/post.md': `# Post\n\n${text}\n` })).toBe(1);
    });
  }

  const allowed = [
    'The Ethereum Foundation advised that BN254 be treated as insecure.',
    'Vitalik pointed to Aztec\'s 2-of-2 between cryptography and TEEs.',
    'Ledger Chat does not use Oxide yet.',
    'Fees are paid in AZTEC (Fee Juice).',
  ];
  for (const text of allowed) {
    it(`allows: ${text}`, () => {
      expect(scan({ 'docs/post.md': `# Post\n\n${text}\n` })).toBe(0);
    });
  }

  // No external audit has started (8 Dec 2026): nothing may say that one began, in any public text or picture source.
  const auditStarted = [
    'An external audit began on 25 November 2026.',
    '| External audit | Began 25 Nov 2026; no report yet |',
    'Closed beta, audit underway.',
    'Una auditoría externa empezó el 25 de noviembre.',
    'Beta cerrada, auditoría en curso.',
  ];
  for (const text of auditStarted) {
    it(`refuses: ${text}`, () => {
      for (const file of ['README.md', 'SECURITY.md', 'docs/post.md', 'launch/x.md', 'assets/launch/card.html']) {
        expect(scan({ [file]: `${text}\n` }), file).toBe(1);
      }
    });
  }
  it('allows saying that there is no external audit', () => {
    expect(scan({ 'README.md': 'There is no external audit, and no auditor is engaged.\n' })).toBe(0);
  });

  it('"2-of-2" is refused in the interface but allowed in documentation', () => {
    expect(scan({ 'components/X.tsx': 'export const A = () => <p>2-of-2 protection</p>;\n' })).toBe(1);
    expect(scan({ 'docs/x.md': 'Oxide is a 2-of-2 between the proof and an enclave.\n' })).toBe(0);
  });

  it('the repository itself passes', () => {
    const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
  });
});
