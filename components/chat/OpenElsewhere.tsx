'use client';
/**
 * The page of a paused tab (app/open-elsewhere/page.tsx), as design 011 draws it: the system page of
 * the design standard in liquid glass (components/ledger-ds/SystemPage.tsx). No animation.
 * "Use here" opens the chat in this tab, which then becomes the active one and pauses the other
 * (watchTabLease).
 */
import React from 'react';
import { Laptop } from 'lucide-react';
import { LdSystemPage } from '@/components/ledger-ds/SystemPage';
import { useT } from '@/lib/i18n/client';

export function OpenElsewhere() {
  const t = useT();
  return (
    <LdSystemPage
      testId="open-elsewhere"
      icon={<Laptop size={24} strokeWidth={1.9} />}
      title={t("Ledger Chat is open in another tab")}
      text={t("Messages are sent and received from one tab at a time in this browser, so this tab has stopped. Your chats keep working in the other tab.")}
      action={{ label: t("Use here"), onClick: () => window.location.assign('/chat') }}
      foot={t("The other tab will pause.")}
    />
  );
}
