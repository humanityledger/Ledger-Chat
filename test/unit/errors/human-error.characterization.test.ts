/**
 * E-1005: what humanError says, pinned before the error catalog became its last-resort fallback.
 *
 * Corpus: every humanError(new Error('...')) input in the unit tests, every literal `throw new Error('...')` in the
 * wallet code, the named message constants, and one sample per catalog pattern. Outputs were recorded from the code
 * at 81addd27e (before wiring) in __fixtures__/human-error-corpus.json. Every input must still produce the recorded
 * output, except the ones in CHANGED, which used to come back raw and now get the catalog's plain words.
 *
 * Regenerate only on purpose: HL_WRITE_CORPUS=1 npx vitest run test/unit/errors/human-error.characterization.test.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { humanError, FEE_SHORT_PREFIX, ROLLUP_CHANGED_MESSAGE, UNCONFIRMED_MESSAGE } from '@/lib/aztec/wallet/client';
import { EXITS_ONLY_MESSAGE, VALUE_MODE_UNCONFIRMED_MESSAGE } from '@/lib/aztec/value-mode';
import { ERROR_CATALOG } from '@/lib/errors/catalog';

const FIXTURE = path.join(__dirname, '__fixtures__', 'human-error-corpus.json');

const CATALOG_SAMPLES = [
  'User rejected the request', 'Operation was cancelled', 'rollup version changed', 'exits-only mode', 'payments are paused',
  'opfs access lock held', 'database is locked', 'another tab holds it', 'wasm instance memory grew', 'allocation failed', 'oom',
  'prf extension not supported', 'NO_PRF', 'duplicate nullifier', 'note already spent', 'record already exists',
  'insufficient balance', 'balance is too low', 'not enough private tokens', 'insufficient fee', 'not enough fee juice',
  'fee juice', '429', 'rate limit', 'too many requests', 'failed to fetch', 'NetworkError when attempting', 'getaddrinfo ENOTFOUND',
  'connect ECONNREFUSED', 'timeout', 'request timed out',
];

function walk(dir: string, out: string[] = []): string[] {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(d.name)) out.push(p);
  }
  return out;
}
const unescape = (s: string) => s.replace(/\\(['"`\\])/g, '$1').replace(/\\n/g, '\n');
function literals(files: string[], re: RegExp): string[] {
  const out: string[] = [];
  for (const f of files) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(re)) if (!m[2].includes('${')) out.push(unescape(m[2]));
  }
  return out;
}

function corpus(): string[] {
  const tests = walk('test/unit').filter((f) => !f.includes('characterization'));
  const fromTests = literals(tests, /humanError\(new Error\((['"`])((?:\\.|(?!\1)[^\\])*)\1\)\)/g);
  const wallet = walk('lib/aztec/wallet');
  const thrown = literals(wallet, /throw new Error\((['"`])((?:\\.|(?!\1)[^\\])*)\1\)/g);
  const named = [ROLLUP_CHANGED_MESSAGE, UNCONFIRMED_MESSAGE, EXITS_ONLY_MESSAGE, VALUE_MODE_UNCONFIRMED_MESSAGE, `${FEE_SHORT_PREFIX} right now it may cost up to 2 AZTEC.`];
  return [...new Set([...fromTests, ...thrown, ...named, ...CATALOG_SAMPLES])].sort();
}

/** Inputs whose output changes on purpose when the catalog is wired (raw text before, plain words after). */
const MEMORY = 'This device ran low on memory while preparing the payment.';
const OTHER_TAB = 'Your private wallet is already open in another tab.';
const PAUSED = 'New private payments are temporarily paused. Your funds stay yours to move out.';
const NO_PRF = 'This browser does not support the passkey protection Ledger Chat requires.';
const CHANGED: Record<string, string> = {
  NO_PRF,
  'prf extension not supported': NO_PRF,
  'Operation was cancelled': 'You cancelled the confirmation. Nothing was sent.',
  'allocation failed': MEMORY,
  oom: MEMORY,
  'wasm instance memory grew': MEMORY,
  'another tab holds it': OTHER_TAB,
  'database is locked': OTHER_TAB,
  'opfs access lock held': OTHER_TAB,
  'balance is too low': 'Your private balance is too low for this payment.',
  'exits-only mode': PAUSED,
  'payments are paused': PAUSED,
  'note already spent': 'This payment may already have been processed.',
  'request timed out': 'Could not reach the network. If you already sent a payment, check Activity before retrying.',
  'rollup version changed': 'The network version changed. No transaction was sent.',
};

describe('humanError characterisation (E-1005)', () => {
  const inputs = corpus();

  it('has a corpus that covers the catalog and the named messages', () => {
    expect(inputs.length).toBeGreaterThan(60);
    for (const e of ERROR_CATALOG) expect(inputs.some((i) => e.match.test(i)), e.id).toBe(true);
  });

  if (process.env.HL_WRITE_CORPUS === '1') {
    it('writes the fixture', () => {
      fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
      fs.writeFileSync(FIXTURE, JSON.stringify(Object.fromEntries(inputs.map((i) => [i, humanError(new Error(i))])), null, 1) + '\n');
    });
    return;
  }

  it('every input gives its recorded output, except the intended changes', () => {
    const recorded: Record<string, string> = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
    const drift: string[] = [];
    for (const [input, before] of Object.entries(recorded)) {
      const now = humanError(new Error(input));
      const want = input in CHANGED ? CHANGED[input] : before;
      if (now !== want) drift.push(`${JSON.stringify(input)}\n  want ${JSON.stringify(want)}\n  got  ${JSON.stringify(now)}`);
    }
    expect(drift.join('\n')).toBe('');
  });

  it('explicit messages stay byte-identical', () => {
    for (const m of [ROLLUP_CHANGED_MESSAGE, UNCONFIRMED_MESSAGE, EXITS_ONLY_MESSAGE, VALUE_MODE_UNCONFIRMED_MESSAGE]) expect(humanError(new Error(m))).toBe(m);
    const fee = `${FEE_SHORT_PREFIX} right now it may cost up to 2 AZTEC.`;
    expect(humanError(new Error(fee))).toBe(fee);
  });
});
