/**
 * The BN254 notice as a slim banner under the site header. Rendered only when
 * lib/security/bn254-banner.ts → bn254BannerOn() (NEXT_PUBLIC_BN254_BANNER=on); a server component.
 */
import React from 'react';
import { BN254_BANNER, bn254BannerOn } from '@/lib/security/bn254-banner';
import s from './site.module.css';

export function Bn254Banner({ t, on = bn254BannerOn() }: { t: (s: string) => string; on?: boolean }) {
  if (!on) return null;
  const n = BN254_BANNER;
  return (
    <aside className={s.securityBanner} aria-label={t(n.title)} data-testid="bn254-banner">
      <div className={s.wrap}>
        <p>
          <strong>{t(n.title)}.</strong> {t(n.text)}{' '}
          <a href={n.href}>{t(n.linkLabel)}</a>
        </p>
      </div>
    </aside>
  );
}
