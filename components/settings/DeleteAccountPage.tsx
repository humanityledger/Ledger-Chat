'use client';
/** The public page /account/delete (design 020): how to delete an account, and the same sheet as Settings. */
import React, { useState } from 'react';
import Link from 'next/link';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';
import { useT } from '@/lib/i18n/client';
import { LEGAL_ENTITY } from '@/lib/constants/legalEntity';
import { DeleteAccountSheet, DeletedAndKept } from '@/components/settings/DeleteAccountSheet';

export const DeleteAccountPage: React.FC = () => {
  const tr = useT();
  const money = useMoneyInApp();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <main className="min-h-screen bg-white text-[#141900] px-6 py-12">
      <div className="max-w-[560px] mx-auto">
        <h1 className="text-[28px] mb-3 font-display font-normal leading-[1.06] tracking-[-0.045em]">{tr("Delete your Ledger Chat account")}</h1>
        {done ? (
          <>
            <p className="text-[16px] text-[#292E17] leading-relaxed mb-4" role="status">{tr("Your account was deleted.")}</p>
            <p className="text-[15px] text-[#626554] leading-relaxed mb-6">{money
              ? tr("This browser may still hold a copy of your chats and, if you used it here, your private wallet. To erase the copy, clear this site's data in the browser, but not while the wallet holds funds.")
              : tr("This browser may still hold a copy of your chats. To erase it, clear this site's data in the browser.")}</p>
            <p className="text-[16px] flex flex-wrap gap-x-6 gap-y-2">
              <Link href="/connect" className="inline-flex items-center min-h-[44px] underline text-[#141900]">{tr("Create a new account")}</Link>
              <Link href="/" className="inline-flex items-center min-h-[44px] underline text-[#141900]">{tr("Go to the home page")}</Link>
            </p>
          </>
        ) : (
          <>
            <p className="text-[16px] text-[#292E17] leading-relaxed mb-4">
              {tr("In the app: Settings › Profile and devices › Delete account. Here: sign in to Ledger Chat in this browser, then come back to this page.")}
            </p>
            <DeletedAndKept />
            <p className="text-[15px] text-[#626554] leading-relaxed mb-6">
              {tr("The Privacy Policy says what we delete and what we keep.")}{' '}
              <Link href="/docs/privacy" className="underline text-[#141900]">{tr("Privacy Policy")}</Link>
            </p>
            {open ? (
              <div className="lg-card rounded-3xl pt-6">
                <DeleteAccountSheet
                  showList={false}
                  onClose={() => setOpen(false)}
                  onDeleted={async () => {
                    // The server already ended the session. This page leaves the browser's storage alone: it
                    // may hold the private wallet, which the person keeps (Settings wipes the chat data only).
                    setOpen(false);
                    setDone(true);
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="w-full min-h-[48px] rounded-2xl bg-[#c0362c] text-white font-semibold text-[16px]"
              >
                {tr("Delete my account")}
              </button>
            )}
            <p className="text-[14px] text-[#626554] leading-relaxed mt-6">
              {tr("If you cannot sign in, write to {email} from the address or account you want deleted.", { email: LEGAL_ENTITY.email })}
            </p>
          </>
        )}
      </div>
    </main>
  );
};
