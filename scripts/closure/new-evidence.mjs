#!/usr/bin/env node
/**
 * scripts/closure/new-evidence.mjs — start an evidence file the right way, so nobody copies a
 * template by hand (docs/evidence/simultaneity/README.md).
 *
 *   node scripts/closure/new-evidence.mjs b6 --pair iphone15-safari+mbp-chrome
 *        writes docs/evidence/simultaneity/b6-<today>-<pair>.json with every A1–A7 field at null;
 *        fill them in while following docs/aztec/NEW_DEVICE_PAYMENT_CHECK.md
 *   node scripts/closure/new-evidence.mjs b8 [--url https://ledgerchat.org/api/status/alpha] [--from file]
 *        saves today's /api/status/alpha answer as b8-status-<day of measuredAt>.json (one per day,
 *        7 days for K12). --from takes an answer already saved with curl.
 *   --dir <folder>   another evidence folder (tests)
 *   --date <YYYY-MM-DD>   the date in the b6 file name (default: today, UTC)
 *
 * Never overwrites a file. The other blocks are written by their own tools: b3 by
 * scripts/xmtp/check-sdk.mjs --release --out, b4 by hlSyncProbe.json() on the device, b5 by k6.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRIVACY_PATTERN } from './verify-evidence.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEFAULT_DIR = path.join(ROOT, 'docs', 'evidence', 'simultaneity');
export const STATUS_URL = 'https://ledgerchat.org/api/status/alpha';
export const B6_FIELDS = ['a1SameAddress', 'a2PxeSyncS', 'a2BalanceMatches', 'a3Sent', 'a3OldSeesBalance', 'a4G7Verified', 'a5OneRejectedClearly', 'a6FeeJuiceVisible', 'a7NoAmountsOrIds'];

export const safePair = (p) => String(p ?? '').replace(/[^a-z0-9+._-]/gi, '').slice(0, 60);

export function b6Skeleton(pair, at = new Date()) {
  return {
    kind: 'hl-aztec-evidence',
    v: 1,
    at: at.toISOString(),
    pair: safePair(pair),
    network: 'alpha',
    ...Object.fromEntries(B6_FIELDS.map((k) => [k, null])),
    notes: '',
  };
}

/** Checks a saved /api/status/alpha answer before it becomes evidence. Returns the problems. */
export function statusProblems(s) {
  const p = [];
  if (!s || typeof s !== 'object') return ['not a JSON object'];
  if (!/^\d{4}-\d{2}-\d{2}T/.test(String(s.measuredAt ?? ''))) p.push('measuredAt missing');
  if (s.window !== '24h') p.push(`window must be 24h, got ${s.window ?? 'nothing'}`);
  if (!s.sync || typeof s.sync.counts !== 'object' || s.sync.counts === null) p.push('sync.counts missing');
  if (PRIVACY_PATTERN.test(JSON.stringify(s))) p.push('looks like it holds an id, address or amount');
  return p;
}

function writeNew(file, data) {
  if (fs.existsSync(file)) throw new Error(`${path.basename(file)} already exists: not overwritten`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx' });
  return file;
}

const isMain = (() => {
  try { return fs.realpathSync(process.argv[1] ?? '') === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();

if (isMain) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const block = process.argv[2];
  const dir = arg('--dir') ?? DEFAULT_DIR;
  try {
    if (block === 'b6') {
      const pair = safePair(arg('--pair'));
      if (!pair) throw new Error('--pair <mobile-browser+pc-browser> is required');
      const date = arg('--date') ?? new Date().toISOString().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('--date must be YYYY-MM-DD');
      const f = writeNew(path.join(dir, `b6-${date}-${pair}.json`), b6Skeleton(pair));
      console.log(`created ${path.relative(process.cwd(), f)}\nFill A1–A7 (true/false) and a2PxeSyncS (seconds) following docs/aztec/NEW_DEVICE_PAYMENT_CHECK.md, then run node scripts/closure/verify-evidence.mjs`);
    } else if (block === 'b8') {
      let status;
      const from = arg('--from');
      if (from) status = JSON.parse(fs.readFileSync(from, 'utf8'));
      else {
        const url = arg('--url') ?? STATUS_URL;
        const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
        if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
        status = await r.json();
      }
      const problems = statusProblems(status);
      if (problems.length) throw new Error(`not saved: ${problems.join('; ')}`);
      const day = String(status.measuredAt).slice(0, 10);
      const f = writeNew(path.join(dir, `b8-status-${day}.json`), status);
      const have = fs.readdirSync(dir).filter((x) => /^b8-status-\d{4}-\d{2}-\d{2}\.json$/.test(x)).length;
      console.log(`created ${path.relative(process.cwd(), f)} (${have}/7 days for K12)`);
    } else {
      console.error('usage: new-evidence.mjs b6 --pair <pair> | b8 [--url <status url>] [--from <file>]');
      process.exit(2);
    }
  } catch (e) {
    console.error(String(e?.message ?? e));
    process.exit(1);
  }
}
