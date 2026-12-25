/**
 * 25 Dec 2026, the operator: the project has one name, Ledger Chat (ledgerchat.org). The former name
 * appears in no text a person can read. What is left of it is listed here, with the reason.
 */
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { EXTERNAL_LINKS } from '@/lib/constants/links';

/** Changing these would change people's keys, or lose what their device already keeps. */
const KEYS_AND_STORAGE = [
  'lib/aztec/keys/derive.ts', 'lib/aztec/wallet/keys.ts', 'lib/settings-sync.ts',
  // Says what the signature of the private account really names, which is the domain in keys.ts.
  'lib/docs/pages/protocol.ts', 'lib/i18n/docs/de.json', 'lib/i18n/docs/es.json', 'lib/i18n/docs/ru.json', 'lib/i18n/docs/zh.json',
  // The logo file is held by its hash (ledger-chat-logo.test.ts); the name is in a comment.
  'components/shared/LedgerChatLogo.tsx',
  // The report that quotes the domain of the signature, and the tests that sign with it or try the former name.
  'docs/audit/INTERNAL_AUDIT_2026-11-18.md', 'test/portal/HLPortal.test.ts', 'test/unit/access/ethereum-wallet.test.ts',
  'test/unit/security/communities-audit-2026-12-16.test.ts',
  // Holds the values that open an account and find what a device keeps, the former name in them included.
  'test/unit/security/frozen-derivations.test.ts',
];

/** History that must stay as it was: archived code, applied migrations, other packages, the L1 sources and the dated record of the names. */
const HISTORY = ['archive', 'prisma', 'vendor', 'contracts/*.sol', 'contracts/portal', 'docs/archive', 'TRADEMARKS.md', 'test/unit/brand/one-name.test.ts'];

describe('one name', () => {
  it('the former name is only where a key, a stored file or a checksum needs it', () => {
    const out = execFileSync('git', ['grep', '-I', '-l', 'Humanity Ledger', '--', '.', ...HISTORY.map((p) => `:!${p}`)], { encoding: 'utf8' });
    expect(out.trim().split('\n').sort()).toEqual([...KEYS_AND_STORAGE].sort());
  });
  it('X is @ledgerchatapp', () => {
    expect(EXTERNAL_LINKS.x).toBe('https://x.com/ledgerchatapp');
    const tags = execFileSync('git', ['grep', '-I', '-h', '-E', "(site|creator): .@", '--', 'app/layout.tsx', 'components/docs/v2/route.tsx'], { encoding: 'utf8' });
    expect(tags.match(/@ledgerchatapp/g)).toHaveLength(4);
  });
  it('the retired token is named nowhere: code, docs, record, workflows and contracts', () => {
    // Built here so that this file does not hold the name. The one place left reserves it, so that nobody can take it.
    const name = ['H', 'L', 'C'].join('');
    const files = execFileSync('git', ['grep', '-I', '-l', '-i', '-w', '-E', `${name}|${name}[_-][a-z_-]+|[a-z]+${name}[a-z]*token`, '--', '.', ':!package-lock.json', ':!lib/aztec/artifacts', ':!contracts/aztec/*/target/*'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
    expect(files).toEqual(['lib/chat/usernames.ts']);
  });
});
