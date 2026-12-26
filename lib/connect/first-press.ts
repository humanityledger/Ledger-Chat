/**
 * The button somebody pressed on the first screen of the sign-in before its code had arrived (components/connect/ConnectFirst.tsx).
 * The page takes it once, when it is ready (components/landing/ConnectPage.tsx), so nobody has to press twice. It lives in this tab's
 * memory only. Until React arrives, the few lines of lib/connect/first-press-script.ts listen instead.
 */
export type FirstPress = 'create' | 'signin';
type Early = { here: boolean; pressed: FirstPress | null; live: boolean };
const early = (): Early | undefined => (typeof window === 'undefined' ? undefined : (window as unknown as { __hlFirst?: Early }).__hlFirst);
let pressed: FirstPress | null = null;
export const keepFirstPress = (mode: FirstPress): void => { pressed = mode; };
export const firstPressWaiting = (): boolean => (pressed ?? early()?.pressed ?? null) !== null;
export function takeFirstPress(): FirstPress | null {
  const e = early(), mode = pressed ?? e?.pressed ?? null;
  pressed = null; if (e) e.pressed = null;
  return mode === 'create' || mode === 'signin' ? mode : null;
}
/** Whether the first screen already has the words of a device with an account. */
export const accountHereEarly = (): boolean => early()?.here === true;
/** React has the buttons: the lines in the page stop listening. */
export const firstPressIsLive = (): void => { const e = early(); if (e) e.live = true; };

/**
 * Safari and every browser of an iPhone open the passkey window only right after a touch. When the human check ends without one,
 * the page asks for that touch instead of failing. The others open it at once.
 */
export function needsAnotherTouch(nav: { userAgent?: string; userActivation?: { isActive: boolean } } = navigator): boolean {
  const ua = nav.userAgent ?? '';
  return /AppleWebKit/.test(ua) && !/Chrome|Chromium|Android/.test(ua) && !nav.userActivation?.isActive;
}
