/**
 * lib/chat/contrast.ts — "More contrast" and what Settings › Accessibility shows about motion
 * (designs 221 and 232, 23 Dec 2026).
 *
 * More contrast is the synced setting `high_contrast` (lib/settings/schema.ts). When it is on,
 * lib/wallet/SettingsEnginePXE.ts puts CONTRAST_CLASS on <html>, and app/ledger-ds.css darkens the
 * borders and the secondary text through the --ld-* tokens (screens built with the ld-* pieces).
 * The status colours (ok, warn, danger) and gold do not change. Nothing leaves the device beyond
 * the setting itself, which travels with the rest of your settings to your other devices.
 *
 * Reduce motion has no switch of its own in the app: everything follows the device's setting
 * (framer-motion's MotionConfig reducedMotion="user" in components/Providers.tsx and the
 * prefers-reduced-motion blocks of the stylesheets). The screen says whether it is on, and where.
 */

/** The class on <html> that app/ledger-ds.css reads. */
export const CONTRAST_CLASS = 'ld-contrast-more';

/** Only a real `true` turns it on: a missing or malformed stored value keeps the normal contrast. */
export function contrastOn(value: unknown): boolean {
  return value === true;
}

/** Adds or removes CONTRAST_CLASS on an element (the document's <html> in the app). */
export function applyHighContrast(el: { classList: { toggle(token: string, force?: boolean): boolean } } | null | undefined, value: unknown): void {
  if (!el) return;
  el.classList.toggle(CONTRAST_CLASS, contrastOn(value));
}

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

type MatchMediaLike = { matchMedia?: (q: string) => { matches: boolean } };

/**
 * Whether the device asks for reduced motion. `null` when it cannot be known (no window, or
 * matchMedia missing or throwing), so the screen never claims a state it did not read.
 */
export function deviceReducesMotion(win: MatchMediaLike | null | undefined): boolean | null {
  try {
    if (!win || typeof win.matchMedia !== 'function') return null;
    return win.matchMedia(REDUCED_MOTION_QUERY).matches === true;
  } catch {
    return null;
  }
}
