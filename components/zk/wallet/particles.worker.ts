/**
 * The wallet's gold dust, drawn off the main thread (3 Dec 2026). The page hands over its canvas
 * (transferControlToOffscreen) and sends bursts; this worker draws them on its own clock, so the
 * private wallet's proving and syncing in the page cannot freeze them. Reads nothing else.
 */
import { Dust, makeSprites } from './particles-engine';

type Msg =
  | { type: 'init'; canvas: OffscreenCanvas; dpr: number; w: number; h: number }
  | { type: 'resize'; dpr: number; w: number; h: number }
  | { type: 'burst'; kind: 'send' | 'receive'; x: number; y: number };

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Msg>) => void) | null;
  requestAnimationFrame?: (cb: (t: number) => void) => number;
};

let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let dust: Dust | null = null;
let dpr = 1, w = 0, h = 0, running = false;

// Workers in Chrome and Firefox have requestAnimationFrame; elsewhere a 60 Hz timer.
const nextFrame = (cb: () => void) => (scope.requestAnimationFrame ? scope.requestAnimationFrame(() => cb()) : setTimeout(cb, 16));

function loop() {
  if (!dust || !ctx) { running = false; return; }
  const more = dust.tick(ctx as unknown as CanvasRenderingContext2D, performance.now(), dpr, w, h);
  if (more) nextFrame(loop);
  else running = false;
}

scope.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    canvas = m.canvas; dpr = m.dpr; w = m.w; h = m.h;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx = canvas.getContext('2d');
    dust = new Dust(makeSprites((size) => { const c = new OffscreenCanvas(size, size); return { canvas: c, ctx: c.getContext('2d') }; }, dpr));
  } else if (m.type === 'resize' && canvas) {
    dpr = m.dpr; w = m.w; h = m.h;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  } else if (m.type === 'burst' && dust) {
    dust.add({ kind: m.kind, x: m.x, y: m.y }, performance.now(), { w, h });
    if (!running) { running = true; nextFrame(loop); }
  }
};
