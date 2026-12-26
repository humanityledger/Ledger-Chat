/**
 * The BN254 banner on the landing page (prompt F0.4, BN-H6): built, off by default, shown only when
 * the operator sets NEXT_PUBLIC_BN254_BANNER=on. Its words are the /status notice, nothing more.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BN254_BANNER, bn254BannerOn } from '@/lib/security/bn254-banner';
import { STATUS_NOTICES } from '@/lib/status/notices';
import { Bn254Banner } from '@/components/landing/site/Bn254Banner';

const id = (s: string) => s;

describe('BN254 landing banner', () => {
  it('is off unless the value is exactly "on"', () => {
    for (const v of [undefined, '', 'off', 'ON', 'On', 'true', '1', 'yes', ' on']) expect(bn254BannerOn(v), String(v)).toBe(false);
    expect(bn254BannerOn('on')).toBe(true);
  });
  it('ships off: .env.example leaves it empty', () => {
    expect(fs.readFileSync('.env.example', 'utf8')).toMatch(/^NEXT_PUBLIC_BN254_BANNER=$/m);
  });
  it('says exactly what the /status notice says and links to /docs/bn254', () => {
    expect(BN254_BANNER).toBe(STATUS_NOTICES.find((n) => n.id === 'bn254-2026-12-06'));
    const html = renderToStaticMarkup(React.createElement(Bn254Banner, { t: id, on: true }));
    expect(html).toContain(BN254_BANNER.text);
    expect(html).toContain('href="/docs/bn254"');
    expect(html).not.toMatch(/oxide|2-of-2|vitalik|price/i);
  });
  it('renders nothing when off', () => {
    expect(renderToStaticMarkup(React.createElement(Bn254Banner, { t: id, on: false }))).toBe('');
  });
  it('the landing page mounts it under the header', () => {
    const src = fs.readFileSync('components/landing/site/SiteLanding.tsx', 'utf8');
    expect(src.indexOf('<Bn254Banner')).toBeGreaterThan(src.indexOf('<SiteHeader />'));
    expect(src.indexOf('<Bn254Banner')).toBeLessThan(src.indexOf('<main id="main-content">'));
  });
});
