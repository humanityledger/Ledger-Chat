/**
 * scripts/ui/press-shots.mjs: the screens of the app that the site publishes (docs/brand, docs/guide) and the front of the repository (assets/launch), taken from the app itself.
 *
 *   CHROMIUM=/path/to/chrome PLAYWRIGHT_CORE=/path/to/playwright-core/index.js node scripts/ui/press-shots.mjs http://localhost:3000
 *
 * Needs a build with NEXT_PUBLIC_E2E_HARNESS=1. Until 23 December 2026 these were drawings of a redesign from November, with
 * another palette, another typeface and a token that does not exist. Run it again after a change of design: the pictures are
 * the app, so they cannot fall behind it for longer than that. Every name, message and amount in them is made up.
 */
import fs from 'node:fs';
import sharp from 'sharp';

const BASE = process.argv[2] || 'http://localhost:3000', KIT = 'public/brand/ledger-chat/ledger-chat-', WEB = 'public/landing/desktop/', H = `${BASE}/chat?e2e=`;
const pw = (await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')).default;
const b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--force-color-profile=srgb'] });
/** The fixtures are the ones of the tests and speak Spanish; the site is in English. Only what people wrote is changed. */
const SAY = { 'Hola, ¿tienes un momento para revisar el contrato?': 'Hi, do you have a moment to go over the contract?', 'Sí, dame diez minutos.': 'Yes, give me ten minutes.', 'Lo he leído entero, solo dudo de la cláusula 4.': 'I read all of it. Only clause 4 worries me.', 'Corrijo: la cláusula 5.': 'I mean clause 5.', 'Te mando el documento esta tarde': 'I will send it to you this afternoon', 'contrato-v3.pdf': 'contract-v3.pdf', 'Gracias': 'Thank you', 'Ein sehr langer Name für den Test, Gesellschaft mbH': 'Studio North', 'Lectores de Vallecas': 'Lisbon readers', 'Encuentro de diciembre': 'December meeting', '¿Lo añades a la guía de errores frecuentes?': 'Can you add it to the guide?', '¿Qué día os viene mejor para enero?': 'Which day suits you best in January?', 'Jueves 15': 'Thursday 15', 'Martes 20': 'Tuesday 20', 'Sábado 24': 'Saturday 24', 'eventos': 'events', 'Harness': 'Amara' };
async function shot(url, { w, h, scale, setup, clip, ready = 2600, touch = w < 500 }) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce', locale: 'en-US' }), p = await c.newPage();
  await p.goto(H + url, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-harness-ready]', { timeout: 20_000 }); await p.waitForTimeout(ready);
  await p.evaluate((say) => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { let t = n.textContent; for (const [a, z] of Object.entries(say)) { t = t.replaceAll(a, z); if (a.length > 24 && t.includes('…') && t.length > 12 && a.startsWith(t.replace('…', ''))) t = z.slice(0, t.length - 1) + '…'; } if (t !== n.textContent) n.textContent = t; }
    for (const f of document.querySelectorAll('textarea,input')) f.blur();
  }, SAY);
  if (setup) await setup(p);
  await p.waitForTimeout(400); const buf = await p.screenshot(clip ? { clip } : {}); await c.close(); return buf;
}
const left = [];
async function keep(buf, png, webp, note) {
  await sharp(buf).png({ palette: false, compressionLevel: 9 }).toFile(png); if (webp) await sharp(buf).webp({ quality: 88 }).toFile(webp);
  const m = await sharp(buf).metadata(); left.push(`${note} ${m.width}x${m.height}`);
}

const DESK = { w: 1440, h: 900, scale: 2 }, PHONE = { w: 390, h: 844, scale: 2 };
for (const [name, url] of [['chats', 'conversation'], ['calls', 'brand&scene=incoming'], ['updates', 'chatlist&state=stories'], ['communities', 'communities&view=reader']])
  await keep(await shot(url, DESK), `${KIT}${name}.png`, `${WEB}${name}-2880.webp`, name);
for (const [name, url] of [['chats', 'chatlist'], ['payment', 'brand&scene=proving'], ['call', 'brand&scene=incoming']])
  await keep(await shot(url, PHONE), `${KIT}iphone-${name}.png`, `${KIT}iphone-${name}.webp`, `iphone ${name}`);

// The island, state by state: each one is taken from the app and put on paper with its name.
const ISLES = [['incoming', 'A call coming in'], ['active', 'A call in progress'], ['proof', 'A private payment, while it is proved'], ['received', 'A payment received'], ['missed', 'A missed call'], ['success', 'A notice']], tiles = [];
for (const [s, label] of ISLES) {
  const buf = await shot(`brand&scene=island-${s}`, { w: 400, h: 300, scale: 2, touch: true, ready: 3200 });
  tiles.push({ label, src: `data:image/png;base64,${buf.toString('base64')}` });
}
const face = (f) => `url(data:font/woff2;base64,${fs.readFileSync(`app/fonts/${f}.woff2`).toString('base64')})`;
const p = await b.newPage({ viewport: { width: 960, height: 1072 }, deviceScaleFactor: 2 });
await p.setContent(`<style>@font-face{font-family:M;src:${face('martel-latin')}}@font-face{font-family:G;font-weight:100 900;src:${face('geist-latin')}}*{margin:0;box-sizing:border-box}body{width:960px;height:1072px;background:#fff9f2;color:#141900;font-family:G;padding:44px 48px}h1{font:400 44px/1.06 M;letter-spacing:-.05em;margin-bottom:26px}main{display:grid;grid-template-columns:1fr 1fr;gap:18px}figure{height:290px;border-radius:24px;overflow:hidden;background:#f9f3ea;border:1px solid #e8e8e6;position:relative}img{width:422px;position:absolute;top:0;left:0}figcaption{position:absolute;left:0;right:0;bottom:0;padding:12px 18px;font-size:14px;color:#626554;background:#f9f3ea}</style><h1>One place for what is live</h1><main>${tiles.map((t) => `<figure><img src="${t.src}"><figcaption>${t.label}</figcaption></figure>`).join('')}</main>`);
await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
await keep(await p.screenshot(), `${KIT}live-activities.png`, `${KIT}live-activities.webp`, 'the island');

// The front of the repository (assets/launch): the payment card through its stages, the social card and the diagram.
const L = 'assets/launch/', card = { x: 0, y: 0, width: 390, height: 650 }, stages = [];
for (const s of ['preparing', 'proving', 'sending', 'settled']) stages.push(await shot(`brand&scene=${s}`, { w: 390, h: 844, scale: 2, clip: card, ready: s === 'proving' ? 9000 : 2600 }));
await sharp(await Promise.all(stages.map((x) => sharp(x).resize(640).toBuffer())), { join: { animated: true } }).gif({ delay: [1300, 1700, 1500, 2200], loop: 0, colours: 128, dither: 0.4 }).toFile(`${L}payment-progress.gif`);
await sharp({ create: { width: 1206, height: 650, channels: 3, background: '#e8e8e6' } }).composite(await Promise.all([0, 1, 3].map(async (n, i) => ({ input: await sharp(stages[n]).resize(390).toBuffer(), left: 9 + i * 399, top: 0 })))).jpeg({ quality: 90 }).toFile(`${L}payment-progress-strip.jpg`);
await sharp(stages[3]).resize(660).extract({ left: 0, top: 0, width: 660, height: 1100 }).png().toFile(`${L}social-preview-card.png`);
for (const [file, png, w, h, scale] of [['social-preview.html', 'social-preview.png', 1280, 640, 1], ['architecture.svg', 'architecture.png', 1200, 680, 2]]) {
  const q = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  if (file.endsWith('svg')) await q.setContent(`<style>@font-face{font-family:Martel;src:${face('martel-latin')}}@font-face{font-family:Geist;font-weight:100 900;src:${face('geist-latin')}}body{margin:0}</style>${fs.readFileSync(L + file, 'utf8')}`); else await q.goto(`file://${process.cwd()}/${L}${file}`);
  await q.evaluate(() => document.fonts.ready); await q.waitForTimeout(400); await q.screenshot({ path: L + png }); await q.close(); left.push(png);
}
await b.close();
console.log(left.join('\n'));
