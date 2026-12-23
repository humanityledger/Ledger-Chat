/**
 * scripts/ui/brand-audit.mjs: is the brand on every page, as it is painted? (docs/design/BRAND.md)
 *
 *   CHROMIUM=/path/to/chrome PLAYWRIGHT_CORE=/path/to/playwright-core/index.js \
 *     node scripts/ui/brand-audit.mjs http://localhost:3000 [out folder] [names, with commas]
 *
 * scripts/brand/check.mjs reads the sources. This opens every page and every screen of the harness on a phone and on a computer and
 * asks the browser which colours and which typefaces it painted, wherever they came from: a style, a library, an SVG or the
 * browser's own defaults. It also measures each line of text against the ground under it, and lists what is under 4.5 to 1 (3 to 1
 * for large text). WAIT=<ms> gives each page longer. SESSION=<JWT_SECRET of the server> opens them as a signed-in person. A colour is of the brand if scripts/brand/palette.mjs leaves it as it is, and a mix of two of them
 * (a transparency, a shade in between) is too. What is a picture (a photo, an avatar, a sticker, a gift, a token's mark, the
 * gold of a verified person) is marked in IGNORE and says why.
 */
import fs from 'node:fs';
import { lch, turn } from '../brand/palette.mjs';

const [, , BASE = 'http://localhost:3000', OUT = '', ONLY = ''] = process.argv;
const pw = (await import(process.env.PLAYWRIGHT_CORE || 'playwright-core')).default;
const H = '/chat?e2e=';
export const PAGES = {
  landing: '/', connect: '/connect', beta: '/beta', alpha: '/alpha', agent: '/agent', brief: '/brief', 'child-safety': '/child-safety', 'account-delete': '/account/delete',
  communities: '/communities', dashboard: '/dashboard', 'dashboard-example': '/dashboard?example=1', docs: '/docs', 'docs-brand': '/docs/brand', 'docs-changelog': '/docs/changelog', 'docs-audits': '/docs/audits', 'docs-whitepaper': '/docs/whitepaper',
  'docs-bn254': '/docs/bn254', 'docs-post-quantum': '/docs/post-quantum', 'docs-developers': '/docs/developers', 'docs-blog': '/docs/blog', 'docs-zkpassport': '/docs/zkpassport', 'docs-data': '/docs/data-inventory', 'docs-contact': '/docs/contact', 'docs-legal': '/docs/legal-notice', 'docs-missing': '/docs/nothing-here',
  fees: '/fees', 'how-it-works': '/how-it-works', join: '/join/abc123', lab: '/lab', 'open-elsewhere': '/open-elsewhere', operator: '/operator', play: '/play', protocol: '/protocol', record: '/record', scan: '/scan', security: '/security', settings: '/settings', 'settings-notifications': '/settings/notifications',
  status: '/status', support: '/support', trust: '/trust', u: '/u', verify: '/verify', wallet: '/wallet', missing: '/nothing-here',
  'h-list': `${H}chatlist`, 'h-empty': `${H}chatlist&state=empty`, 'h-loading': `${H}chatlist&state=loading`, 'h-contacts': `${H}chatlist&state=contacts`, 'h-select': `${H}chatlist&state=select`, 'h-stories': `${H}chatlist&state=stories`, 'h-folders': `${H}chatlist&state=folders`, 'h-folder-edit': `${H}chatlist&state=folder-edit`, 'h-archived': `${H}chatlist&state=archived`, 'h-search': `${H}chatlist&q=planos`,
  'h-conversation': `${H}conversation`, 'h-typing': `${H}conversation&state=typing`, 'h-media': `${H}conversation&state=media`, 'h-devices': `${H}conversation&state=devices`, 'h-viewer': `${H}conversation&state=viewer`, 'h-files': `${H}conversation&sheet=files`,
  'h-group': `${H}group`, 'h-group-info': `${H}group&view=info`, 'h-communities': `${H}communities`, 'h-reader': `${H}communities&view=reader`, 'h-members': `${H}communities&view=members`, 'h-member': `${H}communities&view=member`, 'h-manage': `${H}communities&view=manage`, 'h-create': `${H}communities&view=create-channels`, 'h-channels': `${H}communities&view=channels`, 'h-request': `${H}communities&view=request-sent`, 'h-open': `${H}communities&view=open`,
  'h-settings': `${H}settings`, 'h-support': `${H}support`, 'h-appeal': `${H}support&category=appeal&community=cm_hola`, 'h-gifts': `${H}gifts`, 'h-payments': `${H}payments`, 'h-r8': `${H}r8`, 'h-glass': `${H}glass`, 'h-operator': `${H}operator`, 'h-connect': `${H}connect`,
  ...Object.fromEntries('incoming incomingvideo outgoing audio wallet preparing proving settled failed creating createfail pin onboarding picker stickers callstab updates composer meeting human devices phonelink identity offline chaterror boundary sending island-incoming island-outgoing island-active island-reconnecting island-proof island-prooffail island-received island-recording island-message island-missed island-session island-success island-error island-warning island-info island-loading'.split(' ').map((x) => [`b-${x}`, `${H}brand&scene=${x}`])),
};
/** Pictures, other people's marks and the logos of Ledger Chat and Humanity Ledger, which are the operator's: they have colours of their own. */
const IGNORE = 'defs, [role="img"][aria-label="Ledger Chat"], [role="img"][aria-label="Humanity Ledger"], [style*="22.37%"], [data-harness-hues], img, canvas, video, iframe, picture, [data-brand-free], [class*="WalletGlyph"], [data-testid="gift-card"] svg, svg[data-token], nextjs-portal';
const FACES = /geist|martel|archivo|^(text|display|code)$/i, DEVICE = /^(-apple-system|system-ui|ui-monospace|ui-sans-serif|monospace|sans-serif|serif|BlinkMacSystemFont|Arial|Times New Roman)/i;

const near = (c) => { const [l, ch, h] = lch(c); return ch < 0.012 ? l > 0.985 || l < 0.02 ? 'pure' : 'grey' : `${Math.round(h / 20) * 20}°`; };
export const ofTheBrand = (hex) => {
  if (turn(hex) === hex) return true;
  const [l, c, h] = lch(hex); // a mix of paper, ink and lime stays between their hues, 55° and 130°
  return c < 0.006 ? false : h > 50 && h < 135 && (c < 0.03 || h > 105);
};

if (process.argv[1]?.endsWith('brand-audit.mjs')) {
  const b = await pw.chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const seen = new Map(); let pages = 0;
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  for (const [w, h, tag] of [[390, 844, 'phone'], [1440, 900, 'desk']]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 500, hasTouch: w < 500, reducedMotion: 'reduce', locale: 'en-US' });
    if (process.env.SESSION) {
      const { SignJWT } = await import('jose'), me = '0x1111111111111111111111111111111111111111', host = new URL(BASE).hostname;
      const jwt = await new SignJWT({ walletAddress: me, sub: me }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setIssuer('ledgerchat.org').setAudience('ledgerchat.org').setExpirationTime('1h').sign(new TextEncoder().encode(process.env.SESSION));
      await c.addCookies([{ name: 'hl_session', value: jwt, domain: host, path: '/' }, { name: 'system_handshake', value: me, domain: host, path: '/' }]);
    }
    const p = await c.newPage(); p.setDefaultTimeout(20_000);
    for (const [name, url] of Object.entries(PAGES)) {
      if (ONLY && !ONLY.split(',').includes(name)) continue;
      try { await p.goto(BASE + url, { waitUntil: 'domcontentloaded' }); } catch (e) { console.log(`?? ${tag} ${name} ${String(e).split('\n')[0]}`); continue; }
      await p.waitForTimeout(Number(process.env.WAIT) || 2200); pages++;
      const found = await p.evaluate((ignore) => {
        const out = new Map(), add = (kind, v, el) => { const k = `${kind}|${v}`; if (!out.has(k)) out.set(k, { n: 0, el: `${el.tagName.toLowerCase()}.${String(el.getAttribute('class') || '').split(/\s+/).slice(0, 3).join('.')}`.slice(0, 90), text: (el.textContent || '').trim().slice(0, 40) }); out.get(k).n++; };
        for (const el of document.querySelectorAll('body, body *')) {
          if (el.closest(ignore)) continue;
          const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
          const s = getComputedStyle(el); if (s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          if (own) { add('text', s.color, el); add('face', s.fontFamily.split(',')[0].replace(/["']/g, ''), el); }
          add('ground', s.backgroundColor, el);
          for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(s[`border${side}Width`]) > 0 && s[`border${side}Style`] !== 'none') add('border', s[`border${side}Color`], el);
          for (const m of (s.backgroundImage + s.boxShadow).matchAll(/rgba?\([^)]+\)/g)) add('paint', m[0], el);
          if (own && !el.closest('[disabled],[aria-disabled="true"]')) {
            // The first solid ground under the text; a picture or a gradient on the way means it is judged by eye.
            let g = null; const lay = []; for (let a = el; a; a = a.parentElement) { const q = getComputedStyle(a); if (q.backgroundImage !== 'none' || q.backdropFilter !== 'none' && q.backdropFilter) { g = null; break; } const m = q.backgroundColor.match(/[\d.]+/g).map(Number); if (m.length < 4 || m[3] > 0) lay.push(m); if (m.length < 4 || m[3] === 1) { g = m.slice(0, 3); break; } }
            if (g) {
              for (const m of lay.reverse().slice(1)) g = g.map((x, i) => x * (1 - m[3]) + m[i] * m[3]);
              const t = s.color.match(/[\d.]+/g).map(Number), ta = t[3] ?? 1, ink = g.map((x, i) => x * (1 - ta) + t[i] * ta);
              const L = (v) => { const [r, gg, b] = v.map((x) => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * gg + 0.0722 * b; };
              const [hi, lo] = [L(ink), L(g)].sort((x, y) => y - x), ratio = (hi + 0.05) / (lo + 0.05), big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && Number(s.fontWeight) >= 700);
              if (ratio < (big ? 3 : 4.5)) add('contrast', `${ratio.toFixed(1)} ${s.color} on ${g.map(Math.round).join(',')}`, el);
            }
          }
          if (el instanceof SVGElement && !['svg', 'g', 'defs', 'clipPath'].includes(el.tagName)) { if (s.fill !== 'none' && !(s.fill === 'rgb(0, 0, 0)' && s.stroke !== 'none')) add('fill', s.fill, el); if (s.stroke !== 'none') add('stroke', s.stroke, el); }
        }
        return [...out].map(([k, v]) => [k, v]);
      }, IGNORE);
      if (OUT) await p.screenshot({ path: `${OUT}/${name}-${tag}.png` });
      for (const [k, v] of found) {
        const [kind, val] = [k.slice(0, k.indexOf('|')), k.slice(k.indexOf('|') + 1)];
        let bad = null;
        if (kind === 'contrast') bad = val;
        else if (kind === 'face') { if (!FACES.test(val) && !DEVICE.test(val)) bad = val; else if (DEVICE.test(val)) bad = `${val} (the device's)`; }
        else { const m = val.match(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/); if (!m || Number(m[4] ?? 1) < 0.02) continue; const hex = '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join(''); if (!ofTheBrand(hex)) bad = `${hex} ${near(hex)}`; }
        if (!bad) continue;
        const key = `${kind === 'face' || kind === 'contrast' ? kind : 'colour'} ${bad}`; if (!seen.has(key)) seen.set(key, new Map()); const where = seen.get(key); if (!where.has(name)) where.set(name, `${kind} ${v.el} «${v.text}» ×${v.n}`);
      }
    }
    await c.close();
  }
  await b.close();
  for (const [k, where] of [...seen].sort((x, y) => y[1].size - x[1].size)) console.log(`${k}  ${where.size} pages: ${[...where.keys()].slice(0, 5).join(', ')}\n      ${[...where.values()][0]}`);
  console.log(`\n${pages} screens read, ${seen.size} colours or typefaces to look at.`);
}
