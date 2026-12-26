// scripts/calls/seal-engines.mjs: does a sealed call work in this browser? (26 Dec 2026)
//   npm install --no-save playwright; npx playwright install chromium webkit firefox
//   BROWSER=webkit node scripts/calls/seal-engines.mjs
//   SLOW=6 node scripts/calls/seal-engines.mjs      (Chrome: a processor six times slower, for the costs)
//
// The app's own code (lib/calls/seal) between two connections of one page, with real sound and picture. For each video
// format: both sides agree, both hear and see; and with other keys nobody sees anything. It also says what a frame costs.
// Not covered: a phone, a network, the app around it (scripts/ui/calls-two-person.mjs has the app, in Chrome).
import http from 'node:http';
import path from 'node:path';
import { build } from 'esbuild';
import * as pw from 'playwright';

const engine = process.env.BROWSER || 'chromium'; const root = path.resolve(import.meta.dirname, '../..');
const bundle = async (entry) => (await build({ entryPoints: [path.join(root, entry)], bundle: true, write: false, format: 'iife', target: 'es2022', alias: { '@': root }, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error' })).outputFiles[0].text;
const files = { '/page.js': await bundle('scripts/calls/seal-page.ts'), '/worker.js': await bundle('lib/calls/seal/frames.worker.ts'), '/': '<!doctype html><meta charset=utf-8><body><script src="/page.js"></script>' };
const server = http.createServer((q, r) => { const f = files[q.url]; r.writeHead(f ? 200 : 404, { 'content-type': q.url === '/' ? 'text/html' : 'text/javascript' }); r.end(f ?? ''); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await pw[engine].launch({ executablePath: process.env.BROWSER_PATH || undefined, ...(engine === 'chromium' ? { args: ['--autoplay-policy=no-user-gesture-required'] } : {}), ...(engine === 'firefox' ? { firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.peerconnection.ice.loopback': true, 'media.peerconnection.ice.obfuscate_host_addresses': false } } : {}) });
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('page error:', String(e).slice(0, 200))); page.on('console', (m) => { if (/seal/i.test(m.text())) console.log('  ', m.text().slice(0, 160)); });
await page.goto(`http://localhost:${server.address().port}/`); await page.mouse.click(5, 5);
let bad = 0;
const say = (ok, words) => { if (!ok) bad += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${engine} ${browser.version()}: ${words}`); };
if (!(await page.evaluate(() => window.bench.has()))) say(false, 'this browser has no RTCRtpScriptTransform');
else {
  for (const codec of ['VP8', 'H264']) {
    const good = await page.evaluate((c) => window.bench.call(c, false).catch((e) => ({ error: String(e) })), codec);
    if (/sdp|codec|m=video/i.test(good.error ?? '') && codec === 'H264') { console.log(`     ${engine}: no ${codec} here (${good.error.slice(0, 90)})`); continue; }
    // Firefox does not play sound on a machine without a sound card, so there it is known only that it arrives; and it comes without H.264.
    if (engine === 'firefox' && codec === 'H264' && good.toCallee?.frames === 0 && good.toCaller?.frames === 0) { console.log(`     ${engine}: no ${codec} here`); continue; }
    const fine = (x) => x && x.frames > 20 && x.packets > 100 && (engine === 'firefox' || x.energy > 0);
    say(!good.error && good.said.filter((x) => /sealed$/.test(x)).length === 2 && fine(good.toCallee) && fine(good.toCaller), `${codec}: ${good.error ?? `agreed in ${good.agreedMs} ms, ${good.said.join(', ')}; in 3 s ${good.toCallee.frames} and ${good.toCaller.frames} pictures, ${good.toCallee.packets} and ${good.toCaller.packets} of voice, energy ${good.toCallee.energy.toFixed(3)}; ${good.codec}`}`);
    const late = await page.evaluate((c) => window.bench.call(c, false, true).catch((e) => ({ error: String(e) })), codec); const sealed = (late.said ?? []).filter((x) => /sealed$/.test(x)).length;
    // The app never does this: it puts the seal on when it answers. In Chrome, where it seals, a call has to live through it all the
    // same. Elsewhere it is written down for the day it seals there too: in WebKit 26.0 the H.264 picture of one side stopped (26 Dec 2026).
    const survives = !late.error && sealed !== 1 && fine(late.toCallee) && fine(late.toCaller); const tell = survives || engine === 'chromium' ? (words) => say(survives, words) : (words) => console.log(`note ${engine} ${browser.version()}: DOES NOT WORK: ${words}`);
    tell(`${codec}, put on a call that is running: ${late.error ?? `${sealed ? 'sealed' : `not here, and the call goes on (${late.said.join(', ') || 'nothing said'})`}; in 3 s ${late.toCallee.frames} and ${late.toCaller.frames} pictures`}`);
    const other = await page.evaluate((c) => window.bench.call(c, true).catch((e) => ({ error: String(e) })), codec);
    say(!other.error && other.toCallee.frames * 5 < (good.toCallee?.frames ?? 0) && fine(other.toCaller) && (engine === 'firefox' || other.toCallee.energy < 0.05 * (good.toCallee?.energy ?? 0)), `${codec}, other keys: ${other.error ?? `${other.toCallee.frames} pictures opened, energy ${other.toCallee.energy.toFixed(5)}; the other way ${other.toCaller.frames}`}`);
  }
  if (process.env.SLOW && engine === 'chromium') await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.SLOW) });
  const g = await page.evaluate(() => window.bench.agreeing()); console.log(`     agreeing on the keys: before calling ${g.first.start} ms (later ${g.later.start}), answering ${g.first.callee} (${g.later.callee}), caller's end ${g.first.caller} (${g.later.caller})`);
  const c = await page.evaluate(() => window.bench.cost()); console.log(`     sealing and opening one frame: voice ${c.voice} µs, picture of 12 KB ${c.picture} µs`);
}
await browser.close(); server.close(); process.exit(bad ? 1 : 0);
