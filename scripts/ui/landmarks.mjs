#!/usr/bin/env node
/**
 * For whoever does not see the screen or does not use a mouse (26 Dec 2026): each page has one main region, the first press of Tab
 * finds «Skip to main content», that link goes into the region, and the region scrolls. With axe-core at hand, its rules too.
 *
 *   npm install --no-save playwright-core axe-core
 *   CHROME=/path/to/chrome node scripts/ui/landmarks.mjs http://localhost:3100 ["/ /connect …"]
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';

const base = process.argv[2] || 'http://localhost:3100';
const pages = (process.argv[3] || '/ /connect /chat?e2e=chatlist /chat?e2e=conversation /chat?e2e=settings /docs/overview /docs/privacy /play /security /trust /status /record /dashboard /brief /child-safety /account/delete /alpha /beta /agent/computer /u /lab /how-it-works').split(' ');
let axe = ''; try { axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8'); } catch { console.log('(without axe-core)'); }
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
let failed = 0;
for (const [width, height] of [[390, 844], [1280, 800]]) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'es-ES', bypassCSP: true });
  for (const path of pages) {
    const page = await context.newPage();
    await page.goto(base + path, { waitUntil: 'load', timeout: 60_000 }); await page.waitForTimeout(2_500);
    const wrong = [];
    const mains = await page.evaluate(() => [...document.querySelectorAll('main, [role=main]')].filter((e) => e.checkVisibility()).map((e) => e.id));
    if (mains.join() !== 'main-content') wrong.push(`main regions: ${mains.length} (${mains.join()})`);
    // Settings puts the focus inside itself when it opens, as a dialog does.
    if (!path.includes('settings')) {
      await page.keyboard.press('Tab');
      if (await page.evaluate(() => document.activeElement?.getAttribute('href')) !== '#main-content') wrong.push('the first Tab is not the skip link');
      await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Tab');
      const at = await page.evaluate(() => { const a = document.activeElement, m = document.getElementById('main-content'); return !m?.querySelector('a[href], button, input, [tabindex="0"]') || m.contains(a); });
      if (!at) wrong.push('the link does not go into the main region');
    }
    const stuck = await page.evaluate(async () => { const long = [document.scrollingElement, ...document.querySelectorAll('.hl-shell-scroll')].filter((e) => e && e.scrollHeight > e.clientHeight + 40); if (!long.length) return false; for (const e of long) { e.scrollTop = 120; await new Promise((r) => setTimeout(r, 400)); if (e.scrollTop > 0) return false; } return true; });
    if (stuck) wrong.push('longer than the screen, and it does not scroll');
    if (axe) { await page.evaluate(axe); for (const v of await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id} ×${x.nodes.length} ${x.nodes[0].target.join(' ').slice(0, 80)}`))) wrong.push(v); }
    if (wrong.length) failed++;
    console.log(wrong.length ? 'FAIL' : 'ok  ', width, path, wrong.join(' · '));
    await page.close();
  }
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
