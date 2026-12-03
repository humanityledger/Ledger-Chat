#!/usr/bin/env node
/**
 * scripts/perf/inventory.mjs — static inventory for phase 2 (timers, listeners, unbounded maps,
 * object URLs, synchronous storage). Reads the source only; nothing runs.
 *
 *   node scripts/perf/inventory.mjs            writes perf/inventory.json and prints a summary
 *   node scripts/perf/inventory.mjs --check    exit 1 if a file adds listeners/object URLs it never removes
 *                                              and is not listed in perf/inventory-allow.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOTS = ['app', 'components', 'hooks', 'lib'];
const PATTERNS = {
  setInterval: /\bsetInterval\s*\(/g,
  clearInterval: /\bclearInterval\s*\(/g,
  setTimeout: /\bsetTimeout\s*\(/g,
  addEventListener: /\.addEventListener\s*\(/g,
  removeEventListener: /\.removeEventListener\s*\(/g,
  onceListener: /\{\s*once\s*:\s*true/g,
  abortSignal: /\bsignal\s*:\s*[a-zA-Z_.]+/g,
  newMap: /\bnew\s+(?:Map|Set)\s*[<(]/g,
  createObjectURL: /URL\.createObjectURL\s*\(/g,
  revokeObjectURL: /URL\.revokeObjectURL\s*\(/g,
  localStorageSet: /localStorage\.setItem\s*\(/g,
  requestAnimationFrame: /\brequestAnimationFrame\s*\(/g,
  useState: /\buseState\s*[<(]/g,
  useEffect: /\buseEffect\s*\(/g,
  useRef: /\buseRef\s*[<(]/g,
  useMemo: /\buseMemo\s*\(/g,
  useCallback: /\buseCallback\s*\(/g,
  reactMemo: /\b(?:React\.)?memo\s*\(/g,
};

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?|mjs)$/.test(e.name) && !/\.(test|spec)\./.test(e.name)) out.push(p);
  }
  return out;
}

const lineOf = (src, idx) => src.slice(0, idx).split('\n').length;

export function inventory(roots = ROOTS) {
  const files = {};
  for (const f of roots.flatMap((r) => walk(r))) {
    const src = fs.readFileSync(f, 'utf8');
    const counts = {};
    for (const [k, re] of Object.entries(PATTERNS)) counts[k] = (src.match(re) || []).length;
    if (!Object.values(counts).some(Boolean)) continue;
    counts.lines = src.split('\n').length;
    files[f] = counts;
  }
  const total = {};
  for (const c of Object.values(files)) for (const [k, v] of Object.entries(c)) total[k] = (total[k] || 0) + v;
  const suspects = Object.entries(files)
    .filter(([, c]) => c.addEventListener > c.removeEventListener + c.onceListener + c.abortSignal || c.createObjectURL > c.revokeObjectURL || c.setInterval > c.clearInterval)
    .map(([f, c]) => ({
      file: f,
      listeners: c.addEventListener - c.removeEventListener - c.onceListener - c.abortSignal,
      objectURLs: c.createObjectURL - c.revokeObjectURL,
      intervals: c.setInterval - c.clearInterval,
    }));
  return { files, total, suspects };
}

/** setInterval and addEventListener sites of one file, with line and the line's text. */
export function sites(file) {
  const src = fs.readFileSync(file, 'utf8');
  const out = [];
  for (const k of ['setInterval', 'addEventListener', 'removeEventListener', 'createObjectURL', 'revokeObjectURL']) {
    for (const m of src.matchAll(PATTERNS[k])) out.push({ kind: k, line: lineOf(src, m.index), text: src.split('\n')[lineOf(src, m.index) - 1].trim().slice(0, 140) });
  }
  return out.sort((a, b) => a.line - b.line);
}

// Works on Windows too: there argv[1] is "D:\\…" and import.meta.url is "file:///D:/…".
const isMain = (() => {
  try { return fs.realpathSync(process.argv[1] ?? '') === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();

if (isMain) {
  const inv = inventory();
  const chat = 'components/terminal/LedgerChatV2.tsx';
  const out = { generatedFrom: 'static source scan (scripts/perf/inventory.mjs)', total: inv.total, chat: inv.files[chat], chatSites: fs.existsSync(chat) ? sites(chat) : [], suspects: inv.suspects };
  if (process.argv.includes('--check')) {
    const allowFile = 'perf/inventory-allow.json';
    const allow = fs.existsSync(allowFile) ? JSON.parse(fs.readFileSync(allowFile, 'utf8')) : {};
    const bad = inv.suspects.filter((s) => !(s.file in allow));
    for (const s of bad) console.error(`unbalanced: ${s.file} listeners ${s.listeners} objectURLs ${s.objectURLs} intervals ${s.intervals}`);
    process.exit(bad.length ? 1 : 0);
  }
  fs.mkdirSync('perf', { recursive: true });
  fs.writeFileSync('perf/inventory.json', JSON.stringify(out, null, 2) + '\n');
  const c = inv.files[chat] || {};
  console.log(`LedgerChatV2: ${c.lines} lines, ${c.useState} useState, ${c.useEffect} useEffect, ${c.useRef} useRef, ${c.useMemo} useMemo, ${c.reactMemo} memo, ${c.setInterval} setInterval, ${c.setTimeout} setTimeout, ${c.addEventListener}/${c.removeEventListener} add/removeEventListener, ${c.newMap} new Map/Set, ${c.localStorageSet} localStorage.setItem`);
  console.log(`whole app: ${inv.total.setInterval} setInterval, ${inv.total.addEventListener}/${inv.total.removeEventListener} listeners, ${inv.total.createObjectURL}/${inv.total.revokeObjectURL} object URLs; ${inv.suspects.length} files unbalanced`);
}
