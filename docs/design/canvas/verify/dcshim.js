// Minimal stand-in for the canvas runtime, only for verification: holes, sc-if, sc-for, onClick.
(function () {
  window.__dcErrors = [];
  class DCLogic {
    constructor(p) { this.props = p || {}; this.state = {}; }
    setState(u) { Object.assign(this.state, typeof u === 'function' ? u(this.state) : u); window.__dcRender(); }
  }
  window.DCLogic = DCLogic;
  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  const get = (path, ctx) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ctx);
  function fill(str, ctx) {
    return str.replace(HOLE, (_, p) => { const v = get(p, ctx); return v == null ? '{{' + p + '}}' : String(v); });
  }
  function proc(node, ctx) {
    if (node.nodeType === 3) { if (node.nodeValue.includes('{{')) node.nodeValue = fill(node.nodeValue, ctx); return; }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (tag === 'sc-for' || tag === 'sc-if') {
      const frag = document.createDocumentFragment();
      if (tag === 'sc-for') {
        const m = /^\{\{\s*([^}]+?)\s*\}\}$/.exec(node.getAttribute('list') || '');
        const list = m ? get(m[1], ctx) : null;
        if (!Array.isArray(list)) window.__dcErrors.push('sc-for list not an array: ' + node.getAttribute('list'));
        for (const item of list || []) {
          const c = { ...ctx, [node.getAttribute('as')]: item };
          for (const ch of node.childNodes) { const k = ch.cloneNode(true); frag.appendChild(k); proc(k, c); }
        }
      } else {
        const m = /^\{\{\s*([^}]+?)\s*\}\}$/.exec(node.getAttribute('value') || '');
        const v = m ? get(m[1], ctx) : undefined;
        if (v === undefined) window.__dcErrors.push('sc-if value undefined: ' + node.getAttribute('value'));
        if (v) for (const ch of node.childNodes) { const k = ch.cloneNode(true); frag.appendChild(k); proc(k, ctx); }
      }
      node.replaceWith(frag);
      return;
    }
    for (const a of [...node.attributes]) {
      if (!a.value.includes('{{')) continue;
      if (a.name.startsWith('on')) {
        const m = /^\{\{\s*([^}]+?)\s*\}\}$/.exec(a.value);
        const fn = m ? get(m[1], ctx) : null;
        node.removeAttribute(a.name);
        if (typeof fn !== 'function') { window.__dcErrors.push('handler is not a function: ' + a.value); continue; }
        node.addEventListener(a.name.slice(2), (e) => { try { fn(e); } catch (err) { window.__dcErrors.push('handler threw: ' + err.message); } });
        node.setAttribute('data-dc-click', '1');
      } else node.setAttribute(a.name, fill(a.value, ctx));
    }
    for (const ch of [...node.childNodes]) proc(ch, ctx);
  }
  document.addEventListener('DOMContentLoaded', () => {
    const x = document.querySelector('x-dc');
    const helmet = x.querySelector('helmet');
    if (helmet) { for (const ch of [...helmet.childNodes]) document.head.appendChild(ch); helmet.remove(); }
    const tpl = document.createElement('template');
    tpl.innerHTML = x.innerHTML;
    x.innerHTML = '';
    const host = document.createElement('div'); host.id = 'dc-root'; host.style.cssText = 'display:contents';
    x.replaceWith(host);
    const sc = document.querySelector('script[data-dc-script]');
    let inst = null;
    try {
      // An inline <script> runs synchronously when appended, like the canvas engine does; no
      // Function constructor (the "Static Security Analysis" job refuses that pattern repo-wide).
      const run = document.createElement('script');
      run.textContent = sc.textContent + '\n;window.__dcComponent = typeof Component === "undefined" ? null : Component;';
      document.head.appendChild(run);
      run.remove();
      const C = window.__dcComponent;
      inst = C ? new C({}) : null;
    } catch (e) { window.__dcErrors.push('script failed: ' + e.message); }
    window.__dcRender = () => {
      let vals = {};
      try { vals = inst && inst.renderVals ? inst.renderVals() || {} : {}; } catch (e) { window.__dcErrors.push('renderVals threw: ' + e.message); }
      const t = tpl.content.cloneNode(true);
      for (const ch of [...t.childNodes]) proc(ch, vals);
      host.innerHTML = ''; host.appendChild(t);
    };
    window.__dcRender();
    window.__dcReady = true;
  });
})();
