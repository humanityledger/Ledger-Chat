'use client';
/**
 * Design 188 (16 Dec 2026): the Contacts tab on the board structure. Pure (no wallet, no network), so
 * LedgerChatV2 and the chat list harness (/chat?e2e=chatlist&state=contacts) draw the same markup.
 *
 *   how many    "{count} contacts" under the tab title
 *   Verified    the people with the gold tick (their verified name), A to Z
 *   Without verification   the rest, A to Z, with the name you saved
 *
 * Not from the board: "Search contacts" (the tab has no search; finding a person is the new-chat
 * search, 054), the @username under each name (a saved contact keeps only a name and an address, so
 * the row shows the address, as before) and "3-day-old account" (the app does not know an account's
 * age: design 091, a new function).
 */
import React from 'react';
import { ChevronRight, Users } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { GoldTick } from '@/components/personhood/GoldTick';
import { useVerifiedNamesVersion, verifiedNameOf } from '@/lib/personhood/verified-names';
import { shortAddress } from '@/lib/ui/format';
import { contactSections, type ContactRow, type SavedContact } from '@/lib/chat/contacts-list';

function Row({ c, onOpen }: { c: ContactRow; onOpen: (peer: string) => void }) {
  const shown = c.name && !c.name.startsWith('0x') ? c.name : shortAddress(c.peerAddress);
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(c.peerAddress)}
        className="w-full min-h-[64px] px-4 py-2.5 flex items-center gap-3 text-left active:bg-[var(--ld-subtle)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--ld-ink)]"
        style={{ borderBottom: '1px solid var(--ld-divider)' }}
      >
        <UserAvatar address={c.peerAddress} size={44} />
        <span className="flex-1 min-w-0">
          <span className="ld-body flex items-center gap-1 min-w-0" style={{ fontWeight: 500, color: 'var(--ld-ink)' }}>
            <span className="truncate">{shown}</span>
            {c.verified ? <GoldTick size={15} /> : null}
          </span>
          <span className="ld-meta block tabular-nums truncate">{shortAddress(c.peerAddress)}</span>
        </span>
        <ChevronRight size={16} strokeWidth={1.9} style={{ color: 'var(--ld-text-3)' }} aria-hidden="true" />
      </button>
    </li>
  );
}

function Section({ label, rows, onOpen, testId }: { label: string; rows: ContactRow[]; onOpen: (peer: string) => void; testId: string }) {
  if (rows.length === 0) return null;
  return (
    <section aria-label={label} data-testid={testId}>
      <h3 className="ld-label px-4 pt-4 pb-1.5">{label}</h3>
      <ul className="list-none m-0 p-0">
        {rows.map((c) => <Row key={c.peerAddress} c={c} onOpen={onOpen} />)}
      </ul>
    </section>
  );
}

export function ContactsList({ contacts, onOpen, verifiedName = verifiedNameOf }: {
  contacts: readonly SavedContact[];
  onOpen: (peer: string) => void;
  /** Who carries the gold tick; the harness passes its fixtures. */
  verifiedName?: (address: string) => string | null | undefined;
}) {
  const tr = useT();
  // Re-sorts when a verified name arrives (LedgerChatV2 prefetches them for saved contacts).
  useVerifiedNamesVersion();
  const s = contactSections(contacts, verifiedName);

  if (s.total === 0) {
    return (
      <div className="flex-1 overflow-y-auto" data-testid="contacts-list">
        <div className="flex flex-col items-center justify-center h-full p-8 text-center gap-4">
          <div className="w-14 h-14 rounded-full lg-tile flex items-center justify-center" style={{ color: 'var(--ld-text-3)' }}>
            <Users size={24} strokeWidth={1.7} aria-hidden="true" />
          </div>
          <div>
            <p className="ld-title !mb-1" style={{ color: 'var(--ld-ink)' }}>{tr("No saved contacts")}</p>
            <p className="ld-meta max-w-[240px]">{tr("Open a chat and choose Save contact from its menu.")}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto" data-testid="contacts-list">
      <p className="ld-meta px-4 pt-2 tabular-nums" data-testid="contacts-count">
        {s.total === 1 ? tr("{count} contact", { count: s.total }) : tr("{count} contacts", { count: s.total })}
      </p>
      <Section label={tr("Verified people")} rows={s.verified} onOpen={onOpen} testId="contacts-verified" />
      <Section label={tr("Without verification")} rows={s.unverified} onOpen={onOpen} testId="contacts-unverified" />
    </div>
  );
}
