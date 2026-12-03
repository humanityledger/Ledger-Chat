#!/usr/bin/env node
/**
 * scripts/perf/baseline.mjs — phase 0 lab baseline with Playwright (Chromium), on a production
 * build with NEXT_PUBLIC_E2E_HARNESS=1 and NEXT_PUBLIC_PERF_PROBE=1 (.github/workflows/perf-baseline.yml).
 *
 *   node scripts/perf/baseline.mjs <baseUrl> [outFile]       RUNS=15 by default (protocol §1), 2 warm-ups dropped
 *
 * Mobile profile: 4× CPU slowdown, slow 4G (400 ms RTT, 400 kbit/s down) through CDP; cold cache per run.
 * Per route (/, /fees, /docs, and /chat through the payments harness, which needs no real account):
 *   LCP, CLS, TBT (long tasks after FCP, until load + 3 s), and INP proxy (the longest event timing
 *   of one click) — medians and IQR over the runs.
 * Chat only: JS heap after GC at rest, after 60 s open, and LedgerChatV2 renders while typing
 * 20 characters (window.__hlRenders, lib/perf/render-count.ts).
 * Not measurable in the harness (one simulated peer, no camera, no real wallet): ten conversations,
 * a two-browser video call, the private wallet. They are written as null with the reason.
 */
import fs from 'node:fs';
import { chromium } from 'playwright';
import { median, iqr } from './stats.mjs';

const base = (process.argv[2] || 'http://localhost:3100').replace(/\/+$/, '');
const outFile = process.argv[3] || 'perf/baseline.json';
const RUNS = Number(process.env.RUNS || 15);
const WARM = 2;
const ROUTES = { '/': '/', '/fees': '/fees', '/docs': '/docs', '/chat': '/chat?e2e=payments&as=alice' };

const VITALS = `
  window.__v = { lcp: 0, cls: 0, longtasks: [], fcp: 0, events: [] };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__v.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.longtasks.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__v.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.events.push(e.duration); }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
`;

async function mobile(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (400 * 1024) / 8 });
  return cdp;
}

async function vitalsRun(browser, path) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.6, isMobile: true, hasTouch: true });
  await ctx.addInitScript(VITALS);
  const page = await ctx.newPage();
  await mobile(page);
  await page.goto(base + path, { waitUntil: 'load', timeout: 120_000 });
  await page.waitForTimeout(3000);
  await page.mouse.click(200, 400).catch(() => {});
  await page.waitForTimeout(500);
  const v = await page.evaluate(() => window.__v);
  await ctx.close();
  const tbt = v.longtasks.filter(([s]) => s >= v.fcp).reduce((t, [, d]) => t + Math.max(0, d - 50), 0);
  return { lcp: v.lcp, cls: v.cls, tbt, inp: v.events.length ? Math.max(...v.events) : 0 };
}

const heap = (page) => page.evaluate(() => { if (window.gc) window.gc(); return performance.memory ? performance.memory.usedJSHeapSize : null; });

async function chatRun(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + ROUTES['/chat'], { waitUntil: 'networkidle', timeout: 120_000 });
  await page.waitForSelector('[data-testid="payments-harness"]', { timeout: 60_000 });
  await page.waitForTimeout(2000);
  const rest = await heap(page);
  const box = page.getByRole('textbox', { name: 'Message' }).first();
  let renders = null;
  if (await box.count()) {
    const before = await page.evaluate(() => (window.__hlRenders || {}).LedgerChatV2 || 0);
    await box.click();
    await box.pressSequentially('abcdefghijklmnopqrst', { delay: 60 });
    await page.waitForTimeout(500);
    renders = (await page.evaluate(() => (window.__hlRenders || {}).LedgerChatV2 || 0)) - before;
  }
  await page.waitForTimeout(Number(process.env.IDLE_MS || 60_000));
  const idle = await heap(page);
  await ctx.close();
  return { heapRest: rest, heapAfterIdle: idle, rendersTyping20: renders };
}

const summarise = (xs) => { const v = xs.filter((x) => typeof x === 'number'); return v.length ? { median: median(v), iqr: iqr(v), n: v.length, samples: v } : null; };

const browser = await chromium.launch({ args: ['--js-flags=--expose-gc', '--enable-precise-memory-info'] });
const result = { measuredAt: new Date().toISOString(), base, runs: RUNS, warmups: WARM, chromium: browser.version(), node: process.version, profile: 'mobile: 4x CPU, 400 ms RTT, 400 kbit/s, cold cache', routes: {}, chat: {} };
try {
  for (const [name, path] of Object.entries(ROUTES)) {
    const runs = [];
    for (let i = 0; i < RUNS + WARM; i++) {
      const r = await vitalsRun(browser, path).catch((e) => ({ error: String(e.message).slice(0, 120) }));
      if (i >= WARM) runs.push(r);
    }
    result.routes[name] = Object.fromEntries(['lcp', 'cls', 'tbt', 'inp'].map((k) => [k, summarise(runs.map((r) => r[k]))]));
    result.routes[name].errors = runs.filter((r) => r.error).map((r) => r.error);
    console.log(name, JSON.stringify(Object.fromEntries(['lcp', 'cls', 'tbt', 'inp'].map((k) => [k, result.routes[name][k]?.median]))));
  }
  const chatRuns = [];
  for (let i = 0; i < Math.max(3, Math.round(RUNS / 3)); i++) chatRuns.push(await chatRun(browser).catch((e) => ({ error: String(e.message).slice(0, 120) })));
  for (const k of ['heapRest', 'heapAfterIdle', 'rendersTyping20']) result.chat[k] = summarise(chatRuns.map((r) => r[k]));
  result.chat.notMeasuredInHarness = {
    tenConversations: 'the payments harness has one simulated peer',
    videoCall2min: 'needs two browsers with real media and a peer connection',
    privateWalletOpenClose5: 'the harness wallet is simulated; the real PXE is not loaded',
  };
  console.log('chat', JSON.stringify({ heapRest: result.chat.heapRest?.median, heapAfterIdle: result.chat.heapAfterIdle?.median, rendersTyping20: result.chat.rendersTyping20?.median }));
} finally {
  await browser.close();
}
fs.mkdirSync('perf', { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(result, null, 2) + '\n');
