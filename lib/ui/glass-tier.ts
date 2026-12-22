/**
 * lib/ui/glass-tier.ts: how much glass a device can draw without dropping frames (22 Dec 2026).
 *
 *   full   every blur, and refraction where the browser has it
 *   lite   the same look with smaller blurs and no refraction
 *   solid  porcelain without blur
 *
 * A device starts where its memory and cores suggest, and components/ui/LiquidGlassFx.tsx measures the
 * frames of real scrolling: two scrolls in a row that stutter take it one step down, for this visit.
 * It never goes back up by itself: glass that comes and goes is worse than a little less of it.
 */
export type GlassTier = 'full' | 'lite' | 'solid';
export const TIERS: readonly GlassTier[] = ['full', 'lite', 'solid'];

export interface DeviceHints { deviceMemory?: number; hardwareConcurrency?: number; saveData?: boolean }

export function startTier({ deviceMemory, hardwareConcurrency, saveData }: DeviceHints): GlassTier {
  if (saveData) return 'lite';
  // Safari reports neither memory nor, on iPhone, the real cores: it starts full and is measured.
  if (typeof deviceMemory === 'number' && deviceMemory <= 2) return 'solid';
  if (typeof deviceMemory === 'number' && (deviceMemory <= 4 || (hardwareConcurrency ?? 8) <= 2)) return 'lite';
  return 'full';
}

/** Frames measured before a scroll says anything, and the time one frame in ten may take at most. */
export const MIN_FRAMES = 24;
export const SLOW_FRAME_MS = 26;

/** Whether a scroll stuttered: at least one frame in ten took longer than SLOW_FRAME_MS. */
export function stuttered(frames: readonly number[]): boolean {
  if (frames.length < MIN_FRAMES) return false;
  const s = [...frames].sort((a, b) => a - b);
  return s[Math.floor(s.length * 0.9)] > SLOW_FRAME_MS;
}

/** Low Power Mode on an iPhone draws every page at an even 30 a second: that is not the glass's doing. */
export function evenThirty(frames: readonly number[]): boolean {
  if (frames.length < MIN_FRAMES) return false;
  const s = [...frames].sort((a, b) => a - b);
  return s[Math.floor(s.length * 0.1)] >= 31 && s[Math.floor(s.length * 0.9)] <= 36;
}

/** One step down after two stuttering scrolls in a row; `bad` is how many there were before this one. */
export function judge(tier: GlassTier, bad: number, frames: readonly number[]): { tier: GlassTier; bad: number } {
  if (frames.length < MIN_FRAMES) return { tier, bad };
  if (!stuttered(frames)) return { tier, bad: 0 };
  // An even 30 may take the glass to lite, which also saves battery, and no further.
  if (tier === 'lite' && evenThirty(frames)) return { tier, bad: 0 };
  if (bad + 1 < 2) return { tier, bad: bad + 1 };
  return { tier: TIERS[Math.min(TIERS.length - 1, TIERS.indexOf(tier) + 1)], bad: 0 };
}

export const readTier = (v: unknown): GlassTier | null => (TIERS.includes(v as GlassTier) ? (v as GlassTier) : null);
