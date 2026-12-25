/**
 * The human presence check of /connect, tried by people who are not perfect (25 Dec 2026).
 *
 *   node scripts/ui/human-gate.mjs [tries=30]
 *
 * The real card (components/connect/HumanGateCard.tsx) in Chromium, the real decision of the server (lib/g8/humanGate.ts), and a
 * hand that sees the lit square late, goes after it, overshoots, shakes and stops for a moment. Says how many get in at the first try, and why the
 * others do not. The people are invented: it compares two versions of the card, it does not predict the share of real people.
 * Playwright is not a dependency of the app: PLAYWRIGHT=/path/to/playwright-core, CHROME=/path/to/chrome.
 */
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const tries = Number(process.argv[2] || 30), dir = mkdtempSync(join(tmpdir(), 'human-gate-')), root = resolve('.');
process.env.JWT_SECRET ||= 'only-for-this-script-0123456789abcdef';
const alias = { '@': root }, define = { 'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_HUMAN_GATE': '"1"' };
writeFileSync(join(dir, 'page.tsx'), `import React from 'react'; import { createRoot } from 'react-dom/client'; import { HumanGateCard } from '@/components/connect/HumanGateCard';
createRoot(document.getElementById('root')!).render(<HumanGateCard onPassed={() => { document.title = 'in'; }} />);`);
await build({ entryPoints: [join(dir, 'page.tsx')], bundle: true, outfile: join(dir, 'page.js'), alias, define: { ...define, 'process.env': '{}' }, loader: { '.css': 'local-css' }, jsx: 'automatic', nodePaths: [join(root, 'node_modules')], logLevel: 'error' });
await build({ stdin: { contents: `export * from '@/lib/g8/humanGate'; export { evalTargetAt, pathParams } from '@/lib/g8/humanGateMath';`, resolveDir: root }, bundle: true, platform: 'node', format: 'esm', outfile: join(dir, 'gate.mjs'), alias, external: ['@/lib/redis', 'ioredis'], logLevel: 'error' });
const gate = await import(pathToFileURL(join(dir, 'gate.mjs')).href);

let last = null; const why = {};
const server = createServer(async (req, res) => {
  const json = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (req.url.startsWith('/api/g8/humangate/challenge')) {
    const { token, payload } = gate.issueChallenge(new URL(req.url, 'http://x').searchParams.get('mode')); last = payload;
    return json(200, { challengeToken: token, seedHex: payload.seedHex, mode: payload.mode, difficulty: payload.difficulty, ttlSec: gate.HUMAN_GATE_TTL_SEC });
  }
  if (req.url.startsWith('/api/g8/humangate/verify')) {
    let raw = ''; for await (const c of req) raw += c;
    const v = await gate.verifyHumanGateSubmission(JSON.parse(raw), { redis: null }); const k = v.ok ? 'in' : v.reason; why[k] = (why[k] ?? 0) + 1;
    return json(v.ok ? 200 : 400, { ok: v.ok });
  }
  if (req.url === '/page.js' || req.url === '/page.css') { res.writeHead(200, { 'content-type': req.url.endsWith('js') ? 'text/javascript' : 'text/css' }); return res.end(readFileSync(join(dir, req.url.slice(1)))); }
  res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><meta name=viewport content="width=device-width"><link rel=stylesheet href=/page.css><div id=root></div><script>const f=window.fetch;window.fetch=async(...a)=>{const r=await f(...a);if(String(a[0]).includes("challenge")){const j=r.json.bind(r);r.json=async()=>{const v=await j();window.began=performance.now();return v}}return r}</script><script src=/page.js></script>');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--no-sandbox'] });

const gauss = () => Math.sqrt(-2 * Math.log(Math.random() || 1e-9)) * Math.cos(2 * Math.PI * Math.random());
const seconds = [];
for (let i = 0; i < tries; i++) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); await page.goto(url);
  await page.waitForFunction(() => window.began && document.querySelector('[data-phase=tracking] canvas'));
  const box = await page.locator('canvas').boundingBox(), grid = (box.width * 192) / 220, pad = (box.width * 14) / 220;
  const p = gate.pathParams(last.seedHex), t0 = Date.now() - (await page.evaluate(() => performance.now() - window.began));
  const who = { delay: 70 + Math.random() * 280, k: 3 + Math.random() * 9, noise: 0.05 + Math.random() * 0.25, cell: Math.random() };
  let x = 0.5 + gauss() * 0.2, y = 0.5 + gauss() * 0.2, vx = 0, vy = 0, at = Date.now(), still = 0; const start = at; let phase = 'tracking';
  while (phase === 'tracking' && Date.now() - start < 25_000) {
    await new Promise((r) => setTimeout(r, 7));
    const now = Date.now(), dt = Math.min(0.05, (now - at) / 1000); at = now; if (!dt || now < still) continue; if (Math.random() < 0.004) still = now + 150 + Math.random() * 350;
    const q = gate.evalTargetAt(p, Math.max(0, now - t0 - who.delay)), c = (v) => (who.cell * (Math.floor(v * 10) + 0.5)) / 10 + (1 - who.cell) * v;
    vx += (who.k * (c(q.x) - x) - vx) * 14 * dt + gauss() * who.noise * Math.sqrt(dt) * 3; vy += (who.k * (c(q.y) - y) - vy) * 14 * dt + gauss() * who.noise * Math.sqrt(dt) * 3;
    x = Math.min(1.04, Math.max(-0.04, x + vx * dt)); y = Math.min(1.04, Math.max(-0.04, y + vy * dt));
    await page.mouse.move(box.x + pad + x * grid, box.y + pad + y * grid);
    if (Math.random() < 0.15) phase = await page.locator('[data-phase]').getAttribute('data-phase');
  }
  if (phase === 'tracking') why['still trying after 25 s'] = (why['still trying after 25 s'] ?? 0) + 1;
  else { seconds.push((Date.now() - start) / 1000); await page.waitForFunction(() => /passed|failed/.test(document.querySelector('[data-phase]')?.dataset.phase ?? '')); }
  await page.close();
}
seconds.sort((a, b) => a - b);
console.log(`${why.in ?? 0} of ${tries} in at the first try; half of them within ${seconds[seconds.length >> 1]?.toFixed(1)} s, the slowest ${seconds.at(-1)?.toFixed(1)} s`, why);
await browser.close(); server.close();
process.exit((why.in ?? 0) === tries ? 0 : 1);
