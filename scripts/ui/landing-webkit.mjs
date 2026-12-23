// scripts/ui/landing-webkit.mjs: scrolls the landing like a finger, down and back up, on an
// iPhone 15 (WebKit, Safari's engine), a Pixel 7 (Chromium) and a desktop, and fails on any
// screen where nothing is visible (reported 19/11/2026: white past the first film on phones).
// On the phones it also checks every position the instant it is reached, before the scroll loop
// has run a frame (what a real finger flick shows), and loads the page's late code slowly, as a
// mobile network does, so a phone that has not loaded yet can never leave a white screen.
// Package 0 (19/11/2026) adds three checks the DOM probe cannot make:
//   - pixels: each settled screen is captured and fails when 99.5 % or more of it below the
//     navigation is white. A blank screen is ~100 % white; the page is white by design and a
//     text-only scene on desktop measured 98.7 % (CI, 19/11/2026), so a lower threshold flags it;
//   - Chromium (Pixel 7): real touch flicks with momentum (CDP Input.synthesizeScrollGesture),
//     captured the moment each flick ends, down and back up;
//   - WebKit (iPhone 15): the viewport grows by 80 px half way down and shrinks half way up, as
//     the browser bars do when they hide and show.
// The phone landing (components/landing/mobile, 19/11/2026) added, on the phones only (the tree
// check is now the one-tree check below, 16/12/2026):
//   - the tree: / gets the one landing (data-site="public") with an iPhone and a desktop user
//     agent, and no shared cache can mix the two (Vary: User-Agent, or a private response);
//   - Pixel 7 (Chromium, CPU throttled 4x, real touch flicks down and up), three passes: no long animation
//     frame over 50 ms in most of them, rAF interval p95 at or below 1.5x the frame interval, no layout shift, no
//     non-passive touchstart / touchmove / wheel listener on window, document or body, and layout
//     work in the trace bounded by the number of sections;
//   - both say where their eight slowest frames were (`slowest`): reported, not judged;
//   - iPhone 15 (WebKit), five passes: the middle rAF interval p95 at or below 2.5 times what the same machine
//     takes to scroll the page hidden (40 ms at least), layout shifts and long tasks where WebKit reports them
//     (23/12/2026; it was one pass and 1.5x its frame interval).
//   node scripts/ui/landing-webkit.mjs <baseUrl> <outDir>
import { chromium, webkit, devices } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:3100';
const out = process.argv[3] || 'landing-shots';
fs.mkdirSync(out, { recursive: true });
const RUNS = [
  ['webkit', webkit, 'iphone-15', devices['iPhone 15'], true],
  ['chromium', chromium, 'pixel-7', devices['Pixel 7'], true],
  ['webkit', webkit, 'desktop', { viewport: { width: 1440, height: 900 } }, false],
];
const SCROLLER = `(() => { for (let n = document.querySelector('[data-scene]')?.parentElement; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n; } return document.scrollingElement; })()`;
// Is anything visible? 60 points across the screen below the navigation (6 by 10: a 5 by 4 grid
// fell between the lines of a short caption and called a screen with text on it blank, CI
// 16/12/2026); a point counts when the
// element there has text, is media, or has a non-white background, and every ancestor's opacity
// multiplied together is above 0.15.
const PROBE_FN = `() => {
  const vw = innerWidth, vh = innerHeight; let seen = 0; const why = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 10; j++) {
    const x = vw * (0.06 + 0.176 * i), y = 100 + (vh - 120) * (0.04 + 0.102 * j);
    // Every layer at the point, top first: an invisible layer on top (a scene fading in) must
    // not hide a visible one below it.
    let hit = null, top = null;
    for (const el of document.elementsFromPoint(x, y)) {
      if (!top) top = el;
      let op = 1; for (let n = el; n && n !== document.documentElement; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity || '1');
      if (op <= 0.15) continue;
      const cs = getComputedStyle(el);
      const text = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      const media = /^(IMG|VIDEO|CANVAS|svg|PICTURE|path|circle|rect)$/.test(el.tagName);
      // A gradient counts when one of its colours is neither near-white nor faint (the closing
      // card and the document in the sign-up film are dark gradients; the page washes are not).
      const strong = (c) => { const n = c.match(/[\\d.]+/g).map(Number); return (n[3] ?? 1) >= 0.5 && Math.min(n[0], n[1], n[2]) < 235; };
      const img = cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage : '';
      const bg = cs.backgroundColor && !/rgba?\\(255, 255, 255|rgba\\(0, 0, 0, 0\\)|transparent/.test(cs.backgroundColor)
        || (img && (!/gradient/.test(img) || (img.match(/rgba?\\([^)]*\\)/g) || []).some(strong)));
      if (text || media || bg) { hit = el; break; }
    }
    if (hit) seen++; else if (why.length < 3 && top) why.push(top.tagName + '.' + String(top.className).slice(0, 40));
  }
  const pins = [...document.querySelectorAll('[data-scene]')].map((s) => { const r = s.getBoundingClientRect(); return { label: s.getAttribute('aria-label'), top: Math.round(r.top), bottom: Math.round(r.bottom), p: s.style.getPropertyValue('--p'), in: s.style.getPropertyValue('--in'), near: s.hasAttribute('data-near'), pinOp: getComputedStyle(s.firstElementChild).opacity }; }).filter((s) => s.top < vh && s.bottom > 0);
  return { seen, why, pins };
}`;
const PROBE = `(${PROBE_FN})()`;
// Scroll and look in the same task: the scroll loop's next frame has not run yet.
let PNG = null;
try { ({ PNG } = await import('pngjs')); } catch { /* pngjs is installed by the workflow; the pixel check is skipped without it */ }
/** Share of near-white pixels below the navigation (sampled), or null without pngjs. */
function whiteShare(buf, skipTop) {
  if (!PNG) return null;
  const img = PNG.sync.read(buf);
  let white = 0, all = 0;
  for (let y = skipTop; y < img.height; y += 4) for (let x = 0; x < img.width; x += 4) {
    const i = (img.width * y + x) << 2;
    all++;
    if (img.data[i] >= 245 && img.data[i + 1] >= 245 && img.data[i + 2] >= 245) white++;
  }
  return all ? white / all : null;
}
const WHITE_MAX = 0.995;
const FLICK = (y) => `(() => { (${SCROLLER}).scrollTop = ${y}; return (${PROBE_FN})(); })()`;

let blank = 0;
let slow = 0;
const report = [];

/* ── Phone landing checks ─────────────────────────────────────────────── */
const UA_IPHONE = devices['iPhone 15'].userAgent;
const UA_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
// One landing tree for every screen since 21/11/2026 (app/page.tsx, components/landing/site); the
// two trees this check used to tell apart (data-landing="mobile", data-scene) are gone. The
// document shell around it still differs by device (app/layout.tsx), so no shared cache may hand
// one device's page to another: Next 15.5 replaces any Vary the app sets on a page with its own,
// so the page is private instead (next.config.js). Either one keeps the variants apart.
for (const [name, ua] of [['iphone', UA_IPHONE], ['desktop', UA_DESKTOP]]) {
  const res = await fetch(base + '/', { headers: { 'user-agent': ua } }).catch((e) => ({ ok: false, error: e.message }));
  const html = res.ok ? await res.text() : '';
  const vary = res.headers?.get('vary') ?? '';
  const cacheControl = res.headers?.get('cache-control') ?? '';
  const site = html.includes('data-site="public"');
  const oldTree = html.includes('data-landing="mobile"') || html.includes('data-scene');
  const cacheSafe = /user-agent/i.test(vary) || /\b(private|no-store)\b/i.test(cacheControl);
  const ok = res.ok && site && !oldTree && cacheSafe;
  if (!ok) slow++;
  report.push({ check: 'tree', ua: name, ok, site, oldTree, cacheSafe, vary, cacheControl, acceptCH: res.headers?.get('accept-ch') ?? '' });
}

// Collected in the page while the finger moves: rAF gaps, long animation frames, layout shifts.
const PERF_START = `(() => {
  const P = window.__perf = { gaps: [], at: [], loaf: [], longtask: 0, shifts: 0, on: true, types: PerformanceObserver.supportedEntryTypes || [] };
  let last = performance.now();
  const tick = (t) => { if (!P.on) return; P.gaps.push(t - last); P.at.push([Math.round(t - last), Math.round(scrollY)]); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const obs = (type, fn) => { if (P.types.includes(type)) new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type }); };
  obs('long-animation-frame', (e) => P.loaf.push(Math.round(e.duration)));
  obs('longtask', () => { P.longtask++; });
  obs('layout-shift', (e) => { if (!e.hadRecentInput) P.shifts++; });
  return P.types;
})()`;
const PERF_STOP = `(() => { const P = window.__perf; P.on = false;
  const parts = [...document.querySelectorAll('main > section, main article, footer')].map((e) => { const r = e.getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY, e.id || String(e.className).split('_')[1] || e.tagName]; });
  const where = (y) => parts.filter((x) => x[0] < y + innerHeight && x[1] > y).map((x) => x[2]).slice(-2).join('+');
  const slowest = P.at.slice(2).sort((x, y) => y[0] - x[0]).slice(0, 8).map((x) => x[0] + ' ms at ' + x[1] + ' (' + where(x[1]) + ')'); const g = P.gaps.slice(2).sort((a, b) => a - b);
  const q = (x) => g.length ? g[Math.min(g.length - 1, Math.floor(g.length * x))] : 0;
  return { slowest, frames: g.length, median: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), loafOver50: P.loaf.filter((d) => d > 50), longtask: P.types.includes('longtask') ? P.longtask : 'n/a', shifts: P.types.includes('layout-shift') ? P.shifts : 'n/a', sections: document.querySelectorAll('[data-reveal]').length }; })()`;

async function nonPassiveListeners(cdp) {
  const bad = [];
  for (const expr of ['window', 'document', 'document.body']) {
    const { result } = await cdp.send('Runtime.evaluate', { expression: expr });
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId });
    for (const l of listeners) if (/^(touchstart|touchmove|wheel|mousewheel)$/.test(l.type) && !l.passive) bad.push(`${expr}:${l.type}`);
  }
  return bad;
}

/**
 * One pass says as much about the machine as about the page: on 23/12/2026 the same code gave a 95th percentile of 23 and of
 * 46 ms in WebKit within the same minute, and one run in seven had a single long frame in Chromium. So each phone scrolls
 * several times and the middle pass is judged; every pass is in the report.
 */
const middle = (passes) => [...passes].sort((a, b) => a.p95 - b.p95)[Math.floor(passes.length / 2)];
const CHROMIUM_PASSES = 3;
const WEBKIT_PASSES = 5;
/**
 * WebKit has no graphics card in CI, and one machine is slower than the next: the same page gave a middle pass of 34, 39 and 44
 * ms on three of them (23/12/2026). So the machine is measured too: the same scroll with the page hidden (EMPTY), and the
 * landing may take two and a half times that, or 40 ms where that is more.
 */
const WEBKIT_P95 = 40;
const WEBKIT_TIMES_EMPTY = 2.5;
const EMPTY_PASSES = 3;
const EMPTY = 'main, footer, main *, footer * { visibility: hidden !important }';

async function chromiumPerf(page, ctx, label) {
  const passes = [];
  for (let n = 0; n < CHROMIUM_PASSES; n++) passes.push(await chromiumPass(page, ctx));
  const r = middle(passes);
  const long = passes.filter((x) => x.loafOver50.length);
  const limits = { rafP95: +(1.5 * (r.median || 16.7)).toFixed(2), layout: 2 * r.sections + 4 };
  const layout = Math.max(...passes.map((x) => x.layout));
  const shifts = passes.reduce((n, x) => n + (typeof x.shifts === 'number' ? x.shifts : 0), 0);
  const fails = [];
  if (long.length > CHROMIUM_PASSES / 2) fails.push(`long animation frames over 50 ms in ${long.length} of ${CHROMIUM_PASSES} passes: ${long.map((x) => x.loafOver50.join(', ')).join(' | ')}`);
  if (r.p95 > limits.rafP95) fails.push(`rAF p95 ${r.p95} ms > ${limits.rafP95}`);
  if (shifts > 0) fails.push(`${shifts} layout shift(s)`);
  if (r.nonPassive.length) fails.push(`non-passive listeners: ${r.nonPassive.join(', ')}`);
  if (layout > limits.layout) fails.push(`${layout} layouts during the flicks > ${limits.layout}`);
  if (fails.length) slow++;
  report.push({ check: 'perf', run: label, ...r, passes: passes.map((x) => ({ p95: x.p95, loafOver50: x.loafOver50, layout: x.layout })), limits, fails });
}

/** Pixel 7, CPU 4x slower, real touch flicks down and back up, traced: one pass. */
async function chromiumPass(page, ctx) {
  const cdp = await ctx.newCDPSession(page);
  await page.evaluate('scrollTo(0, 0)');
  await page.waitForTimeout(600);
  const nonPassive = await nonPassiveListeners(cdp).catch((e) => [`check failed: ${e.message}`]);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const events = [];
  cdp.on('Tracing.dataCollected', (d) => { for (const e of d.value) if (e.name === 'Layout' || e.name === 'UpdateLayoutTree' || e.name === 'ScheduleStyleRecalculation') events.push(e.name); });
  const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.start', { categories: 'devtools.timeline', transferMode: 'ReportEvents' });
  await page.evaluate(PERF_START);
  for (const sign of [-1, 1]) for (let k = 0; k < 6; k++) {
    await cdp.send('Input.synthesizeScrollGesture', { x: 200, y: 500, yDistance: sign * 900, speed: 4000, gestureSourceType: 'touch', preventFling: false }).catch(() => undefined);
  }
  const r = await page.evaluate(PERF_STOP);
  await cdp.send('Tracing.end');
  await done;
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const layout = events.filter((n) => n === 'Layout').length;
  const style = events.filter((n) => n === 'UpdateLayoutTree').length;
  await cdp.detach().catch(() => undefined);
  return { ...r, layout, styleRecalc: style, nonPassive };
}

/** iPhone 15 (WebKit): the rAF gaps while the page is scrolled down and up, and what WebKit reports: one pass. */
async function webkitPass(page) {
  await page.evaluate('scrollTo(0, 0)');
  await page.waitForTimeout(400);
  await page.evaluate(PERF_START);
  const h = await page.evaluate('document.documentElement.scrollHeight - innerHeight');
  for (const target of [h, 0]) {
    for (let i = 1; i <= 24; i++) {
      await page.evaluate(`scrollTo(0, ${Math.round(target ? (h * i) / 24 : h - (h * i) / 24)})`);
      await page.waitForTimeout(50);
    }
  }
  return page.evaluate(PERF_STOP);
}

async function webkitPerf(page) {
  const passes = [];
  for (let n = 0; n < WEBKIT_PASSES; n++) passes.push(await webkitPass(page));
  const r = middle(passes);
  const hide = await page.addStyleTag({ content: EMPTY });
  await page.waitForTimeout(400);
  const empty = [];
  for (let n = 0; n < EMPTY_PASSES; n++) empty.push(await webkitPass(page));
  await hide.evaluate((el) => el.remove());
  const floor = middle(empty).p95;
  const limit = Math.round(Math.max(WEBKIT_P95, WEBKIT_TIMES_EMPTY * floor));
  const fails = [];
  if (r.p95 > limit) fails.push(`rAF p95 ${r.p95} ms > ${limit}, the middle of ${passes.map((x) => x.p95).join(', ')}; with the page hidden, ${floor}`);
  const shifts = passes.reduce((n, x) => n + (typeof x.shifts === 'number' ? x.shifts : 0), 0);
  if (shifts > 0) fails.push(`${shifts} layout shift(s)`);
  if (typeof r.longtask === 'number' && r.longtask > 0) fails.push(`${r.longtask} long task(s)`);
  if (fails.length) slow++;
  report.push({ check: 'perf', run: 'webkit-iphone-15', ...r, passes: passes.map((x) => x.p95), empty: empty.map((x) => x.p95), limits: { rafP95: limit }, fails });
}
for (const [bName, engine, dName, cfg, phone] of RUNS) {
  const { defaultBrowserType, ...opts } = cfg; // eslint-disable-line no-unused-vars
  const browser = await engine.launch();
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
  // A mobile network: code requested after the first load arrives 2.5 s late.
  let late = false;
  if (phone) await page.route('**/_next/static/chunks/**', async (route) => {
    if (late) await new Promise((r) => setTimeout(r, 2500));
    await route.continue();
  });
  await page.goto(base + '/', { waitUntil: 'networkidle', timeout: 60000 }).catch((e) => errors.push('goto ' + e.message));
  await page.waitForTimeout(1500);
  late = true;
  const geo = await page.evaluate(`(() => { const s = ${SCROLLER}; return { h: s.scrollHeight, vh: s.clientHeight, tag: s.tagName }; })()`);
  const step = Math.round(geo.vh * 0.4);
  const ys = [];
  for (let y = 0; y < geo.h - geo.vh; y += step) ys.push(y);
  const pass = [...ys, ...[...ys].reverse()];
  let shots = 0;
  const fail = (e) => ({ seen: -1, why: [String(e.message).slice(0, 80)], pins: [] });
  const resize = phone && bName === 'webkit';
  const baseSize = page.viewportSize();
  const dpr = opts.deviceScaleFactor || 1;
  const skipTop = Math.round(72 * dpr);
  const pixelCheck = async (label) => {
    const buf = await page.screenshot().catch(() => null);
    const w = buf ? whiteShare(buf, skipTop) : null;
    if (w !== null && w >= WHITE_MAX) {
      blank++;
      report.push({ browser: bName, device: dName, when: label, white: Number(w.toFixed(4)) });
      fs.writeFileSync(path.join(out, `${bName}-${dName}-white-${label}.png`), buf);
    }
  };
  for (const [n, y] of pass.entries()) {
    const dir = n < ys.length ? 'down' : 'up';
    if (resize && n === Math.floor(ys.length / 2)) await page.setViewportSize({ width: baseSize.width, height: baseSize.height + 80 });
    if (resize && n === ys.length + Math.floor(ys.length / 2)) await page.setViewportSize(baseSize);
    const checks = [];
    if (phone) checks.push(['flick', await page.evaluate(FLICK(y)).catch(fail)]);
    else await page.evaluate(`(${SCROLLER}).scrollTop = ${y}`);
    await page.waitForTimeout(180);
    checks.push(['settled', await page.evaluate(PROBE).catch(fail)]);
    for (const [when, r] of checks) {
      if (r.seen !== 0) continue;
      blank++;
      report.push({ browser: bName, device: dName, dir, y, when, ...r });
      if (shots++ < 6) await page.screenshot({ path: path.join(out, `${bName}-${dName}-blank-${dir}-${y}-${when}.png`) }).catch(() => undefined);
    }
    await pixelCheck(`${dir}-${y}`);
  }
  if (resize) await page.setViewportSize(baseSize);
  // Real touch flicks with momentum on the Android phone, captured as each flick ends.
  if (phone && bName === 'chromium') {
    const cdp = await ctx.newCDPSession(page);
    const top = () => page.evaluate(`(${SCROLLER}).scrollTop`);
    await page.evaluate(`(${SCROLLER}).scrollTop = 0`);
    for (const dirSign of [-1, 1]) {
      let prev = -1;
      for (let k = 0; k < 80; k++) {
        await cdp.send('Input.synthesizeScrollGesture', { x: 200, y: 500, yDistance: dirSign * 700, speed: 3500, gestureSourceType: 'touch', preventFling: false }).catch((e) => errors.push('gesture ' + e.message));
        const at = await top();
        const r = await page.evaluate(PROBE).catch(fail);
        if (r.seen === 0) { blank++; report.push({ browser: bName, device: dName, when: `touch-${dirSign < 0 ? 'down' : 'up'}`, y: at, ...r }); }
        await pixelCheck(`touch-${dirSign < 0 ? 'down' : 'up'}-${Math.round(at)}`);
        if (at === prev) break;
        prev = at;
      }
    }
  }
  // The phone tree's frame checks (after the white-screen pass, from the top of the page).
  if (phone && bName === 'chromium') await chromiumPerf(page, ctx, 'chromium-pixel-7');
  if (phone && bName === 'webkit') await webkitPerf(page);
  // The landing scrolls the document, never a nested element: a fixed body with an inner scroller
  // is what broke scrolling on iPhone and Android (19/11/2026).
  if (geo.tag !== 'HTML') { blank++; report.push({ browser: bName, device: dName, problem: `the page scrolls inside ${geo.tag}, not the document` }); }
  report.push({ browser: bName, device: dName, scroller: geo.tag, height: geo.h, steps: pass.length, errors: [...new Set(errors)].slice(0, 5) });
  await browser.close();
}
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
for (const r of report) console.log(JSON.stringify(r));
console.log(blank ? `FAIL: ${blank} blank screen(s)` : 'PASS: something visible on every screen, down and up');
console.log(slow ? `FAIL: ${slow} phone landing check(s) (one tree, or frames)` : 'PASS: one landing tree, and its frames on both phones');
process.exit(blank || slow ? 1 : 0);
