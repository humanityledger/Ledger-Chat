/**
 * Draws the still pictures of the gifts from the same 3D objects the app shows (public/gifts, 22 Dec 2026):
 *
 *   PLAYWRIGHT_CORE=... CHROMIUM=... node scripts/gifts/stills.mjs
 *
 * Run it after changing anything in components/gifts/three. Each one is drawn over black and over white, and the
 * difference gives its transparency.
 */
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const root = process.cwd(), out = path.join(root, 'public/gifts');
const code = `
import * as THREE from 'three';
import { Stage, createRenderer } from '@/components/gifts/three/stage';
const W = 560;
window.still = (kind, finish, boxed) => {
  const both = ['#000000', '#ffffff'].map((bg) => {
    const c = document.createElement('canvas'); document.body.replaceChildren(c); const r = createRenderer(c, true);
    const s = new Stage(r, boxed ? { kind: 'letter', finish: 2, center: '#ffffff', edge: '#fdf8ee', mark: bg, symbol: 'M9 3.5a6.5 6.5 0 0 1 6 4 6.5 6.5 0 1 1-6 9 6.5 6.5 0 1 1 0-13zM14.8 10A4 4 0 0 0 9.5 14 6.5 6.5 0 0 0 14.8 10z' } : { kind, finish, center: bg, edge: bg, mark: bg, symbol: 'M0 0h1v1z' }, { bare: true, wrapped: boxed });
    s.scene.background = new THREE.Color(bg); s.size(W * 2, W * 2, 1); for (let i = 0; i < (boxed ? 66 : 72); i++) s.tick(1 / 60); s.render();
    const q = document.createElement('canvas'); q.width = q.height = W; const x = q.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, W, W); const d = x.getImageData(0, 0, W, W).data; r.dispose(); r.forceContextLoss(); return d;
  });
  const [k, w] = both, o = document.createElement('canvas'); o.width = o.height = W; const x = o.getContext('2d'), im = x.createImageData(W, W);
  for (let i = 0; i < k.length; i += 4) { const a = 1 - Math.max(0, (w[i] - k[i] + w[i + 1] - k[i + 1] + w[i + 2] - k[i + 2]) / 765); im.data[i + 3] = Math.round(Math.min(1, a) * 255); for (let j = 0; j < 3; j++) im.data[i + j] = a > 0.004 ? Math.min(255, k[i + j] / a) : 0; }
  x.putImageData(im, 0, 0); return o.toDataURL('image/webp', 0.8);
};`;
const { outputFiles: [js] } = await build({ stdin: { contents: code, resolveDir: root, loader: 'ts' }, bundle: true, write: false, alias: { '@': root }, logLevel: 'error' });
const pw = (await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')).default, browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage();
page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; }); await page.addScriptTag({ content: js.text }); fs.mkdirSync(out, { recursive: true });
let bytes = 0; const save = async (name, args) => { const b = Buffer.from((await page.evaluate((a) => window.still(...a), args)).split(',')[1], 'base64'); bytes += b.length; fs.writeFileSync(path.join(out, `${name}.webp`), b); };
for (const kind of ['letter', 'globe', 'heart', 'owl', 'crossing']) for (let i = 0; i < 6; i++) await save(`${kind}-${i}`, [kind, i, false]);
await save('box', ['letter', 2, true]); console.log(`31 pictures, ${Math.round(bytes / 1024)} KB`); await browser.close();
