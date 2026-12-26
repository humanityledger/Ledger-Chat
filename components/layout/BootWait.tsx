'use client';
/**
 * A wait screen that does not wait for ever without a word (V04, prompt «arranque y visibilidad»,
 * 18 Dec 2026). "Loading your account" waited for the settings store with no time limit: if the
 * encrypted store never answered (another tab holding it, storage blocked), the logo stayed on
 * screen for good. After SLOW_BOOT_MS it says so and offers to reload; the wait itself goes on,
 * so a slow phone that gets there a little later is not interrupted.
 */
import { useEffect, useState } from 'react';
import { ChatOpening } from '@/components/layout/ChatOpening';
import { useT } from '@/lib/i18n/client';

export const SLOW_BOOT_MS = 12_000;

export function BootWait({ label, afterMs = SLOW_BOOT_MS }: { label: string; afterMs?: number }) {
  const t = useT();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), afterMs);
    return () => clearTimeout(id);
  }, [afterMs]);
  return (
    <div className="relative flex-1 w-full h-full min-h-0 flex text-center">
      {/* The label is read by screen readers: translated when it is a known text. */}
      <ChatOpening label={label} />
      {slow && (
        <div role="status" className="absolute inset-x-0 bottom-[max(24px,env(safe-area-inset-bottom))] mx-auto w-[calc(100%-32px)] max-w-[392px] lg-sheet rounded-[24px] p-5" data-testid="boot-slow">
          <p className="text-[15px] leading-snug text-[#4b4f3b]">
            {t("This is taking longer than usual. If Ledger Chat is open in another tab, close it there, then reload here.")}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 min-h-[44px] px-5 rounded-full bg-[#141900] text-white text-[15px] font-semibold"
          >
            {t("Reload")}
          </button>
        </div>
      )}
    </div>
  );
}
