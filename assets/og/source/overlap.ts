/**
 * The preview of /play (assets/og/overlap-og.jpg, 2400 x 1260), drawn with the art of the game. Bundle it for a
 * browser (esbuild, alias @ to the repository), open it with Archivo loaded as "Archivo" and save the canvas.
 */
import { drawBubble, type Look } from '@/components/play/art';
import { RADIUS } from '@/lib/play/engine';

const W = 1200, H = 630, S = 2;

export async function paint(): Promise<HTMLCanvasElement> {
  const el = document.createElement('canvas'); el.width = W * S; el.height = H * S;
  const c = el.getContext('2d')!; c.scale(S, S);
  await document.fonts.load('900 100px Archivo');
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fff4d6'); g.addColorStop(0.55, '#fddc98'); g.addColorStop(1, '#f7b267');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (const [x, y, w, color] of [[-60, 470, 420, '#f0a65a'], [820, 440, 460, '#ec9a4e'], [300, 545, 600, '#d97d3e']] as const) { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, 300, 60); c.fill(); }
  const look = (x: number, y: number, o: Partial<Look> = {}): Look => ({ lx: (430 - x) / 700, ly: -0.2 + (300 - y) / 900, blink: 0, fear: 0, joy: 0, t: 0.35 + x, ...o });
  const put = (size: number, x: number, y: number, k: number, a = 0, o: Partial<Look> = {}): void => drawBubble(c, 'bubble', size, x, y, RADIUS[size] * k, a, S * k, 'classic', look(x, y, o));
  put(9, 1086, 505, 1.12, 0.08); put(8, 640, 540, 0.94, -0.06); put(10, 860, 432, 1.3, 0);
  put(7, 1090, 312, 1.06, 0.12, { joy: 1 }); put(6, 968, 208, 1.02, -0.1); put(5, 1112, 160, 1.12, 0.1); put(4, 762, 236, 1.12, -0.12); put(3, 868, 152, 1.15, 0.1);
  put(2, 700, 392, 1.3, -0.15); put(1, 1008, 92, 1.35, 0.12, { joy: 1 }); put(0, 640, 318, 1.5, 0);
  drawBubble(c, 'gold', 0, 1172, 62, 26, 0.2, S, 'classic', look(0, 0));
  c.fillStyle = '#15171c'; c.textBaseline = 'alphabetic';
  c.font = '900 168px Archivo'; c.letterSpacing = '-8px'; c.fillText('Overlap', 52, 214);
  c.letterSpacing = '-1px'; c.font = '700 45px Archivo'; c.fillText('How far can you take', 62, 290); c.fillText('the conversation?', 62, 342);
  c.fillStyle = '#15171c'; c.beginPath(); c.roundRect(60, 392, 408, 68, 34); c.fill();
  c.fillStyle = '#ffd76a'; c.letterSpacing = '0px'; c.font = '800 33px Archivo'; c.fillText('ledgerchat.org/play', 92, 437);
  return el;
}
