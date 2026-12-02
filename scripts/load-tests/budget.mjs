#!/usr/bin/env node
/**
 * scripts/load-tests/budget.mjs — expected request rate of N open tabs, read from the code's own
 * timers (phase 4, 2 Dec 2026). No network, no dependencies:
 *
 *   node scripts/load-tests/budget.mjs 40000          table for 40,000 tabs (30 % hidden)
 *   node scripts/load-tests/budget.mjs 40000 --json   the same as JSON (used by the tests)
 *   node scripts/load-tests/budget.mjs 40000 --check  exit 1 if a visible tab exceeds the plan
 *                                                      (0.2 req/s polling, 0.06 req/s with the stream live)
 *
 * "live" is printed only when the event channel (lib/events/config.ts, phase 3) is in the tree.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Paths are relative to the repository, not to the folder the command is run from.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (f) => { const p = path.join(ROOT, f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : ''; };
const num = (src, re) => {
  const m = src.match(re);
  return m ? Number(m[1].replace(/_/g, '')) : null;
};
const minutes = (src, key) => {
  const m = src.match(new RegExp(`${key}: (\\d+) \\* 60_000`));
  return m ? Number(m[1]) * 60_000 : null;
};

export function budget(tabs = 40_000, hiddenShare = 0.3) {
  const chat = read('components/terminal/LedgerChatV2.tsx');
  const approver = read('components/link/DeviceKeyApprover.tsx');
  const welcomer = read('hooks/useCommunityWelcomer.ts');
  const t = {
    presence: num(read('hooks/useLedgerChatPresence.ts'), /const HEARTBEAT_INTERVAL_MS = ([\d_]+);/),
    devkeyVisible: num(approver, /export const POLL_VISIBLE_MS = ([\d_]+);/),
    devkeyHidden: num(approver, /export const POLL_HIDDEN_MS = ([\d_]+);/),
    settings: num(read('lib/wallet/SettingsEnginePXE.ts'), /export const SettingsEngine_REFRESH_MIN_MS = ([\d_]+);/),
    contacts: num(chat, /const stopReqPoll = every\(([\d_]+),/),
    inbox: num(chat, /const jitterMs = (\d+) \+ Math\.floor/),
    welcome: num(welcomer, /const EVERY_MS = ([\d_]+);/),
    welcomeHidden: num(welcomer, /const HIDDEN_EVERY_MS = ([\d_]+);/),
  };
  for (const [k, v] of Object.entries(t)) if (!v) throw new Error(`timer not found in the code: ${k}`);
  const r = (ms) => (ms ? 1000 / ms : 0);
  // Hidden tabs: no presence heartbeat, no badge or inbox polls (they return early when hidden).
  const visible = r(t.presence) + r(t.devkeyVisible) + r(t.settings) + r(t.contacts) + r(t.inbox) + r(t.welcome);
  const hidden = r(t.devkeyHidden) + r(t.settings) + r(t.welcomeHidden);
  const poll = { perVisibleTab: visible, perHiddenTab: hidden, total: tabs * ((1 - hiddenShare) * visible + hiddenShare * hidden) };

  const cfg = read('lib/events/config.ts');
  let live = null;
  if (cfg) {
    const f = { devkey: minutes(cfg, 'devkey'), settings: minutes(cfg, 'settings'), contacts: minutes(cfg, 'contacts'), inbox: minutes(cfg, 'inbox'), welcome: minutes(cfg, 'welcome') };
    const rotate = num(cfg, /export const ROTATE_MS = (\d+) \* 60_000/) * 60_000;
    const safety = Object.values(f).reduce((s, ms) => s + r(ms), 0);
    const reconnect = r(rotate * 0.8);
    const perVisibleTab = r(t.presence) + safety + reconnect;
    const perHiddenTab = safety + reconnect;
    live = { perVisibleTab, perHiddenTab, total: tabs * ((1 - hiddenShare) * perVisibleTab + hiddenShare * perHiddenTab), streams: tabs };
  }
  const limits = { pollPerVisibleTab: 0.2, livePerVisibleTab: 0.06 };
  const withinPlan = poll.perVisibleTab < limits.pollPerVisibleTab && (!live || live.perVisibleTab < limits.livePerVisibleTab);
  return { kind: 'hl-budget-evidence', v: 1, tabs, hiddenShare, timersMs: t, poll, live, limits, withinPlan };
}

// Entry check that also works on Windows ("D:\\…" in argv, "file:///D:/…" in import.meta.url).
const isMain = (() => {
  try { return fs.realpathSync(process.argv[1] ?? '') === fs.realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();

if (isMain) {
  const tabs = Number(process.argv[2] || 40_000);
  const out = budget(tabs);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(out));
  } else {
    const f = (x) => x.toFixed(3);
    console.log(`Tabs: ${tabs} (${out.hiddenShare * 100}% hidden)`);
    console.log(`poll mode: ${f(out.poll.perVisibleTab)} req/s per visible tab, ${f(out.poll.perHiddenTab)} hidden, total ≈ ${Math.round(out.poll.total)} req/s`);
    if (out.live) console.log(`live mode: ${f(out.live.perVisibleTab)} req/s per visible tab, ${f(out.live.perHiddenTab)} hidden, total ≈ ${Math.round(out.live.total)} req/s + ${out.live.streams} open streams`);
  }
  if (process.argv.includes('--check') && !out.withinPlan) {
    console.error(`over the plan: poll ${out.poll.perVisibleTab.toFixed(3)} (limit ${out.limits.pollPerVisibleTab})${out.live ? `, live ${out.live.perVisibleTab.toFixed(3)} (limit ${out.limits.livePerVisibleTab})` : ''}`);
    process.exit(1);
  }
}
