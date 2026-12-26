'use client';

/**
 * /u#<token> — a Ledger Chat profile link (lib/chat/usernames.ts).
 *
 * The token sits after "#", so the request for this page never carries it. This page only hands
 * it to the chat, which looks the link up and opens the conversation once the person is signed in.
 *
 * Design 191 (14 Dec 2026): the board's structure (Ledger Chat at the top, one card, a note) with the
 * ld pieces. Left out of the board: the name, photo and verified mark of the link's owner. This page
 * never asks the server who the link belongs to; the chat does that after sign-in.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useT } from '@/lib/i18n/client';

export default function ProfileLinkPage() {
  const t = useT();
  const router = useRouter();
  const [bad, setBad] = useState(false);
  useEffect(() => {
    const token = window.location.hash.slice(1);
    if (/^[A-Za-z0-9_-]{22}$/.test(token)) router.replace(`/chat#u=${token}`);
    else setBad(true);
  }, [router]);
  return (
    <main id="main-content" className="min-h-[100dvh] flex flex-col" style={{ background: 'var(--ld-canvas)' }} data-testid="profile-link-page">
      <header className="flex items-center justify-between px-4 sm:px-8 h-16">
        <p className="ld-title">Ledger Chat</p>
        <Link href="/status" className="ld-btn ld-btn--text ld-btn--compact" style={{ width: 'auto' }}>{t("Status")}</Link>
      </header>
      <div className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-sm flex flex-col gap-3">
          <div className="ld-card ld-card--pad text-center" role={bad ? 'alert' : 'status'}>
            <h1 className="ld-title">{bad ? t("This link is not complete") : t("Opening Ledger Chat…")}</h1>
            <p className="ld-meta !mt-2">
              {bad ? t("Ask the person for their link or QR code again.") : t("Sign in, and the chat with the person who shared this link opens.")}
            </p>
          </div>
          <p className="ld-note">{t("This page does not show who shared the link. Ledger Chat looks it up after you sign in.")}</p>
        </div>
      </div>
    </main>
  );
}
