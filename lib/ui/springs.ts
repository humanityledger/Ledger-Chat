/**
 * lib/ui/springs.ts: the three springs of Ledger Chat's liquid glass, for Framer Motion.
 *
 * The same physics as the CSS curves in app/liquid-glass.css (unit mass), so a capsule moved by
 * Framer and a knob moved by CSS settle the same way:
 *   bounce  k 400, c 20  (zeta 0.50, overshoot 16 %, ~705 ms)  a press let go
 *   glide   k 460, c 27  (zeta 0.63, overshoot 7.7 %, ~543 ms) something that travels: knobs, capsules
 *   settle  k 520, c 44  (zeta 0.97, no overshoot, ~405 ms)    something that arrives: sheets
 */
export const SPRING = {
  bounce: { type: 'spring', stiffness: 400, damping: 20, mass: 1 },
  glide: { type: 'spring', stiffness: 460, damping: 27, mass: 1 },
  settle: { type: 'spring', stiffness: 520, damping: 44, mass: 1 },
} as const;

/** No motion for people who asked for less of it: the change is still shown, at once. */
export const INSTANT = { duration: 0 } as const;
