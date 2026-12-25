'use client';

import React from 'react';
import { LedgerChatLogo } from './LedgerChatLogo';

/**
 * HLLogo: the Ledger Chat logo, "Dialogue" (components/shared/LedgerChatLogo.tsx).
 *
 * Until 25 Dec 2026 it drew the mark of the project's former name unless told otherwise. There is
 * one name and one logo now; the component stays so that every place that uses it keeps working.
 */

export type HLLogoVariant = 'mark' | 'full';
export type HLLogoTheme = 'dark' | 'light' | 'accent';

interface HLLogoProps {
  variant?: HLLogoVariant;
  /** `dark` draws dark text for light backgrounds. `light` draws white text. */
  theme?: HLLogoTheme;
  className?: string;
  size?: number;
  priority?: boolean;
  /** Override the wordmark and the accessible name. */
  label?: string;
  /** Kept for callers that name it. There is only one brand. */
  brand?: 'ledger-chat';
}

export function HLLogo({ variant = 'full', theme = 'dark', className = '', size = 32, label = 'Ledger Chat' }: HLLogoProps) {
  return <LedgerChatLogo variant={variant} theme={theme} size={size} className={className} label={label} />;
}

export const HLMark = (props: Omit<HLLogoProps, 'variant'>) => <HLLogo {...props} variant="mark" />;

/** Legacy alias so older LedgerLogo imports keep working. */
export { HLLogo as LedgerLogo };
