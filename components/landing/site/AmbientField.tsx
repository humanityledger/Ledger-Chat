/**
 * The field behind the landing (29 Nov 2026): the identity card's guilloché hairlines at the scale of the page.
 *
 * 21 Dec 2026 (deep pass, Stage 4): the holographic foil, the lavender and gold lights and the animation frame loop that
 * moved them with the pointer and the scroll are gone. Gold means verified and nothing else, and a texture that encodes
 * nothing should not cost a phone a frame loop. What remains is static, so this is no longer a client component.
 */
import React from 'react';
import m from './immersive.module.css';

const RINGS = (() => {
  const out: string[] = [];
  for (let ring = 0; ring < 18; ring++) {
    const R = 240 + ring * 34, amp = 5 + (ring % 4) * 2, k = 9 + (ring % 5) * 2;
    const pts: string[] = [];
    for (let i = 0; i <= 360; i += 2) {
      const a = (i * Math.PI) / 180, r = R + amp * Math.sin(k * a + ring * 0.7);
      pts.push(`${(850 + r * Math.cos(a)).toFixed(1)} ${(850 + r * Math.sin(a)).toFixed(1)}`);
    }
    out.push(`M${pts.join('L')}Z`);
  }
  return out;
})();

export function AmbientField() {
  return (
    <div className={m.ambient} aria-hidden="true">
      <svg className={m.ambGuil} viewBox="0 0 1700 1700">{RINGS.map((d, i) => <path key={i} d={d} />)}</svg>
    </div>
  );
}
