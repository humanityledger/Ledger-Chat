/*
 * scripts/landing/devices-capture.js: captures the device renders of the landing (9 December 2026).
 *
 * Paste into the browser console on https://freeiphonemockup.com/ (desktop browser, window left at
 * one size for the whole run) and wait for "devices-capture.json" to download, about five minutes.
 * Then, from the repository root:
 *   python3 scripts/landing/devices.py --capture ~/Downloads/devices-capture.json
 *
 * What it does, through the page's own controls and its own PNG export (no download per image):
 *   - iPhone 18 Pro, Black, 3/4 view, 4096 px: once with a pure white screen, once with a pure black
 *     one (the difference is the display mask of the hero);
 *   - iPhone Duo, Night Sky, front view, the app's inner and cover screens from this repository
 *     (scripts/landing/devices-src/duo-inner.png, duo-cover.png), fold angle 0 to 180 every 2 degrees.
 *
 * The generator crops each export to the phone's outline, so the crop moves from frame to frame. The
 * script records where each crop sits on the generator's canvas: the export camera is a fresh
 * PerspectiveCamera whose constructor sets `isPerspectiveCamera`, so a setter on Object.prototype
 * sees it being made and wraps its setViewOffset(fullWidth, fullHeight, x, y, width, height). With
 * that rectangle every frame is placed back exactly (scripts/landing/devices.py), with no image
 * registration. Each fold frame is resampled in the page to T pixels per canvas pixel, so all frames
 * share one scale, and kept as WebP.
 */
(async () => {
  const SCREENS = 'https://raw.githubusercontent.com/humanityledger/ledger-chat/main/scripts/landing/devices-src/';
  const T = 3.4;
  const Q = 0.9;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (sel) => document.querySelector(sel);
  const byLabel = (label) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').trim() === label);

  // 1. Hooks: the export camera's crop, and the exported PNG without a download.
  const vo = [];
  const blobs = new Map();
  const captured = [];
  Object.defineProperty(Object.prototype, 'isPerspectiveCamera', {
    configurable: true,
    get() { return undefined; },
    set(v) {
      Object.defineProperty(this, 'isPerspectiveCamera', { value: v, writable: true, configurable: true, enumerable: true });
      const proto = Object.getPrototypeOf(this);
      this.setViewOffset = function (...a) { vo.push(a.slice()); return proto.setViewOffset.apply(this, a); };
    },
  });
  const createURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (o) => { const u = createURL(o); if (o instanceof Blob && o.type === 'image/png') blobs.set(u, { blob: o, vo: vo[vo.length - 1] }); return u; };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && this.href.startsWith('blob:') && blobs.has(this.href)) { captured.push(blobs.get(this.href)); return; }
    return click.call(this);
  };

  const setFile = async (blob, name) => {
    const input = $('#image-input');
    const dt = new DataTransfer();
    dt.items.add(new File([blob], name, { type: blob.type }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(800);
  };
  const solid = (color) => new Promise((r) => { const c = document.createElement('canvas'); c.width = 1206; c.height = 2618; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); c.toBlob(r, 'image/png'); });
  const setHinge = (a) => { const el = $('#hinge'); el.value = String(a); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const exportOne = async () => {
    const n = captured.length;
    $('[data-resolution="4096"]').click();
    [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Download PNG').click();
    for (let i = 0; i < 400 && captured.length === n; i++) await sleep(100);
    if (captured.length === n) throw new Error('no export: ' + ($('#export-size-note')?.textContent || ''));
    const e = captured.pop();
    blobs.clear();
    return e;
  };
  const encode = async (blob, type, q, w, h) => {
    const bmp = await createImageBitmap(blob, w ? { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none' } : { premultiplyAlpha: 'none' });
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    bmp.close();
    return new Promise((r) => c.toBlob(r, type, q));
  };
  const b64 = (blob) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
  const items = {};

  // 2. iPhone 18 Pro, Black, 3/4 view, white then black screen.
  $('[data-device="pro"]').click();
  await sleep(1500);
  byLabel('Black').click();
  $('[data-preset="angle"]').click();
  await sleep(1500);
  for (const [key, color] of [['p18white', '#ffffff'], ['p18black', '#000000']]) {
    await setFile(await solid(color), key + '.png');
    const e = await exportOne();
    items[key] = { meta: { vo: e.vo }, data: await b64(await encode(e.blob, 'image/webp', 1.0)) };
    console.log('captured', key);
  }

  // 3. iPhone Duo, Night Sky, front view, the app on both displays, 0 to 180 degrees.
  $('[data-device="duo"]').click();
  await sleep(2500);
  byLabel('Night Sky').click();
  await sleep(1500);
  for (const [slot, file] of [['inner', 'duo-inner.png'], ['cover', 'duo-cover.png']]) {
    $(`[data-screen="${slot}"]`).click();
    await sleep(300);
    await setFile(await fetch(SCREENS + file).then((r) => r.blob()), file);
  }
  $('[data-preset="front"]').click();
  await sleep(800);
  for (let a = 0; a <= 180; a += 2) {
    setHinge(a);
    await sleep(200);
    const e = await exportOne();
    const [, , , , vw, vh] = e.vo;
    const w = Math.round(vw * T);
    const h = Math.round(vh * T);
    const key = 'd' + String(a).padStart(3, '0');
    items[key] = { meta: { a, vo: e.vo, size: [w, h], T }, data: await b64(await encode(e.blob, 'image/webp', Q, w, h)) };
    console.log('captured', key);
  }

  // 4. One file with everything.
  const out = new Blob([JSON.stringify({ made: new Date().toISOString(), T, items })], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = createURL(out);
  link.download = 'devices-capture.json';
  click.call(link);
  console.log('done: devices-capture.json');
})();
