/**
 * The island's motion stays on the compositor (11 Dec 2026): appearing, morphing and ringing animate
 * transform and opacity only. An animated blur filter and an animated box-shadow repainted the
 * capsule on every frame, which dropped frames on phones during calls.
 */
import fs from 'node:fs';

const motion = fs.readFileSync('components/activities/motion.ts', 'utf8');
const css = fs.readFileSync('components/activities/activities.module.css', 'utf8');

const keyframes = (name: string) => css.match(new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';

describe('island motion', () => {
  it('appear and exit animate opacity and scale, never a filter', () => {
    expect(motion).not.toMatch(/filter:\s*'blur/);
    expect(motion).toMatch(/initial: \{ opacity: 0, scale: 0\.9 \}/);
  });
  it('the incoming-call ring grows a disc with transform and opacity', () => {
    const ring = keyframes('avatarRing');
    expect(ring).toMatch(/transform: scale\(1\.55\)/);
    expect(ring).not.toMatch(/box-shadow/);
    expect(css).toMatch(/\.avatarRinging::after \{[\s\S]*?animation: avatarRing/);
  });
  it('reduced motion still stops every loop, the ring included', () => {
    expect(css).toMatch(/\.avatarRinging::after \{ animation: none; \}|\.avatarRinging::after \{ opacity: 0; \}/);
    expect(css).toMatch(/\.dotRinging::after, \.avatarRinging::after \{ animation: none; \}/);
  });
});
