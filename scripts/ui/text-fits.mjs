/**
 * No text leaves the screen, in any language (25 Dec 2026). Opens public pages at eight widths in the five languages and fails for
 * each text that ends past the right edge. The day it was written it found 28: the first screen of the landing in Russian was cut
 * at 360 px, and so was the list of /trust in Spanish, German and Russian.
 *
 *   npx next build && npx next start -p 3100 &   node scripts/ui/text-fits.mjs http://localhost:3100 [/,/trust] [320,360]
 * Playwright is not a dependency of the app: PLAYWRIGHT=/path/to/playwright-core, CHROME=/path/to/chrome.
 */
const lib = await import(process.env.PLAYWRIGHT || 'playwright-core');
const { chromium } = lib.chromium ? lib : lib.default;
const base = process.argv[2] || 'http://localhost:3100';
const paths = (process.argv[3] || '/,/docs/privacy,/docs/terms,/docs/identity,/trust,/connect,/status,/legal/cookies,/child-safety,/account/delete').split(',');
const widths = (process.argv[4] || '320,360,390,600,768,1024,1280,1440').split(',').map(Number);
const PHONE = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0 Mobile Safari/537.36', 'sec-ch-ua-mobile': '?1' };

/** In the page. Skips what is hidden, what scrolls by itself, what ends in an ellipsis and what floats over the page. */
const look = () => [...document.querySelectorAll('h1,h2,h3,h4,p,a,button,li,th,td,span,strong')].flatMap((e) => {
  const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim()).map((n) => n.nodeValue.trim()).join(' ');
  if (!own) return [];
  for (let n = e; n && n !== document.body; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05 || s.position === 'fixed' || s.textOverflow === 'ellipsis' || n.getAttribute('aria-hidden') === 'true') return [];
    if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 1) return [];
  }
  const range = document.createRange(); range.selectNodeContents(e); const box = range.getBoundingClientRect();
  return box.width > 1 && box.right > innerWidth + 1 ? [`<${e.tagName.toLowerCase()}> «${own.slice(0, 60)}» by ${Math.round(box.right - innerWidth)} px`] : [];
});

const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--no-sandbox'] });
let out = 0, seen = 0;
await Promise.all(['en', 'es', 'de', 'ru', 'zh'].map(async (l) => {
  const ctx = await browser.newContext({ locale: l, reducedMotion: 'reduce' }); await ctx.addCookies([{ name: 'hl_locale', value: l, url: base }]);
  const page = await ctx.newPage();
  // The landing is two pages, and the server chooses by the device.
  for (const path of paths) for (const [phone, ws] of [[true, widths.filter((w) => w < 700)], [false, widths.filter((w) => w >= 700)]]) {
    if (!ws.length) continue;
    await ctx.setExtraHTTPHeaders(phone ? PHONE : {}); await page.setViewportSize({ width: ws[0], height: 900 });
    await page.goto(base + path, { waitUntil: 'load' }); await page.waitForTimeout(900);
    for (const w of ws) {
      await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(250); seen++;
      for (const t of await page.evaluate(look)) { out++; console.log(`FAIL ${path} ${l} ${w} px: ${t}`); }
    }
  }
}));
console.log(out ? `${out} texts leave the screen` : `ok   ${seen} screens, and no text leaves any`);
await browser.close();
process.exit(out ? 1 : 0);
