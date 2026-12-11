'use client';
/**
 * lib/ui/sheet-motion.ts: one motion for every sheet in Ledger Chat (11 Dec 2026).
 *
 * Phones: the sheet rises from the bottom edge on the iOS sheet curve and leaves the same way.
 * Wider screens: it settles in from 98 % with a short fade. The scrim fades. Transform and
 * opacity only, so it runs on the compositor; with "reduce motion" everything is a 120 ms fade.
 *
 * It replaces a spring that started the sheet at 60 % opacity 24 px below its place, which read as
 * a jump on phones, and an exit that never ran because the sheet was unmounted without
 * AnimatePresence.
 */
import { useEffect, useState } from 'react';
import { useReducedMotion, type MotionProps } from 'framer-motion';

/** iOS sheet curve. */
export const SHEET_EASE = [0.32, 0.72, 0, 1] as const;
export const SHEET_IN_S = 0.34;
export const SHEET_OUT_S = 0.22;
export const SCRIM_S = 0.2;
const WIDE = '(min-width: 640px)';

export function sheetMotion(opts: { wide: boolean; reduced: boolean }): { scrim: MotionProps; sheet: MotionProps } {
  const fade = { duration: 0.12, ease: [0.4, 0, 0.2, 1] as const };
  const scrim: MotionProps = {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: opts.reduced ? fade : { duration: SCRIM_S, ease: 'easeOut' } },
    exit: { opacity: 0, transition: opts.reduced ? fade : { duration: SHEET_OUT_S, ease: 'easeIn' } },
  };
  if (opts.reduced) {
    return { scrim, sheet: { initial: { opacity: 0 }, animate: { opacity: 1, transition: fade }, exit: { opacity: 0, transition: fade } } };
  }
  const sheet: MotionProps = opts.wide
    ? {
        initial: { opacity: 0, scale: 0.98, y: 8 },
        animate: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.24, ease: SHEET_EASE } },
        exit: { opacity: 0, scale: 0.98, y: 8, transition: { duration: 0.16, ease: 'easeIn' } },
      }
    : {
        initial: { y: '100%' },
        animate: { y: 0, transition: { duration: SHEET_IN_S, ease: SHEET_EASE } },
        exit: { y: '100%', transition: { duration: SHEET_OUT_S, ease: [0.4, 0, 1, 1] } },
      };
  return { scrim, sheet };
}

/** The motion for the current screen width and the person's motion setting. */
export function useSheetMotion(): { scrim: MotionProps; sheet: MotionProps } {
  const reduced = !!useReducedMotion();
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(WIDE).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(WIDE);
    if (!mq) return;
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return sheetMotion({ wide, reduced });
}
