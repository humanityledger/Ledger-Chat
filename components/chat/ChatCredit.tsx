'use client';

import React from 'react';
import { AztecWordmark } from '@/components/brand/AztecWordmark';
import { HLLogo } from '@/components/shared/HLLogo';
import { EXTERNAL_LINKS } from '@/lib/constants/links';
import { LEGAL_ENTITY } from '@/lib/constants/legalEntity';
import { useT } from '@/lib/i18n/client';
import { usePlayEdition } from '@/lib/platform/usePlayEdition';

/**
 * ChatCredit — the site footer's credit, set small for the bottom right of /chat.
 *
 * Same words and same rule as components/landing/v2/SiteFooter.tsx: Humanity Ledger makes Ledger
 * Chat; it is built on Aztec Network, which does not make, endorse or operate it. Aztec's wordmark stands
 * under the credit, at its own size (components/brand/AztecWordmark.tsx). The mark is /worldmap.png at 1024 px, drawn at 20 px, so it stays
 * sharp on 2x and 3x screens.
 */

const MAKER = LEGAL_ENTITY.kind === 'company' ? LEGAL_ENTITY.name : LEGAL_ENTITY.tradingName;

export function ChatCredit({ align = 'start', className = '' }: { align?: 'start' | 'end'; className?: string }) {
  const t = useT();
  const end = align === 'end';
  // Aztec is the network of the payments, and the Android app has none (lib/platform/play-edition.ts).
  const inPlayApp = usePlayEdition();
  return (
    <footer className={`flex flex-col gap-2 ${end ? 'items-end text-right' : 'items-start'} ${className}`}>
      {inPlayApp ? (
        <p className="m-0 text-[12.5px] leading-[1.5] text-[#4b4f3b]">{t("{0}, made by {MAKER}.", { 0: <span className="font-semibold text-[#141900]">{t("Ledger Chat")}</span>, MAKER })}</p>
      ) : <>
      <p className="m-0 text-[12.5px] leading-[1.5] text-[#4b4f3b]">
        {t("{0}, made by {MAKER}. Built on{value}{1}.", { 0: <span className="font-semibold text-[#141900]">{t("Ledger Chat")}</span>, MAKER, value: ' ', 1: <a
          href={EXTERNAL_LINKS.aztec}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#141900] underline decoration-[rgba(20,25,0,0.25)] underline-offset-[3px] hover:decoration-current"
        >
          {t("Aztec Network")}
        </a> })}</p>
      <AztecWordmark width={80} className="py-2" />
      </>}
      <p className="m-0 inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#4b4f3b]">
        <HLLogo size={20} variant="mark" />
        <span>© 2026 {t(LEGAL_ENTITY.tradingName)}</span>
      </p>
    </footer>
  );
}

export default ChatCredit;
