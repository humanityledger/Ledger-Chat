/**
 * Large text and a phone held sideways (25 Dec 2026). Chrome on Android turns the system's text size into a page zoom, so at 130 % a
 * phone's page is 300 px wide and at 200 % it is 195. Goes through the chat's screens at those sizes and fails for each button that
 * cannot be reached, leaves the screen or is covered, and for each text squeezed into a column of a few letters. The day it was
 * written it found 50: the PIN pad had no 7, 8, 9 or 0 on a phone held sideways, and half of Decline was outside at 200 %.
 *
 *   NEXT_PUBLIC_E2E_HARNESS=1 npx next build && npx next start -p 3100 &   node scripts/ui/large-text.mjs http://localhost:3100 [es,de] [chatlist]
 * Playwright is not a dependency of the app: PLAYWRIGHT=/path/to/playwright-core, CHROME=/path/to/chrome.
 */
const lib = await import(process.env.PLAYWRIGHT || 'playwright-core');
const { chromium } = lib.chromium ? lib : lib.default;
const base = process.argv[2] || 'http://localhost:3100';
const languages = (process.argv[3] || 'es,de').split(','), only = new RegExp(process.argv[4] || '.');
const SIZES = { '130 %': [300, 649], '150 %': [260, 563], '200 %': [195, 422], sideways: [844, 390] };
// The verified identity card is a protected surface (test/unit/design/protected-surfaces.json), so it is not in the list.
const SCREENS = ['/connect?e2e=connect', '/account/delete', '/chat?e2e=chatlist', '/chat?e2e=conversation', '/chat?e2e=settings', '/chat?e2e=support',
  '/chat?e2e=group&view=info', '/chat?e2e=communities&view=channels', ...['human', 'incoming', 'incomingvideo', 'outgoing', 'meeting', 'pin', 'onboarding', 'picker',
    'stickers', 'callstab', 'composer', 'devices', 'phonelink'].map((s) => `/chat?e2e=brand&scene=${s}`)].filter((p) => only.test(p));

/** In the page. */
const look = async () => {
  const W = innerWidth, H = innerHeight, bad = [];
  const gone = (e) => {
    if (!e.checkVisibility()) return true;
    for (let n = e; n && n !== document.body; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (n.getAttribute('aria-hidden') === 'true' || n.inert || s.visibility === 'hidden' || +s.opacity < 0.05) return true;
      if (n !== e && s.overflowY !== 'visible' && n.getBoundingClientRect().height < 3) return true;
    }
    const r = e.getBoundingClientRect(); return r.width < 3 || r.height < 3;
  };
  const name = (e) => (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 50);
  const dialog = [...document.querySelectorAll('[aria-modal=true],[role=dialog]')].filter((e) => !gone(e)).pop() || document;
  for (const e of dialog.querySelectorAll('button,a[href],[role=button],input:not([type=hidden]),select,textarea,[role=tab],[role=switch]')) {
    if (gone(e) || e.disabled || e.dataset.unified || e.getAttribute('href') === '#main-content') continue;
    e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); await new Promise((k) => requestAnimationFrame(k));
    const r = e.getBoundingClientRect();
    if (r.left > W - 8 || r.right < 8 || r.top > H - 8 || r.bottom < 8) { bad.push(`cannot be reached: «${name(e)}»`); continue; }
    if (r.right > W + 4 || r.left < -4) bad.push(`leaves the screen: «${name(e)}» ${Math.round(r.left)} to ${Math.round(r.right)}`);
    const over = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (over && !e.contains(over) && !over.contains(e) && !over.closest('label')?.contains(e)) bad.push(`covered: «${name(e)}» by «${name(over)}»`);
  }
  if (document.scrollingElement.scrollWidth > W + 2) bad.push(`the page is ${document.scrollingElement.scrollWidth} px wide`);
  for (const e of document.querySelectorAll('p,span,h1,h2,h3,li,button,a')) {
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue.trim()).join(' ').trim();
    if (own.length < 12 || gone(e)) continue;
    const range = document.createRange(); range.selectNodeContents(e); const b = range.getBoundingClientRect(), size = parseFloat(getComputedStyle(e).fontSize);
    if (b.width < size * 3 && b.height > size * 5) bad.push(`squeezed: «${own.slice(0, 40)}» ${Math.round(b.width)} × ${Math.round(b.height)}`);
  }
  return [...new Set(bad)];
};

const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--no-sandbox'] });
let out = 0, seen = 0;
for (const l of languages) {
  const ctx = await browser.newContext({ locale: l, reducedMotion: 'reduce', isMobile: true, hasTouch: true, ignoreHTTPSErrors: true });
  await ctx.addCookies([{ name: 'hl_locale', value: l, url: base }]);
  const page = await ctx.newPage();
  for (const [size, [width, height]] of Object.entries(SIZES)) for (const path of SCREENS) {
    await page.setViewportSize({ width, height }); await page.goto(base + path, { waitUntil: 'load' }); await page.waitForTimeout(1500); seen++;
    for (const t of await page.evaluate(look)) { out++; console.log(`FAIL ${path} ${l} ${size}: ${t}`); }
  }
  await ctx.close();
}
console.log(out ? `${out} things out of reach` : `ok   ${seen} screens at four sizes, and everything can be reached and read`);
await browser.close();
process.exit(out ? 1 : 0);
