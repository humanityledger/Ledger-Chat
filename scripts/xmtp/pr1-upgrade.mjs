#!/usr/bin/env node
/**
 * scripts/xmtp/pr1-upgrade.mjs — B3 in one command, for the person with npm access
 * (docs/xmtp/SDK_UPGRADE_PR1.md §3, 2 Dec 2026).
 *
 *   node scripts/xmtp/pr1-upgrade.mjs --list           the last published versions (read-only)
 *   node scripts/xmtp/pr1-upgrade.mjs 7.1.0 --dry-run  prints every step, runs nothing
 *   node scripts/xmtp/pr1-upgrade.mjs 7.1.0            runs them and stops at the first NO-GO
 *
 * Steps (same flags as CI: --legacy-peer-deps): exact install → check-sdk --release --out (writes b3-sdk.json) → tsc → targeted vitest →
 * verify-evidence (K1 must be PASS). It never commits, pushes or deletes anything: at the end it
 * prints the git commands for GO, or the rollback commands for NO-GO. Full logs of each step go
 * to the OS temp folder; only the last lines of a failing step are printed.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const PKG = '@xmtp/browser-sdk';
export const EVIDENCE = 'docs/evidence/simultaneity/b3-sdk.json';
export const TEST_DIRS = ['test/unit/xmtp', 'test/unit/sync', 'test/unit/events', 'test/unit/communities', 'test/unit/flags', 'test/unit/closure'];

/** An exact x.y.z (pre-release allowed for a dry run, but check-sdk --release will refuse it). */
export function validVersion(v) {
  return typeof v === 'string' && /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(v);
}

/** The steps, as data, so the runbook and the tests read the same commands. */
export function plan(version) {
  if (!validVersion(version)) throw new Error(`need an exact version like 7.1.0, got ${version ?? 'nothing'}`);
  return [
    { id: 'install', title: `npm install ${PKG}@${version} --save-exact --legacy-peer-deps`, cmd: 'npm', args: ['install', `${PKG}@${version}`, '--save-exact', '--legacy-peer-deps'] },
    { id: 'gate', title: `node scripts/xmtp/check-sdk.mjs --release --out ${EVIDENCE}`, cmd: process.execPath, args: ['scripts/xmtp/check-sdk.mjs', '--release', '--out', EVIDENCE] },
    { id: 'tsc', title: 'node node_modules/typescript/bin/tsc --noEmit', cmd: process.execPath, args: ['node_modules/typescript/bin/tsc', '--noEmit'] },
    { id: 'vitest', title: `npx vitest run ${TEST_DIRS.join(' ')} --reporter=dot`, cmd: 'npx', args: ['vitest', 'run', ...TEST_DIRS, '--reporter=dot'] },
    { id: 'k1', title: 'node scripts/closure/verify-evidence.mjs --json  (K1 must be PASS)', cmd: process.execPath, args: ['scripts/closure/verify-evidence.mjs', '--json'], k1: true },
  ];
}

export function goCommands(version) {
  return [
    `git checkout -b claude/pr1-xmtp-sdk-${version}`,
    `git add package.json package-lock.json ${EVIDENCE}`,
    `git commit -m "deps: @xmtp/browser-sdk ${version} (PR-1, B3)"`,
    'git push -u origin HEAD   # then open the PR with the version, wasm-bindings and enum values printed above',
  ];
}

export function rollbackCommands() {
  return [
    'git checkout -- package.json package-lock.json',
    `node -e "require('fs').rmSync('${EVIDENCE}', { force: true })"   # a local NO-GO is not evidence`,
    'npm ci --legacy-peer-deps',
  ];
}

/** K1 status from verify-evidence --json output (exit 1 is expected while other criteria are PENDING). */
export function k1Status(stdout) {
  try { return JSON.parse(stdout).criteria.find((c) => c.id === 'K1') ?? null; } catch { return null; }
}

function run(step, logDir) {
  const r = spawnSync(step.cmd, step.args, { encoding: 'utf8', shell: process.platform === 'win32' && !path.isAbsolute(step.cmd), maxBuffer: 64 * 1024 * 1024 });
  const log = path.join(logDir, `${step.id}.log`);
  fs.writeFileSync(log, `${r.stdout ?? ''}\n${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`);
  return { ...r, log };
}

const tail = (s, n = 25) => String(s ?? '').trimEnd().split('\n').slice(-n).join('\n');

const isMain = (() => {
  try { return fs.realpathSync(process.argv[1] ?? '') === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();

if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes('--list')) {
    const r = spawnSync('npm', ['view', PKG, 'versions', '--json'], { encoding: 'utf8', shell: process.platform === 'win32' });
    if (r.status !== 0) { console.error(tail(r.stderr)); process.exit(1); }
    const all = JSON.parse(r.stdout);
    console.log((Array.isArray(all) ? all : [all]).filter((v) => !v.includes('-')).slice(-10).join('\n'));
    console.log('Pick the latest stable ≥ 7.0.0 and run: node scripts/xmtp/pr1-upgrade.mjs <x.y.z>');
    process.exit(0);
  }
  const version = args.find((a) => !a.startsWith('--'));
  let steps;
  try { steps = plan(version); } catch (e) { console.error(String(e.message)); process.exit(2); }
  if (!fs.existsSync('package.json') || !fs.existsSync('scripts/xmtp/check-sdk.mjs')) {
    console.error('run this from the repository root');
    process.exit(2);
  }
  if (args.includes('--dry-run')) {
    steps.forEach((s, i) => console.log(`${i + 1}. ${s.title}`));
    console.log('\nGO →');
    for (const c of goCommands(version)) console.log(`   ${c}`);
    console.log('NO-GO →');
    for (const c of rollbackCommands()) console.log(`   ${c}`);
    process.exit(0);
  }
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr1-'));
  for (const [i, s] of steps.entries()) {
    process.stdout.write(`${i + 1}/${steps.length} ${s.title} … `);
    const r = run(s, logDir);
    let ok = r.status === 0;
    if (s.k1) {
      const k1 = k1Status(r.stdout);
      ok = k1?.status === 'PASS';
      if (k1) r.stderr = `K1 ${k1.status}: ${k1.detail}`;
    }
    if (s.id === 'gate') console.log(`\n${tail(r.stdout, 12)}`);
    if (!ok) {
      console.log(`NO-GO\n${tail(`${r.stdout ?? ''}\n${r.stderr ?? ''}`)}\nfull log: ${r.log}\n\nRollback:`);
      for (const c of rollbackCommands()) console.log(`   ${c}`);
      process.exit(1);
    }
    if (s.id !== 'gate') console.log('ok');
  }
  console.log(`\nGO: ${PKG} ${version} passes B3. ${EVIDENCE} is written. Next:`);
  for (const c of goCommands(version)) console.log(`   ${c}`);
  console.log('Then rollout phase 0 (flag unset) for 24 h: docs/xmtp/SDK_UPGRADE_PR1.md §4.');
  process.exit(0);
}
