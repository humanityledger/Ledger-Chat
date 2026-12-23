/**
 * scripts/brand/lottie.mjs: the animations the app plays, in the brand's colours (docs/design/BRAND.md).
 *
 *   node scripts/brand/lottie.mjs          rewrites them; run it twice and nothing changes the second time
 *
 * A Lottie file writes its colours as three numbers from 0 to 1, so scripts/brand/apply.mjs, which reads colours as they are
 * written in our sources, does not see them. Only fills and strokes change, never a shape or a time. White is paper here.
 */
import fs from 'node:fs';
import { hex, PAPER, rgb, turn } from './palette.mjs';

const FILES = ['new-conversation-chit-chatting', 'send-confirmation', 'send-confirmation-plane', 'typing', 'welcome-notification'];
const ours = (v) => { const c = hex(v.slice(0, 3).map((x) => x * 255)), to = c === '#ffffff' ? PAPER : c === '#c6ff00' ? '#c8fa00' : turn(c); return to === c ? v : [...rgb(to).map((x) => Math.round((x / 255) * 1e4) / 1e4), ...v.slice(3)]; };
function walk(o) {
  if (!o || typeof o !== 'object') return;
  if ((o.ty === 'fl' || o.ty === 'st') && Array.isArray(o.c?.k)) { if (typeof o.c.k[0] === 'number') o.c.k = ours(o.c.k); else for (const q of o.c.k) for (const at of ['s', 'e']) if (Array.isArray(q[at])) q[at] = ours(q[at]); }
  for (const v of Object.values(o)) walk(v);
}
for (const f of FILES) {
  const p = `public/lottie/${f}.json`, was = fs.readFileSync(p, 'utf8'), d = JSON.parse(was); walk(d);
  const now = JSON.stringify(d); if (now !== was.trim()) { fs.writeFileSync(p, now); console.log(p); }
}
