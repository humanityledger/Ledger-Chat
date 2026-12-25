/**
 * scripts/ui/readme-images.mjs: the pictures of README.md (assets/readme), drawn from their sources in that folder.
 *
 *   CHROMIUM=/path/to/chrome PLAYWRIGHT_CORE=/path/to/playwright-core/index.js node scripts/ui/readme-images.mjs
 *
 * Needs no server: the pages read the typefaces, the logo and the screens of the app from this repository.
 * Run it after scripts/ui/press-shots.mjs, so that the front page shows the app as it is.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const DIR = 'assets/readme/', BASE = pathToFileURL(DIR).href;
const FACES = `<style>@font-face{font-family:Martel;src:url('../../app/fonts/martel-latin.woff2')}@font-face{font-family:Geist;font-weight:100 900;src:url('../../app/fonts/geist-latin.woff2')}*{margin:0}svg{display:block}</style>`;
const dark = () => {
  document.querySelector('.card').classList.add('dark');
  const logo = document.querySelector('.logo');
  logo.src = logo.src.replace('mark.svg', 'mark-dark.svg');
  return logo.decode();
};
const PICTURES = [
  { name: 'hero-light', page: 'hero.html', w: 1280, h: 680 },
  { name: 'hero-dark', page: 'hero.html', w: 1280, h: 680, setup: dark },
  { name: 'screens', page: 'screens.html', w: 1280, h: 820 },
  { name: 'architecture', svg: 'architecture.svg', w: 1200, h: 680 },
];

const pw = (await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')).default;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--force-color-profile=srgb', '--allow-file-access-from-files', '--no-sandbox'] });
for (const { name, page, svg, w, h, setup } of PICTURES) {
  const tab = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await tab.goto(BASE + (page ?? 'screens.html'));
  if (svg) await tab.setContent(`<!doctype html><base href="${BASE}">${FACES}${readFileSync(DIR + svg, 'utf8')}`, { waitUntil: 'load' });
  if (setup) await tab.evaluate(setup);
  await tab.evaluate(() => document.fonts.ready);
  await tab.waitForTimeout(400);
  await sharp(await tab.screenshot({ omitBackground: true })).webp({ quality: 93, effort: 6 }).toFile(`${DIR}${name}.webp`);
  await tab.close();
  console.log(`${DIR}${name}.webp ${w * 2}x${h * 2}`);
}
await browser.close();
