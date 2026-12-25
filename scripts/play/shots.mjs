/**
 * scripts/play/shots.mjs: the pictures of the Google Play page, in its five languages, taken from the app itself as the Android app
 * shows it (lib/edition/play.ts). Same rule as scripts/ui/press-shots.mjs: nothing is drawn, every name and message is
 * made up, and after a change of design they are taken again.
 *
 *   NEXT_PUBLIC_E2E_HARNESS=1 NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on NEXT_PUBLIC_HUMAN_GATE=1 npm run build && npx next start -p 3107
 *   CHROMIUM=/path/to/chrome PLAYWRIGHT_CORE=/path/to/playwright-core/index.js node scripts/play/shots.mjs http://localhost:3107 [en-US [band|fold]]
 *
 * Writes docs/play/out/<language>/: feature.jpg (1024 x 500), 1.jpg to 6.jpg (1080 x 1920), tablet-1.jpg to tablet-4.jpg, and
 * fold-1.jpg to fold-3.jpg for a phone that folds: open in 1:1 and in 4:3, and closed in 10:16, as the console asks.
 * Google Play: no prices, no rankings, no "download now", and the words take at most a fifth of a picture (answer/9866151).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { CAPTIONS, SAY } from './words.mjs';

const BASE = process.argv[2] || 'http://localhost:3107', OUT = 'docs/play/out/', only = process.argv[3], part = process.argv[4], bandOnly = part === 'band', foldOnly = part === 'fold';
const pw = (await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')).default;
const b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--force-color-profile=srgb'] });
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36';

/** Changes what people wrote, and nothing the app says. */
async function speak(p, say) {
  await p.evaluate(([say, clock]) => {
    // The fixture of a payment is only there for the web.
    for (const c of document.querySelectorAll('[data-testid="money-message"]')) { let n = c; while (n.parentElement && n.parentElement.children.length < 5) n = n.parentElement; n.remove(); }
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let minute = 2;
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      let t = n.textContent;
      for (const [a, z] of say) { t = t.replaceAll(a, z); if (a.length > 24 && t.includes('…') && t.length > 12 && a.startsWith(t.replace('…', ''))) t = z.slice(0, Math.min(z.length, t.length - 1)) + '…'; }
      // The fixtures are all of this minute: a conversation takes a while.
      if (clock) t = t.replace(/\b\d{1,2}:\d{2}(\s?[AP]M)?\b/g, (m, half) => { if (/^0:/.test(m)) return '0:14'; const s = half ? `6:${String(minute).padStart(2, '0')} PM` : `18:${String(minute).padStart(2, '0')}`; minute += 3; return s; });
      if (t !== n.textContent) n.textContent = t;
    }
    for (const f of document.querySelectorAll('textarea,input')) { f.blur(); for (const [a, z] of say) if (f.value === a) { f.value = z; const n = [...document.querySelectorAll('*')].find((e) => !e.children.length && e.textContent === `${a.length}/60`); if (n) n.textContent = `${z.length}/60`; } }
  }, [Object.entries(say), p.url().includes('conversation')]);
}

const word = (lang, k) => (lang.startsWith('en') ? k : JSON.parse(readFileSync(`lib/i18n/messages/${lang.slice(0, 2)}.json`, 'utf8'))[k]);
async function screen(lang, url, { w, h, scale, tablet = false, setup }) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: !tablet, hasTouch: true, reducedMotion: 'reduce', locale: lang, userAgent: ANDROID });
  await c.addCookies([{ name: 'hl_locale', value: lang.slice(0, 2), url: BASE }]);
  const p = await c.newPage();
  // There is no database behind these screens, and the notice of maintenance would cover them.
  await p.route('**/api/status/summary**', (r) => r.fulfill({ json: { maintenance: { on: false, reason: null } } }));
  await p.goto(`${BASE}/chat?e2e=${url}&source=twa`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-harness-ready], [data-chat-page]', { timeout: 20_000 }); await p.waitForTimeout(2600);
  if (setup) await setup(p, lang);
  await speak(p, SAY[lang]); await p.waitForTimeout(400);
  const shown = await p.evaluate(() => document.body.innerText);
  const money = [...['Pay', 'Payments', 'Payment', 'Wallet', 'Private payment'].map((k) => word(lang, k)).filter(Boolean), 'USDC', 'Aztec', 'crypto', 'wallet'].find((x) => new RegExp(`(?<!\\p{L})${x}(?!\\p{L})`, 'iu').test(shown));
  if (money) throw new Error(`${lang} ${url}: "${money}" is on the screen`);
  const buf = await p.screenshot(); await c.close();
  return `data:image/png;base64,${buf.toString('base64')}`;
}

const face = (f) => `url(data:font/woff2;base64,${readFileSync(`app/fonts/${f}.woff2`).toString('base64')})`;
const TYPE = `@font-face{font-family:M;src:${face('martel-latin')}}@font-face{font-family:M;src:${face('martel-latin-ext')};unicode-range:U+0100-02AF}@font-face{font-family:G;font-weight:100 900;src:${face('geist-latin')}}@font-face{font-family:GC;font-weight:100 900;src:${face('geist-cyrillic')}}*{margin:0;box-sizing:border-box}body{background:#fff9f2;color:#141900;overflow:hidden;font-family:G,GC,"Noto Sans CJK SC",sans-serif}`;
/** Martel has no Cyrillic and no Chinese (docs/design/BRAND.md, 4): there the headline is in the text face, which has. */
const head = (lang) => (['ru', 'zh'].includes(lang.slice(0, 2)) ? 'font-family:G,GC,"Noto Sans CJK SC",sans-serif;font-weight:520;letter-spacing:-.03em;line-height:1.12' : 'font-family:M,serif;font-weight:400;letter-spacing:-.05em;line-height:1.06');
/** A word with hyphens stays in one line. */
const whole = (t) => t.replace(/\S*-\S*/g, (x) => `<span style="white-space:nowrap">${x}</span>`);
async function page(html, w, h, file) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(250);
  const over = await p.evaluate(() => [...document.querySelectorAll('h1,p,aside')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().bottom > (e.closest('header') ?? document.body).getBoundingClientRect().bottom + 1).map((e) => e.textContent));
  if (over.length) throw new Error(`${file}: does not fit: ${over.join(' / ')}`);
  await p.screenshot({ path: file, type: 'jpeg', quality: 92 }); await p.close();
}

const CIPHER = readFileSync('public/brand/ledger-chat/cipher-ink.svg').toString('base64'), MARK = readFileSync('public/brand/ledger-chat/logo/ledger-chat-mark.svg').toString('base64');
const PHONE = { w: 410, h: 646, scale: 2.4 }, TABLET = { w: 1440, h: 810, scale: 4 / 3, tablet: true };
const openServer = async (p, lang) => { await p.locator('[data-settings-item="profile"]').click(); await p.waitForTimeout(800); await p.locator('[role="button"]', { hasText: word(lang, 'Who sees what') }).first().click(); await p.waitForTimeout(900); };
const SCREENS = [['conversation'], ['chatlist'], ['brand&scene=incoming'], ['communities'], ['settings', openServer], ['conversation&theme=midnight']];
const WIDE = ['conversation', 'communities&view=reader', 'settings', 'conversation&theme=midnight'];

/** The sizes in CSS pixels of a phone that folds, and what each one shows. Nothing is added to the screen. */
const FOLDS = [
  ['conversation', { w: 840, h: 840, scale: 2, tablet: true }],
  ['conversation&theme=midnight', { w: 960, h: 720, scale: 2, tablet: true }],
  ['chatlist', { w: 400, h: 640, scale: 2.5 }],
];

for (const lang of Object.keys(CAPTIONS)) {
  if (only && only !== lang) continue;
  const dir = `${OUT}${lang}/`; mkdirSync(dir, { recursive: true });
  const say = CAPTIONS[lang];
  if (!part) for (const [i, [url, setup]] of SCREENS.entries()) {
    const src = await screen(lang, url, { ...PHONE, setup });
    await page(`<style>${TYPE}header{height:366px;padding:0 64px;display:flex;align-items:center;justify-content:center}h1{${head(lang)};font-size:${say.size ?? 84}px;text-align:center;text-wrap:balance;width:100%}figure{position:absolute;left:48px;top:366px;width:984px;height:1600px;border-radius:52px 52px 0 0;overflow:hidden;border:2px solid #e8e8e6;border-bottom:0;background:#f9f3ea}img{width:984px;display:block}</style><header><h1>${whole(say.shots[i])}</h1></header><figure><img src="${src}"></figure>`, 1080, 1920, `${dir}${i + 1}.jpg`);
  }
  if (!part) for (const [i, url] of WIDE.entries()) {
    const src = await screen(lang, url, TABLET);
    await page(`<style>${TYPE}img{width:1920px;display:block;position:absolute;top:0;left:0}</style><img src="${src}">`, 1920, 1080, `${dir}tablet-${i + 1}.jpg`);
  }
  if (!bandOnly) for (const [i, [url, size]] of FOLDS.entries()) {
    const src = await screen(lang, url, size), W = size.w * size.scale, H = size.h * size.scale;
    await page(`<style>${TYPE}img{width:${W}px;height:${H}px;display:block;position:absolute;top:0;left:0}</style><img src="${src}">`, W, H, `${dir}fold-${i + 1}.jpg`);
  }
  if (foldOnly) { console.log(lang); continue; }
  // The band over the page. Google Play cuts its sides in some places, down to a square: the logo and the words are inside the
  // middle 500 px, and what two people say, over what the network carries (docs/design/BRAND.md, 5), is at the sides.
  const [first, second, third] = say.talk;
  await page(`<style>${TYPE}body{width:1024px;height:500px}aside{position:absolute;top:0;width:248px;height:500px;background:#141900 url(data:image/svg+xml;base64,${CIPHER}) 0 0/420px;display:flex;flex-direction:column;justify-content:center;gap:120px;padding:0 16px}.l{left:0}.r{right:0}aside div{font-size:20px;line-height:1.3;letter-spacing:-.015em;padding:13px 17px;border-radius:22px;text-wrap:balance}.a{align-self:flex-start;background:#fff9f2;border-bottom-left-radius:6px}.b{align-self:flex-end;background:#c8fa00;border-bottom-right-radius:6px}header{position:absolute;left:272px;top:0;width:480px;height:500px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;text-align:center}header img{width:120px;height:120px}h1{${head(lang)};font-size:${say.band ?? 68}px;text-wrap:balance}</style><aside class="l"><div class="a">${first}</div><div class="a">${third}</div></aside><header><img src="data:image/svg+xml;base64,${MARK}"><h1>${say.feature}</h1></header><aside class="r"><div class="b">${second}</div></aside>`, 1024, 500, `${dir}feature.jpg`);
  console.log(lang);
}
await b.close();
