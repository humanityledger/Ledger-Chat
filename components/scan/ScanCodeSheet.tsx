'use client';

/**
 * «Scan a code» in the chat (design 049, «Escáner universal», 23 Dec 2026).
 *
 * The board's structure with the ld pieces: a header with Close, the one h1 and «Choose an image», the camera window
 * (QrScanner, variant 'ld': still, no sweeping line), and under it what the scanner recognises and
 * what it does with the image. What happens after a code is read stays in LedgerChatV2 (`onScan`).
 *
 * Only what lib/scan/chatScan.ts handles is listed: contacts and devices. The board also listed
 * communities and payments, and said it names a code before opening it; the chat's scanner does
 * neither, so neither is said here.
 */
import React from 'react';
import { Image as ImageIcon, Smartphone, User, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { QrScanner } from '@/components/terminal/QrScanner';
import { LdNote } from '@/components/ledger-ds';
import { CHAT_SCAN_RECOGNISES, type ChatScanKind } from '@/lib/scan/chatScan';

const ICON: Record<ChatScanKind, typeof User> = { contact: User, device: Smartphone };
/** The scanner's image input, opened from the header as on the board. */
const FILE_INPUT = 'scan-code-image';

export function ScanCodeSheet({ onClose, onScan }: { onClose: () => void; onScan: (text: string) => void | Promise<void> }) {
  const t = useT();
  const label: Record<ChatScanKind, string> = { contact: t("Contacts"), device: t("Devices") };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-code-title"
      data-testid="scan-code-sheet"
      className="fixed inset-0 z-[200000] lg-canvas flex flex-col overflow-y-auto overscroll-contain"
    >
      <header className="ld-header" style={{ paddingTop: 'env(safe-area-inset-top)', height: 'calc(64px + env(safe-area-inset-top))' }}>
        <button type="button" onClick={onClose} className="ld-icon-btn" aria-label={t("Close")}>
          <X size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <h1 id="scan-code-title" className="ld-title" style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>{t("Scan a code")}</h1>
        <button type="button" onClick={() => document.getElementById(FILE_INPUT)?.click()} className="ld-icon-btn" aria-label={t("Choose an image")}>
          <ImageIcon size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-6">
        <QrScanner mode="scan" variant="ld" fileInputId={FILE_INPUT} className="max-w-[360px]" onScanSuccess={onScan} />
      </div>

      <section
        aria-labelledby="scan-code-kinds"
        className="w-full max-w-[480px] mx-auto flex flex-col gap-3 px-4 pt-4"
        style={{ paddingBottom: 'max(28px, env(safe-area-inset-bottom))' }}
      >
        <p id="scan-code-kinds" className="ld-meta">{t("Recognises:")}</p>
        <ul className="grid grid-cols-2 gap-2" data-testid="scan-code-kinds">
          {CHAT_SCAN_RECOGNISES.map((kind) => {
            const Icon = ICON[kind];
            return (
              <li key={kind} className="ld-card flex items-center gap-2 min-h-[44px] px-3">
                <Icon size={16} strokeWidth={1.9} aria-hidden="true" style={{ color: 'var(--ld-text-2)' }} />
                <span className="ld-meta" style={{ color: 'var(--ld-ink)' }}>{label[kind]}</span>
              </li>
            );
          })}
        </ul>
        <p className="ld-meta">
          {t("Scan a Ledger Chat code or any wallet's address code to start a chat and save the contact, or the code shown on your computer to sign in there.")}
        </p>
        <LdNote icon="check">{t("The image is read on this device and is not stored.")}</LdNote>
      </section>
    </div>
  );
}
