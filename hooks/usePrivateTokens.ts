'use client';
/**
 * The tokens a payment sheet may offer, kept current (2 Dec 2026). cUSDC is listed for members of
 * the closed beta only once the server says so (lib/beta/cusdc-beta-client.ts); that answer used to
 * arrive only at a wallet refresh, so a sheet opened before it showed no cUSDC, or "no private
 * token". The hook asks at once and re-renders with the answer.
 */
import { useEffect, useState } from 'react';
import { AZTEC_WALLET_CONFIG, type TokenConfig } from '@/lib/aztec/wallet/config';
import { betaApplies, refreshCusdcBeta } from '@/lib/beta/cusdc-beta-client';

export function usePrivateTokens(): { tokens: readonly TokenConfig[]; checking: boolean } {
  const [checking, setChecking] = useState(() => betaApplies() && AZTEC_WALLET_CONFIG.tokens.length === 0);
  const [, bump] = useState(0);
  useEffect(() => {
    if (!betaApplies()) { setChecking(false); return; }
    let live = true;
    refreshCusdcBeta()
      .catch(() => 'hidden')
      .finally(() => { if (live) { setChecking(false); bump((n) => n + 1); } });
    return () => { live = false; };
  }, []);
  return { tokens: AZTEC_WALLET_CONFIG.tokens, checking };
}
