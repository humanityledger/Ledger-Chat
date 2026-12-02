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
 */
import fs from 'node:fs';
import { budget } from './budget.mjs';
import { fileURLToPath } from 'node:url';

export function offlineChecks({ base, sessions, tabs, mode }) {
  const out = [];
  const ok = (name, pass, detail = '') => out.push({ name, pass: Boolean(pass), detail });
  ok('target is set', !!base, base ? '' : '--base is required');
  ok('target is not production', base && !/^https?:\/\/(www\.)?ledgerchat\.org(\/|$)/i.test(base), base);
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
  const results = offlineChecks({ base, sessions, tabs, mode });
  if (!process.argv.includes('--offline') && results.every((r) => r.pass)) results.push(...(await onlineChecks({ base, session: sessions[0], mode })));
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
  process.exit(results.every((r) => r.pass) ? 0 : 1);
}
