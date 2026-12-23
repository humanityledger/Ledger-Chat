// Lab (never merged): which part of the landing costs WebKit its slow frames.
import { webkit, devices } from 'playwright';
const base = process.argv[2] || 'http://localhost:3100';
const START = `(() => { const P = window.__perf = { g: [], on: true }; let last = performance.now();
  const tick = (t) => { if (!P.on) return; P.g.push([t - last, scrollY]); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`;
const STOP = `(() => { const P = window.__perf; P.on = false; const G = P.g.slice(2); const g = G.map((x) => x[0]).sort((a, b) => a - b); const q = (x) => +g[Math.min(g.length - 1, Math.floor(g.length * x))].toFixed(0);
  const S = [...document.querySelectorAll('main > section, main article, footer, #sign-up [class*=immersive_show], #sign-up [class*=levels], #sign-up [class*=sees]')].map((e) => { const r = e.getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY, e.id || String(e.className).slice(0, 24)]; });
  const at = (y) => (S.filter((s) => s[0] < y + innerHeight && s[1] > y).map((s) => s[2]).slice(-3).join('+'));
  return { n: g.length, med: q(0.5), p90: q(0.9), p95: q(0.95), max: q(1), over28: g.filter((x) => x > 28.5).length, slow: G.map((x) => x).sort((a, b) => b[0] - a[0]).slice(0, 9).map((x) => Math.round(x[0]) + '@' + Math.round(x[1]) + ':' + at(x[1])) }; })()`;
const V = {
  base: '', noMask: '*{-webkit-mask-image:none!important;mask-image:none!important}', noShadow: '*{box-shadow:none!important}', noAmbient: '[class*=immersive_ambient]{display:none!important}',
  noWill: '*{will-change:auto!important}', noMocks: 'figure[class*=site_mock]{visibility:hidden!important}figure[class*=site_mock] *{visibility:hidden!important}', noDuo: '#iphone-duo{visibility:hidden!important}#iphone-duo *{visibility:hidden!important}',
  noStory: '#sign-up *{visibility:hidden!important}', noAnim: '*,*::before,*::after{animation:none!important;transition:none!important}', noImg: 'img,video,canvas{visibility:hidden!important}', noSvg: 'svg{visibility:hidden!important}',
  noGradient: '*{background-image:none!important}', nothing: 'main,footer{visibility:hidden!important}main *,footer *{visibility:hidden!important}', base2: '',
};
for (const [name, css] of Object.entries(V)) {
  const b = await webkit.launch(); const { defaultBrowserType, ...o } = devices['iPhone 15']; // eslint-disable-line no-unused-vars
  const p = await (await b.newContext(o)).newPage(); await p.goto(base + '/', { waitUntil: 'networkidle' }).catch(() => {}); if (css) await p.addStyleTag({ content: css }).catch((e) => console.log('style', e.message));
  await p.waitForTimeout(1200); const h = await p.evaluate('document.documentElement.scrollHeight - innerHeight');
  for (let run = 0; run < 3; run++) { await p.evaluate('scrollTo(0,0)'); await p.waitForTimeout(400); await p.evaluate(START);
    for (const t of [h, 0]) for (let i = 1; i <= 24; i++) { await p.evaluate(`scrollTo(0, ${Math.round(t ? (h * i) / 24 : h - (h * i) / 24)})`); await p.waitForTimeout(50); }
    const r = await p.evaluate(STOP); if (run) console.log('LAB', name, run, JSON.stringify(name.startsWith('base') || run === 1 ? r : { ...r, slow: undefined })); }
  await b.close();
}
