// scripts/ui/glass-tabs.mjs: the glass drop of every tab bar, dragged and photographed in WebKit (Safari's
// engine) and Chromium, on a phone and on a computer (components/ui/GlassTabs.tsx, 22 Dec 2026).
//   node scripts/ui/glass-tabs.mjs <baseUrl> <outDir>
// Needs a build with NEXT_PUBLIC_E2E_HARNESS=1 (it serves /chat?e2e=glass). ENGINES=chromium runs one engine;
// CHROME and PLAYWRIGHT point to a browser and a Playwright that are not installed in the repo.
// Fails if a drop is off its tab, if its labels vanish while it is held (a filter that did not load), if a
// drag opens the wrong tab, if the page slides sideways or if there is an error. Frame times are reported.
import fs from 'node:fs';
import path from 'node:path';
const { chromium, webkit, devices } = await import(process.env.PLAYWRIGHT || 'playwright');

const base = process.argv[2] || 'http://localhost:3100';
const out = process.argv[3] || 'glass-shots';
fs.mkdirSync(out, { recursive: true });
const want = (process.env.ENGINES || 'webkit,chromium').split(',');
const SETUPS = [
  ['webkit', webkit, 'iphone-15', devices['iPhone 15']],
  ['webkit', webkit, 'ipad-pro-11', devices['iPad Pro 11']],
  ['webkit', webkit, 'desktop', { viewport: { width: 1440, height: 900 } }],
  ['chromium', chromium, 'pixel-7', devices['Pixel 7']],
  ['chromium', chromium, 'small', { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2 }],
  ['chromium', chromium, 'desktop', { viewport: { width: 1440, height: 900 } }],
].filter(([n]) => want.includes(n));
let failed = 0;

for (const [name, engine, device, { defaultBrowserType: _d, ...opts }] of SETUPS) {
  const browser = await engine.launch(name === 'chromium' && process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {});
  const ctx = await browser.newContext(opts);
  // The level is fixed: what is tested here is the full glass, not what this machine would be given.
  await ctx.addInitScript(() => { try { sessionStorage.setItem('hl.lg.tier', 'full'); } catch { /* blocked */ } });
  // Without a server behind, the app would put its maintenance notice over the page after a few seconds.
  await ctx.route('**/api/status/summary**', (r) => r.fulfill({ status: 503, body: '{}' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  const check = (what, ok, more = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${device}: ${what} ${more}`); };
  await page.goto(`${base}/chat?e2e=glass`, { waitUntil: 'load', timeout: 60_000 });
  await page.waitForSelector('[data-harness-ready]', { timeout: 30_000 });
  await page.waitForTimeout(1200);
  const state = async () => JSON.parse(await page.locator('[data-testid="state"]').textContent());
  // An upright iPad has the dock, not the rail (data-hl-device, app/layout.tsx): asked of the page, not guessed by width.
  const wide = await page.locator('[data-hl-rail]').isVisible();

  const off = await page.evaluate(() => [...document.querySelectorAll('[data-lg-tabs]')].filter((b) => b.offsetWidth).map((b) => {
    const on = b.querySelector(':scope > :is([aria-selected="true"], [aria-pressed="true"], [aria-current="page"])').getBoundingClientRect();
    const l = b.querySelector('.lg-tabs__lens').getBoundingClientRect();
    return Math.max(Math.abs(on.left - l.left), Math.abs(on.top - l.top), Math.abs(on.width - l.width), Math.abs(on.height - l.height));
  }));
  check(`${off.length} drops rest exactly on their tab`, off.length >= 4 && off.every((d) => d < 0.6), JSON.stringify(off));
  await page.screenshot({ path: path.join(out, `${name}-${device}-rest.png`) });

  /** Pixels inside the drop far from its own colour: its label, dark on pearl or white on ink. */
  const ink = async (sel) => {
    const b = await page.locator(`${sel} > .lg-tabs__lens`).boundingBox();
    const png = (await page.screenshot({ clip: { x: b.x + 6, y: b.y + 6, width: b.width - 12, height: b.height - 12 } })).toString('base64');
    return page.evaluate(async (src) => {
      const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode();
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
      const g = c.getContext('2d'); g.drawImage(i, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; const l = [];
      for (let k = 0; k < d.length; k += 4) l.push(d[k] + d[k + 1] + d[k + 2]);
      const own = [...l].sort((p, q) => p - q)[l.length >> 1];
      return l.filter((v) => Math.abs(v - own) > 300).length;
    }, png);
  };
  const drag = async (sel, from, to, axis = 'x', shot = '') => {
    const b = await page.locator(sel).boundingBox();
    const at = (t) => (axis === 'x' ? [b.x + b.width * t, b.y + b.height / 2] : [b.x + b.width / 2, b.y + b.height * t]);
    await page.mouse.move(...at(from)); await page.mouse.down();
    for (let i = 1; i <= 14; i++) await page.mouse.move(...at(from + ((to - from) * i) / 14));
    await page.waitForTimeout(450);
    const held = await page.locator(sel).evaluate((e) => ({ on: e.hasAttribute('data-lg-held'), bent: !!e.querySelector('.lg-tabs__glass').style.filter }));
    const inside = await ink(sel);
    if (shot) await page.screenshot({ path: path.join(out, `${name}-${device}-${shot}.png`) });
    await page.mouse.up(); await page.waitForTimeout(1100);
    // The same label at rest is the measure: bent and enlarged it keeps at least half of it.
    const rest = await ink(sel);
    return { ...held, inside, rest, label: rest > 15 && inside > rest / 2 };
  };

  let r = await drag('.ld-segmented', 0.15, 0.5, 'x', 'segmented');
  check('a drag lifts the drop, with its label inside', r.on && r.label, JSON.stringify(r));
  check('and opens the tab it is let go on', (await state()).seg === 'b', JSON.stringify(await state()));
  r = await drag('.ld-segmented', 0.5, 0.84);
  check('the second time the rim bends the light, and the label is still there', r.on && r.bent && r.label && (await state()).seg === 'c', JSON.stringify(r));
  if (wide) {
    const rail = '[data-hl-rail]';
    const [first, last] = await page.evaluate((s) => { const n = document.querySelector(s).getBoundingClientRect(); return ['chats', 'updates'].map((id) => { const b = document.querySelector(`[data-rail-tab="${id}"]`).getBoundingClientRect(); return (b.top + b.height / 2 - n.top) / n.height; }); }, rail);
    r = await drag(rail, first, last, 'y', 'rail');
    check('the rail of wide screens too, downwards', r.on && r.label && (await state()).rail === 'updates', JSON.stringify([r, await state()]));
  } else {
    r = await drag('.lg-dock', 0.16, 0.5, 'x', 'dock');
    check('the dock of the phone', r.on && r.label && (await state()).tab === 'calls', JSON.stringify([r, await state()]));
  }
  await drag('[data-testid="refuses"]', 0.25, 0.75); await page.waitForTimeout(400);
  const back = await page.locator('[data-testid="refuses"]').evaluate((b) => Math.abs(b.querySelector('[aria-selected="true"]').getBoundingClientRect().left - b.querySelector('.lg-tabs__lens').getBoundingClientRect().left));
  check('comes back when the page refuses the tab', back < 0.6, String(back));

  const scroll = (tier) => page.evaluate(async (tier) => {
    document.documentElement.setAttribute('data-lg-tier', tier);
    await new Promise((r) => { setTimeout(r, 300); });
    const l = document.querySelector('[data-testid="list"]'); const f = []; let p = 0;
    for (let i = 0; i < 120; i++) { l.scrollTop += 24; const t = await new Promise(requestAnimationFrame); if (p) f.push(t - p); p = t; }
    f.sort((a, b) => a - b); return { median: +f[f.length >> 1].toFixed(1), p95: +f[Math.floor(f.length * 0.95)].toFixed(1) };
  }, tier);
  // Each level, so what the glass costs can be told from what the machine costs. Up first, then down again.
  const frames = {};
  for (const tier of ['solid', 'lite', 'full']) {
    await page.evaluate(() => { document.querySelector('[data-testid="list"]').scrollTop = 0; });
    frames[tier] = await scroll(tier);
  }
  console.log(`     ${name} ${device}: scrolling under the glass, ms per frame ${JSON.stringify(frames)}`);
  if (!wide) {
    check('the dock draws in while the list goes down', await page.locator('[data-hl-dock]').evaluate((d) => d.hasAttribute('data-mini')));
    await page.waitForTimeout(500); await page.screenshot({ path: path.join(out, `${name}-${device}-scrolled.png`) });
    await page.evaluate(async () => { const l = document.querySelector('[data-testid="list"]'); for (let i = 0; i < 6; i++) { l.scrollTop -= 20; await new Promise(requestAnimationFrame); } });
    await page.waitForTimeout(150);
    check('and comes back when it goes up', !(await page.locator('[data-hl-dock]').evaluate((d) => d.hasAttribute('data-mini'))));
  }
  check('nothing slides sideways', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
}
console.log(failed ? `${failed} check(s) failed` : 'all good');
process.exit(failed ? 1 : 0);
