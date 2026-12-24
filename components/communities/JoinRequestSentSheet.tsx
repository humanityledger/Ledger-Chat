'use client';
/**
 * Design 134 (16 Dec 2026): what someone sees after opening the invite link of a community that
 * approves new members first (requireApproval). The join route answers PENDING_APPROVAL and keeps a
 * request (lib/communities/join-requests.ts); the owner or an admin approves it in Members.
 *
 * Every sentence is what the code does: a request reads nothing and is not added to the encrypted
 * group, and once approved the community is in "Your communities". Not here, because the code does
 * not do it: "we will let you know here" (no notice is sent on approval) and "Withdraw the request"
 * (there is no route for the person who asked to remove it).
 */
import React, { useEffect } from 'react';
import { useT } from '@/lib/i18n/client';
import { BodyPortal } from '@/components/chat/ui/BodyPortal';
import { LdIcon, LdNote } from '@/components/ledger-ds';

/** The community name to show, or null when the answer carried none (the sheet then says "this community"). */
export function requestedCommunityName(answer: unknown): string | null {
  const name = (answer as { community?: { name?: unknown } } | null)?.community?.name;
  return typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : null;
}

export function JoinRequestSentSheet({ name, onClose }: { name: string | null; onClose: () => void }) {
  const t = useT();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <BodyPortal>
      <div className="lg-scrim fixed inset-0 z-[260000] flex items-end sm:items-center justify-center" onClick={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-request-sent-title"
          data-testid="join-request-sent"
          className="w-full sm:max-w-[420px] max-h-[94dvh] overflow-y-auto lg-sheet rounded-t-[28px] sm:rounded-[28px] px-6 pt-6 pb-[max(18px,env(safe-area-inset-bottom))] flex flex-col items-center text-center"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="w-14 h-14 rounded-full grid place-items-center mb-3" style={{ background: 'var(--ld-subtle)', color: 'var(--ld-ink)' }}>
            <LdIcon name="check" size={28} strokeWidth={2.2} />
          </span>
          <h2 id="join-request-sent-title" className="ld-title">{t('Request sent')}</h2>
          <p className="ld-body !mt-1" style={{ color: 'var(--ld-text-2)' }}>{name ? t('The admins of {name} decide whether you join.', { name }) : t('The admins of this community decide whether you join.')}</p>
          <div className="w-full text-left mt-4">
            <LdNote icon="clock">{t('Until then you cannot read its posts. Once an admin approves you, it appears in Your communities.')}</LdNote>
          </div>
          <button type="button" autoFocus onClick={onClose} className="ld-btn ld-btn--primary mt-5">{t('Close')}</button>
        </div>
      </div>
    </BodyPortal>
  );
}
