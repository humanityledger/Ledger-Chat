/**
 * scripts/play/icons.mjs: the pictures of the Android app and the icon of its page in Google Play, all from the logo as it is
 * (public/brand/ledger-chat/logo). The logo is never redrawn; Android asks for one tone in two places, the themed icon and the
 * status bar, and there its own two shapes are used as a silhouette.
 *
 *   node scripts/play/icons.mjs          # android/app/src/main/res and android/store/out/icon.png
 */
import { mkdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';

const LOGO = 'public/brand/ledger-chat/logo/', RES = 'android/app/src/main/res/drawable-xxxhdpi/', OUT = 'android/store/out/';
mkdirSync(RES, { recursive: true }); mkdirSync(OUT, { recursive: true });
const mark = readFileSync(`${LOGO}ledger-chat-mark.svg`, 'utf8');
const [back, front] = [...new Set([...mark.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]))];
if (!back || !front) throw new Error('The logo changed: look at this script again.');

const clear = { r: 0, g: 0, b: 0, alpha: 0 };
const onCanvas = async (svg, inner, canvas, file) => {
  const pad = (canvas - inner) / 2;
  await sharp(Buffer.from(svg), { density: 300 }).resize(inner, inner).extend({ top: pad, bottom: pad, left: pad, right: pad, background: clear }).png({ compressionLevel: 9 }).toFile(file);
};
/** The two bubbles in one tone: the one behind, cut where the one in front passes, and the outline of the one in front. */
const flat = (tone) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="12 12 76 76"><mask id="m"><rect width="100" height="100" fill="#fff"/><path d="${front}" fill="#000" stroke="#000" stroke-width="9.4" stroke-linejoin="round"/></mask><path d="${back}" fill="${tone}" mask="url(#m)"/><path d="${front}" fill="none" stroke="${tone}" stroke-width="5.2" stroke-linejoin="round"/></svg>`;

// 108 dp at four times the size. The launcher cuts the edge, and only a circle of 66 dp is safe: the logo stays inside it.
await onCanvas(mark, 220, 432, `${RES}ic_launcher_foreground.png`);
await onCanvas(flat('#000'), 220, 432, `${RES}ic_launcher_monochrome.png`);
// 24 dp. Android paints it, so only the shape counts.
await onCanvas(flat('#fff'), 88, 96, `${RES}ic_notification.png`);
// While Chrome opens the chat: the logo at 144 dp, on paper.
await onCanvas(mark, 576, 576, `${RES}splash.png`);
// Google Play rounds the corners itself.
await sharp(`${LOGO}ledger-chat-icon.svg`, { density: 200 }).resize(512, 512).png({ compressionLevel: 9 }).toFile(`${OUT}icon.png`);
console.log('icons written');
