#!/usr/bin/env node
/**
 * scripts/perf/bundle-budget.mjs — First Load JS per route from a production build (phase 0/8).
 *
 *   node scripts/perf/bundle-budget.mjs            print routes: raw, gzip and brotli bytes; top 20 chunks
 *   node scripts/perf/bundle-budget.mjs --record   write perf/bundle.json (used by the baseline)
 *   node scripts/perf/bundle-budget.mjs --check    exit 1 if a route in perf/budgets.json grew more than
 *                                                  its margin (budgets.json) or 5 KB (brotli) over its budget
 *
 * Reads .next/app-build-manifest.json and .next/build-manifest.json after `next build`.
 * Raising a budget means editing perf/budgets.json in the same PR, with the reason.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const NEXT = process.env.NEXT_DIR || '.next';

export function routes() {
  const app = fs.existsSync(path.join(NEXT, 'app-build-manifest.json')) ? JSON.parse(fs.readFileSync(path.join(NEXT, 'app-build-manifest.json'), 'utf8')).pages : {};
  const pages = fs.existsSync(path.join(NEXT, 'build-manifest.json')) ? JSON.parse(fs.readFileSync(path.join(NEXT, 'build-manifest.json'), 'utf8')) : { pages: {}, rootMainFiles: [] };
  const shared = [...(pages.rootMainFiles || []), ...(pages.polyfillFiles || [])];
  const out = {};
  for (const [route, files] of Object.entries(app)) {
    if (!route.endsWith('/page')) continue;
    out[route.replace(/\/page$/, '') || '/'] = [...new Set([...shared, ...files])].filter((f) => f.endsWith('.js'));
  }
  return out;
}

const sizeCache = new Map();
export function size(file) {
  if (sizeCache.has(file)) return sizeCache.get(file);
  const p = path.join(NEXT, file);
  if (!fs.existsSync(p)) return { raw: 0, gzip: 0, brotli: 0 };
  const buf = fs.readFileSync(p);
  const s = { raw: buf.length, gzip: zlib.gzipSync(buf, { level: 9 }).length, brotli: zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length };
  sizeCache.set(file, s);
  return s;
}

export function measure() {
  const r = routes();
  const perRoute = {};
  const chunkUse = new Map();
  for (const [route, files] of Object.entries(r)) {
    const t = { raw: 0, gzip: 0, brotli: 0 };
    for (const f of files) { const s = size(f); t.raw += s.raw; t.gzip += s.gzip; t.brotli += s.brotli; chunkUse.set(f, (chunkUse.get(f) || 0) + 1); }
    perRoute[route] = t;
  }
  const top = [...chunkUse.keys()].map((f) => ({ file: f, routes: chunkUse.get(f), ...size(f) })).sort((a, b) => b.brotli - a.brotli).slice(0, 20);
  return { routes: perRoute, topChunks: top };
}

export function overBudget(measured, budgets, { pct = 0.02, abs = 5 * 1024 } = {}) {
  const bad = [];
  for (const [route, b] of Object.entries(budgets.routes || {})) {
    const m = measured.routes[route];
    if (!m) continue;
    const limit = b.brotli + Math.max(b.brotli * pct, abs);
    if (m.brotli > limit) bad.push({ route, budget: b.brotli, now: m.brotli, limit: Math.round(limit) });
  }
  return bad;
}

// Works on Windows too: there argv[1] is "D:\\…" and import.meta.url is "file:///D:/…".
const isMain = (() => {
  try { return fs.realpathSync(process.argv[1] ?? '') === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();

if (isMain) {
  if (!fs.existsSync(NEXT)) { console.error(`${NEXT} not found: run next build first`); process.exit(2); }
  const m = measure();
  if (process.argv.includes('--record')) {
    fs.mkdirSync('perf', { recursive: true });
    fs.writeFileSync('perf/bundle.json', JSON.stringify(m, null, 2) + '\n');
  }
  if (process.argv.includes('--check')) {
    const budgets = JSON.parse(fs.readFileSync('perf/budgets.json', 'utf8'));
    const bad = overBudget(m, budgets, { pct: budgets.margin ?? 0.02 });
    for (const r of Object.keys(budgets.routes)) if (!m.routes[r]) console.warn(`::warning::${r} has a budget and is not in the build: take it out of perf/budgets.json`);
    for (const b of bad) console.error(`over budget: ${b.route} ${b.now} B brotli > ${b.limit} (budget ${b.budget})`);
    if (bad.length) console.error('Load what is not needed at once with next/dynamic, or raise the budget in perf/budgets.json and say why in the PR.');
    else console.log(`${Object.keys(budgets.routes).length} pages within their budget`);
    process.exit(bad.length ? 1 : 0);
  }
  for (const [r, t] of Object.entries(m.routes).sort((a, b) => b[1].brotli - a[1].brotli).slice(0, 25)) console.log(`${r.padEnd(40)} ${(t.brotli / 1024).toFixed(1)} KB br  ${(t.gzip / 1024).toFixed(1)} KB gz  ${(t.raw / 1024).toFixed(1)} KB raw`);
}
