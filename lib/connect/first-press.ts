/**
 * The button somebody pressed on the first screen of the sign-in before its code had arrived (components/connect/ConnectFirst.tsx).
 * The page takes it once, when it is ready (components/landing/ConnectPage.tsx), so nobody has to press twice. It lives in this tab's
 * memory only.
 */
export type FirstPress = 'create' | 'signin';
let pressed: FirstPress | null = null;
export const keepFirstPress = (mode: FirstPress): void => { pressed = mode; };
export const firstPressWaiting = (): boolean => pressed !== null;
export function takeFirstPress(): FirstPress | null { const mode = pressed; pressed = null; return mode; }

/**
 * Safari and every browser of an iPhone open the passkey window only right after a touch. When the human check ends without one,
 * the page asks for that touch instead of failing. The others open it at once.
 */
export function needsAnotherTouch(nav: { userAgent?: string; userActivation?: { isActive: boolean } } = navigator): boolean {
  const ua = nav.userAgent ?? '';
  return /AppleWebKit/.test(ua) && !/Chrome|Chromium|Android/.test(ua) && !nav.userActivation?.isActive;
}
