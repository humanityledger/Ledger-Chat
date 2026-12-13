// Runs inside a rendered board. Returns a list of findings [{k: kind, m: message}].
(opts) => {
  const W = innerWidth, H = innerHeight, F = [];
  const add = (k, m) => F.push({ k, m: String(m).replace(/\s+/g, ' ').trim().slice(0, 140) });
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('.sr'); };
  const txt = (e) => (e.innerText || e.textContent || '').trim();
  const all = [...document.body.querySelectorAll('*')];
  const parseC = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (top, bot) => { const a = top[3]; return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]; };
  function bgOf(e, pt) {
    if (pt) { // paint order at the text: overlays such as scrims count, things painted above the text are reported
      const st = document.elementsFromPoint(pt[0], pt[1]); const i = st.indexOf(e);
      if (i >= 0) {
        for (const o of st.slice(0, i)) { if (e.contains(o) || o.contains(e)) continue; const c = parseC(getComputedStyle(o).backgroundColor); if (c && c[3] >= 0.99) add('covered', `«${(e.innerText || '').trim().slice(0, 60)}» tapado por ${o.className || o.tagName}`); }
        const layers = [];
        for (const o of st.slice(i)) { const cs = getComputedStyle(o); if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; const c = parseC(cs.backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; } }
        let out = [255, 255, 255, 1]; for (let k = layers.length - 1; k >= 0; k--) out = blend(layers[k], out); return out;
      }
    }
    const stack = [];
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; // gradient or image: judged by eye
      const c = parseC(cs.backgroundColor);
      if (c && c[3] > 0) { stack.push(c); if (c[3] >= 1) break; }
    }
    let out = [255, 255, 255, 1];
    for (let i = stack.length - 1; i >= 0; i--) out = blend(stack[i], out);
    return out;
  }
  const scroller = (e) => { for (let n = e.parentElement; n; n = n.parentElement) { const cs = getComputedStyle(n); if (/(auto|scroll)/.test(cs.overflowX + cs.overflowY)) return n; } return null; };

  // 1. leaf text nodes: size, contrast, clipping, off-screen, overlap
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const boxes = [];
  for (let t; (t = walker.nextNode());) {
    const s = t.nodeValue.trim(); if (!s) continue;
    const e = t.parentElement; if (!e || !vis(e) || e.closest('script,style,svg,[aria-hidden="true"]')) continue;
    const cs = getComputedStyle(e);
    const fs = parseFloat(cs.fontSize), fw = parseInt(cs.fontWeight, 10);
    if (fs < 12) add('font<12', `${fs}px «${s}»`);
    const col = parseC(cs.color);
    let op = 1; for (let n = e; n; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity);
    const rr = e.getBoundingClientRect();
    const bg = bgOf(e, rr.left >= 0 && rr.top >= 0 && rr.left < W && rr.top < H ? [Math.min(rr.left + 2, W - 1), Math.min(rr.top + rr.height / 2, H - 1)] : null);
    const ellip = cs.textOverflow === 'ellipsis' || e.closest('.cl2');
    if (col && bg) {
      const fg = blend([col[0], col[1], col[2], col[3] * op], bg);
      const L1 = lum(fg), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const large = fs >= 24 || (fs >= 18.66 && fw >= 600);
      const need = e.closest('button:disabled,[aria-disabled="true"]') ? 0 : large ? 3 : 4.5;
      if (ratio < need) add('contrast', `${ratio.toFixed(2)}:1 «${s}» (${cs.color} sobre rgb(${bg.slice(0, 3).map(Math.round)}))`);
    }
    const range = document.createRange(); range.selectNodeContents(t);
    for (const r of range.getClientRects()) {
      if (r.width < 1) continue;
      const sc = scroller(e);
      const inScroll = sc && /(auto|scroll)/.test(getComputedStyle(sc).overflowX);
      if (!inScroll && !ellip && !e.closest('[data-swipe]') && (r.right > W + 1 || r.left < -1)) add('off-x', `«${s}»`);
      if (r.bottom > H + 1 && !opts.allowLow) add('off-y', `«${s}» baja hasta ${Math.round(r.bottom)}px`);
      boxes.push({ r: ellip ? e.getBoundingClientRect() : r, e, s });
    }
    // clipped by an ancestor with overflow hidden (not an intended single-line ellipsis)
    for (let n = e; n && n !== document.body; n = n.parentElement) {
      const ncs = getComputedStyle(n);
      if (ncs.overflow === 'visible' && ncs.overflowX === 'visible' && ncs.overflowY === 'visible') continue;
      if (/(auto|scroll)/.test(ncs.overflowX + ncs.overflowY)) break;
      const nr = n.getBoundingClientRect();
      for (const r of range.getClientRects()) {
        if (r.width < 1) continue;
        const cutX = r.right > nr.right + 1 || r.left < nr.left - 1, cutY = r.bottom > nr.bottom + 1 || r.top < nr.top - 1;
        if ((cutX || cutY) && !(cutX && ncs.textOverflow === 'ellipsis')) { add('clipped', `«${s}» recortado por ${n.className || n.tagName}`); break; }
      }
      break;
    }
    if (e.scrollWidth > e.clientWidth + 1 && cs.textOverflow === 'ellipsis') add('ellipsis', `«${s}»`);
    if (e.classList.contains('cl2') && e.scrollHeight > e.clientHeight + 1) add('ellipsis', `2 líneas: «${s}»`);
    if (/\{\{|\}\}|undefined|NaN|\[object|null\b/.test(s)) add('hole', `«${s}»`);
  }
  // overlap between text boxes of different elements (not nested)
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (x > 2 && y > 3) add('overlap', `«${a.s}» ↔ «${b.s}»`);
  }
  // 2. controls: name, size
  for (const e of all) {
    if (!vis(e)) continue;
    const role = e.getAttribute('role');
    const ctl = e.matches('button,a[href],input,select,textarea,[role=switch],[role=radio],[role=checkbox],[role=tab],[role=option]');
    if (!ctl) continue;
    const r = e.getBoundingClientRect();
    const name = (e.getAttribute('aria-label') || txt(e) || e.getAttribute('title') || (e.labels && e.labels[0] && txt(e.labels[0])) || e.getAttribute('placeholder') || '').trim();
    if (!name && !e.getAttribute('aria-labelledby')) add('no-name', `<${e.tagName.toLowerCase()} class="${e.className}">`);
    const inlineLink = e.tagName === 'A' && getComputedStyle(e).display === 'inline';
    if (!inlineLink && !e.classList.contains('sw') && e.tagName !== 'INPUT' && !(role === 'radio' && e.classList.contains('rd')) && (r.height < 32 || r.width < 32)) add('target<32', `${Math.round(r.width)}×${Math.round(r.height)} «${name}»`);
    if (e.classList.contains('sw')) { const af = getComputedStyle(e, '::after'); if (af.content === 'none' || af.position !== 'absolute') add('target<32', `interruptor sin área ampliada «${name}»`); continue; }
    if (e.tagName === 'BUTTON' && e.getAttribute('type') !== 'button' && e.getAttribute('type') !== 'submit') add('button-type', `«${name}»`);
    if ((role === 'switch' || role === 'radio' || role === 'checkbox') && !e.hasAttribute('aria-checked')) add('aria', `${role} sin aria-checked «${name}»`);
    if (role === 'radio' && !e.closest('[role=radiogroup]')) add('aria', `radio fuera de radiogroup «${name}»`);
    if (e.tagName === 'A' && /\.dc\.html/.test(e.getAttribute('href'))) (window.__links = window.__links || []).push(e.getAttribute('href'));
  }
  // button labels must fit on one line
  for (const e of document.querySelectorAll('button, a.bp, a.bs, [role=tab]')) {
    if (!vis(e)) continue; const t = txt(e); if (!t) continue;
    if (!(e.matches('.bp,.bs,[role=tab]') || (t.length <= 24 && !e.matches('.ch,.row')))) continue;
    const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) {
      if (!n.nodeValue.trim()) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const tops = new Set([...rg.getClientRects()].filter(r => r.width > 1).map(r => Math.round(r.top / 4)));
      if (tops.size > 1) { add('wrap-button', `«${t}»`); break; }
    }
    if (e.scrollWidth > e.clientWidth + 1) add('wrap-button', `desborda «${t}»`);
  }
  // 3. headings, ids, images
  const h1 = document.querySelectorAll('h1').length; if (h1 !== 1) add('h1', `${h1} títulos h1`);
  let last = 0; for (const h of document.querySelectorAll('h1,h2,h3,h4')) { const l = +h.tagName[1]; if (l > last + 1) add('headings', `salto a ${h.tagName} «${txt(h)}»`); last = l; }
  const ids = {}; for (const e of document.querySelectorAll('[id]')) { if (ids[e.id]) add('dup-id', e.id); ids[e.id] = 1; }
  for (const e of document.querySelectorAll('img')) if (!e.hasAttribute('alt')) add('alt', e.src);
  for (const e of document.querySelectorAll('input,textarea,select')) if (e.type !== 'hidden' && !(e.labels && e.labels.length) && !e.getAttribute('aria-label')) add('label', `campo sin etiqueta ${e.name || e.id}`);
  // 4. norm: looping motion, dot status, gold
  for (const e of all) {
    const cs = getComputedStyle(e);
    if (cs.animationName !== 'none' && cs.animationIterationCount === 'infinite') add('loop', `animación infinita ${cs.animationName}`);
    const r = e.getBoundingClientRect();
    if (vis(e) && r.width <= 12 && r.height <= 12 && r.width >= 4 && Math.abs(r.width - r.height) < 1 && parseFloat(cs.borderRadius) >= r.width / 2 - 0.5 && !e.closest('svg') && !e.children.length && !txt(e)) {
      const c = parseC(cs.backgroundColor); if (c && c[3] > 0 && !(c[0] === 255 && c[1] === 255 && c[2] === 255)) add('dot', `punto ${Math.round(r.width)}px ${cs.backgroundColor}`);
    }
  }
  return { findings: F, links: [...new Set(window.__links || [])], errors: window.__dcErrors || [], text: document.body.innerText.replace(/\s+/g, ' ').trim() };
}
