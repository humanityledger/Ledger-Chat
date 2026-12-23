/**
 * components/tokens/TokenLogo.tsx: the mark of the default currency, cUSDC, everywhere Ledger Chat
 * shows an amount (3 Dec 2026).
 *
 * cUSDC is the confidential form of USDC on Aztec (lib/payments/assets.ts), so it carries the USDC
 * mark with a small lock: the same dollar, kept private. USDC itself shows the mark alone.
 *
 * 16 Dec 2026: ETH, USDT and DAI show their own marks too (public/tokens/*.svg, CC0, see
 * public/tokens/ATTRIBUTION.md), so the public tip coins are recognisable at a glance instead of a
 * coloured letter. Any other token keeps the flat mark of the wallet (TokenMark in
 * components/zk/wallet/WalletUI.tsx).
 *
 * The picture is served at 64, 128, 256 and 512 px as lossless WebP (public/tokens), with a PNG
 * fallback for browsers without WebP, so it stays sharp at any size and pixel density on iPhone,
 * Android and desktop (13 Dec 2026: regenerated from the 1280 px master). It is decorative: the
 * symbol is always written next to it.
 */

import React from 'react';

const USDC_FAMILY = /^c?usdc(\.e)?$/i;

/** True for the tokens that show the USDC mark: USDC and cUSDC. */
export function hasUsdcMark(symbol: string | undefined | null): boolean {
  return !!symbol && USDC_FAMILY.test(symbol.trim());
}

/** Vector marks for the other public coins (Ethereum mainnet tips, lib/payments/publicTipTokens.ts). */
const VECTOR_MARKS: Record<string, string> = { ETH: '/tokens/eth.svg', USDT: '/tokens/usdt.svg', DAI: '/tokens/dai.svg' };

function vectorMark(symbol: string | undefined | null): string | null {
  return symbol ? VECTOR_MARKS[symbol.trim().toUpperCase()] ?? null : null;
}

/** True for every token with a real mark: USDC, cUSDC, ETH, USDT and DAI. */
export function hasTokenMark(symbol: string | undefined | null): boolean {
  return hasUsdcMark(symbol) || vectorMark(symbol) !== null;
}

/** True for cUSDC, the confidential form: the mark gets a lock. */
export function isConfidentialUsdc(symbol: string | undefined | null): boolean {
  return !!symbol && /^c(?=usdc)/i.test(symbol.trim());
}

/** `bare`: no lock badge, for places that draw their own badge on the mark (shield and unshield legs). */
export function TokenLogo({ symbol, size = 28, className = '', bare = false }: { symbol: string; size?: number; className?: string; bare?: boolean }) {
  const vector = vectorMark(symbol);
  if (vector) {
    return (
      <span aria-hidden="true" data-token-logo={symbol} className={`relative inline-flex shrink-0 select-none ${className}`} style={{ width: size, height: size }}>
        {/* A small vector file: next/image would add nothing to an SVG. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={vector} width={size} height={size} alt="" draggable={false} decoding="async" style={{ width: size, height: size, borderRadius: '50%', display: 'block' }} />
      </span>
    );
  }
  if (!hasUsdcMark(symbol)) return null;
  const lock = !bare && isConfidentialUsdc(symbol) && size >= 18;
  const badge = Math.max(10, Math.round(size * 0.44));
  return (
    <span
      aria-hidden="true"
      data-token-logo={symbol}
      className={`relative inline-flex shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <picture style={{ display: 'block', width: size, height: size }}>
        <source
          type="image/webp"
          srcSet="/tokens/usdc-64.webp 64w, /tokens/usdc-128.webp 128w, /tokens/usdc-256.webp 256w, /tokens/usdc-512.webp 512w"
          sizes={`${size}px`}
        />
        <img
          src="/tokens/usdc-256.png"
          srcSet="/tokens/usdc-256.png 256w, /tokens/usdc-512.png 512w"
          sizes={`${size}px`}
          width={size}
          height={size}
          alt=""
          draggable={false}
          decoding="async"
          style={{ width: size, height: size, borderRadius: '50%', display: 'block' }}
        />
      </picture>
      {lock && (
        <span
          className="absolute inline-flex items-center justify-center rounded-full"
          style={{ width: badge, height: badge, right: -Math.round(badge * 0.18), bottom: -Math.round(badge * 0.18), background: '#141900', boxShadow: '0 0 0 1.5px #fff9f2' }}
        >
          <svg width={Math.round(badge * 0.56)} height={Math.round(badge * 0.62)} viewBox="0 0 10 11" fill="none">
            <rect x="1.3" y="4.6" width="7.4" height="5.6" rx="1.4" fill="#fff" />
            <path d="M3 4.8V3.4a2 2 0 0 1 4 0v1.4" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </span>
      )}
    </span>
  );
}

/**
 * A native token select with the chosen token's mark inside it, on the left (a native <option>
 * cannot hold a picture). The select keeps its own keyboard and screen-reader behaviour.
 */
export function TokenSelectMark({ symbol, children }: { symbol: string | undefined; children: React.ReactElement<{ className?: string; style?: React.CSSProperties }> }) {
  if (!symbol || !hasUsdcMark(symbol)) return children;
  return (
    <span className="relative block">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-[1] flex">
        <TokenLogo symbol={symbol} size={22} />
      </span>
      {React.cloneElement(children, { style: { ...(children.props.style ?? {}), paddingLeft: 44 } })}
    </span>
  );
}
