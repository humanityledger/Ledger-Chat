/** The agent is called Ledger Chat Agent everywhere a person can read it (decision of the operator, 24 Dec 2026). What was written about the past keeps the name it had. */
import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

/** The installer names the old icon to take it away. */
const REMOVES_THE_OLD_ICON = /(rm -f|Remove-Item) .*Ledger Agent\.(command|lnk)/;

it('no screen, text or page says Ledger Agent', () => {
  let out = '';
  try { out = execFileSync('git', ['grep', '-n', 'Ledger Agent', '--', 'app', 'components', 'lib', 'packages/ledgerchat-agent', 'middleware.ts', ':!packages/ledgerchat-agent/CHANGELOG.md'], { encoding: 'utf8' }); }
  catch (e) { if ((e as { status?: number }).status !== 1) throw e; } // 1: nothing found
  // The binding privacy policy changes in its own pull request (OD-8).
  expect(out.split('\n').filter((l) => l && !REMOVES_THE_OLD_ICON.test(l) && !l.startsWith('lib/docs/pages/legal.ts:'))).toEqual([]);
});
