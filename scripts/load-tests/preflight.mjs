#!/usr/bin/env node
/**
 * scripts/load-tests/preflight.mjs — B5 checks before the 40k-tab run (docs/ops/LOAD_TEST_40K.md §3).
 *
 *   node scripts/load-tests/preflight.mjs --base https://staging.example --sessions ./sessions.json \
 *        --tabs 40000 --mode live [--offline]
 *
 * Offline checks (always): staging-only target, enough distinct test sessions (≥ tabs / 4), the
 * budget of the code within plan. Online checks (unless --offline): /api/health answers, and for
 * --mode live one /api/chat/events stream says hello with mode "live" (flag on, Redis subscriber
 * up). Prints one line per check; exit 1 if any fails. Never prints session values.
 *
 * When every check passes it prints the exact k6 command for the run, with SUMMARY_FILE pointing at
 * docs/evidence/simultaneity/b5-<mode>-<date>.json (smoke runs write outside the evidence folder).
 *   --smoke         print the smoke-run command (step 1) instead
 *   --commit <sha>  recorded in the evidence (COMMIT=…)
 */
import fs from 'node:fs';
import path from 'node:path';
import { budget } from './budget.mjs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Same function as in scripts/load-tests/chat-tabs-40k.js (a test keeps them identical). */
export function isProductionTarget(url) {
  const host = (String(url).match(/^https?:\/\/([^/:?#]+)/i) || [])[1];
  if (!host) return false;
  const h = host.toLowerCase();
  if (h === 'ledgerchat.org' || h.endsWith('.ledgerchat.org')) return !/(^|[.-])(staging|stg|preview|loadtest)([.-]|$)/.test(h.slice(0, -'ledgerchat.org'.length));
  if (h.endsWith('.up.railway.app')) return /production/.test(h);
  return false;
}

/** The k6 command for a step of LOAD_TEST_40K.md §4, ready to paste. Session values never appear. */
export function k6Command({ base, sessionsFile, mode, tabs, smoke = false, date = new Date().toISOString().slice(0, 10), commit = '' }) {
  const summary = smoke ? `b5-smoke-${mode}.json` : `docs/evidence/simultaneity/b5-${mode}-${date}.json`;
  const env = [`BASE_URL=${base}`, `SESSIONS_FILE=${sessionsFile}`, `MODE=${mode}`, `TABS=${smoke ? 4 : tabs}`, ...(smoke ? ['SMOKE=1'] : []), `SUMMARY_FILE=${summary}`, ...(commit ? [`COMMIT=${commit}`] : [])];
  return `k6 run ${env.map((e) => `-e ${e}`).join(' ')} scripts/load-tests/chat-tabs-40k.js`;
}

export function offlineChecks({ base, sessions, tabs, mode, sessionsFile }) {
  const out = [];
  const ok = (name, pass, detail = '') => out.push({ name, pass: Boolean(pass), detail });
  ok('target is set', !!base, base ? '' : '--base is required');
  ok('target is not production', base && !isProductionTarget(base), base);
  ok('tabs is a positive integer', Number.isInteger(tabs) && tabs > 0, String(tabs));
  if (sessionsFile) {
    const abs = path.resolve(sessionsFile);
    const rel = path.relative(ROOT, abs);
    // Sessions are credentials of the test accounts: they must never end up in a commit.
    ok('sessions file is outside the repository', rel.startsWith('..') || path.isAbsolute(rel), rel.startsWith('..') || path.isAbsolute(rel) ? '' : `move it out of the repo: ${rel}`);
  }
  const list = Array.isArray(sessions) ? sessions.filter((s) => typeof s === 'string' && s.length > 0) : [];
  const distinct = new Set(list).size;
  ok('enough distinct test sessions', distinct >= Math.ceil(tabs / 4), `${distinct} distinct, need ≥ ${Math.ceil(tabs / 4)}`);
  ok('mode is poll or live', mode === 'poll' || mode === 'live', String(mode));
  const b = budget(tabs);
  ok('code budget within plan', b.withinPlan, `poll ${b.poll.perVisibleTab.toFixed(3)} req/s${b.live ? `, live ${b.live.perVisibleTab.toFixed(3)} req/s` : ''}`);
  if (mode === 'live') ok('event channel present in the code', !!b.live, b.live ? '' : 'lib/events/config.ts missing');
  return out;
}

async function onlineChecks({ base, session, mode }) {
  const out = [];
  const ok = (name, pass, detail = '') => out.push({ name, pass: Boolean(pass), detail });
  try {
    const r = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(10_000) });
    ok('/api/health answers', r.ok, `HTTP ${r.status}`);
  } catch (e) { ok('/api/health answers', false, String(e?.name || e)); }
  if (mode === 'live') {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 10_000);
    try {
      const r = await fetch(`${base}/api/chat/events`, { headers: { Cookie: `hl_session=${session}`, Accept: 'text/event-stream' }, signal: ac.signal });
      ok('event stream opens (flag on, signed in)', r.status === 200, `HTTP ${r.status}`);
      if (r.status === 200 && r.body) {
        const reader = r.body.getReader();
        let text = '';
        while (!text.includes('event: hello') && text.length < 4096) {
          const { value, done } = await reader.read();
          if (done) break;
          text += new TextDecoder().decode(value);
        }
        ok('stream says live (Redis subscriber up)', /event: hello\ndata: \{"mode":"live"\}/.test(text), text.match(/"mode":"(\w+)"/)?.[1] ?? 'no hello');
      }
    } catch (e) { ok('event stream opens (flag on, signed in)', false, String(e?.name || e)); }
    finally { clearTimeout(t); ac.abort(); }
  }
  return out;
}

// Entry check that also works on Windows ("D:\\…" in argv, "file:///D:/…" in import.meta.url).
const isMain = (() => {
  try { return fs.realpathSync(process.argv[1] ?? '') === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();

if (isMain) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const base = String(arg('--base', '')).replace(/\/+$/, '');
  const tabs = Number(arg('--tabs', 40000));
  const mode = arg('--mode', 'poll');
  const file = arg('--sessions', '');
  let sessions = [];
  try { sessions = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : []; } catch { sessions = []; }
  const results = offlineChecks({ base, sessions, tabs, mode, sessionsFile: file });
  if (!process.argv.includes('--offline') && results.every((r) => r.pass)) results.push(...(await onlineChecks({ base, session: sessions[0], mode })));
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
  const pass = results.every((r) => r.pass);
  if (pass) {
    console.log(`\nGO. Run (from the repository root):\n${k6Command({ base, sessionsFile: file, mode, tabs, smoke: process.argv.includes('--smoke'), commit: arg('--commit', '') })}`);
  } else {
    console.log('\nNO-GO: fix the FAIL lines; nothing has been sent to the target.');
  }
  process.exit(pass ? 0 : 1);
}
