/**
 * lib/security/bn254-banner.ts — the BN254 banner on the landing page (prompt F0.4, BN-H6).
 *
 * Off by default. It appears only when the operator sets NEXT_PUBLIC_BN254_BANNER=on and redeploys
 * (NEXT_PUBLIC_ values are fixed at build time). Any other value, or none, keeps it off. Its text is
 * the /status notice (lib/status/notices.ts), so the banner can never say more than that notice.
 */
import { STATUS_NOTICES, type StatusNotice } from '@/lib/status/notices';

export function bn254BannerOn(v: string | undefined = process.env.NEXT_PUBLIC_BN254_BANNER): boolean {
  return v === 'on';
}

export const BN254_BANNER: StatusNotice = STATUS_NOTICES.find((n) => n.id === 'bn254-2026-12-06')!;
