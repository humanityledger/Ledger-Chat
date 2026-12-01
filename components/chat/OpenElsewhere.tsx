'use client';
/**
 * The page of a paused tab (app/open-elsewhere/page.tsx): one white card in the landing's language,
 * as on /connect. No animation. "Use here" opens the chat in this tab, which then becomes the
 * active one and pauses the other (watchTabLease).
 */
import React from 'react';
import { HLLogo } from '@/components/shared/HLLogo';
import { useT } from '@/lib/i18n/client';

export function OpenElsewhere() {
  const t = useT();
  return (
    <main className="min-h-[100dvh] grid place-items-center bg-[#f2f3f5] px-3 py-6 text-[#0b0d12]" data-testid="open-elsewhere">
      <section className="w-full max-w-[480px] rounded-[28px] border border-[rgba(16,24,40,0.06)] bg-white px-6 py-8 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:px-10 sm:py-10">
        <HLLogo variant="full" theme="dark" size={22} label={t("Ledger Chat")} />
        <h1 className="mt-8 text-[34px] leading-[1.05] tracking-[-0.015em]" style={{ fontFamily: 'var(--hl-font-display), Georgia, serif', fontWeight: 400 }}>
          {t("Ledger Chat is open in another tab")}
        </h1>
        <p className="mt-3 text-[16px] leading-relaxed text-[#3f4552]">
          {t("Messages are sent and received from one tab at a time in this browser, so this tab has stopped. Your chats keep working in the other tab.")}
        </p>
        <button
          type="button"
          onClick={() => window.location.assign('/chat')}
          className="mt-8 h-[54px] w-full rounded-[16px] bg-[#0b0d12] text-[15.5px] font-semibold text-white hover:bg-[#23262e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b0d12]"
        >
          {t("Use here")}
        </button>
      </section>
    </main>
  );
}
