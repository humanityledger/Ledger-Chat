'use client';
/**
 * Design 142 «Invitaciones a comunidades recibidas» (23 Dec 2026), ficha
 * docs/plan/fichas/142-invitaciones-recibidas.md.
 *
 * The invitations are the community links that someone sent you in your chats, collected on this
 * device (lib/communities/received-invites.ts). Each row says who sent it and the code; «View» opens
 * the invitation page that already exists (/join/<code>, designs 126 and 133), where the community's
 * name, members and privacy are read from our server and you choose to join. Nothing is fetched to
 * draw this sheet. «Remove from the list» takes the row off for good.
 *
 * Not from the board: the community's name, mark and members (the link holds only its code) and the
 * word «sin verificar» (the gold tick shows when the person is verified, as everywhere else).
 */
import React from 'react';
import { X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { LdCard, LdNote, LdSection, LdSheet } from '@/components/ledger-ds';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { resolveContactName } from '@/lib/wallet/localAddressBook';
import { getPeerProfile } from '@/lib/chat/peerProfiles';
import { profileNameOrNull } from '@/lib/chat/chat-list';
import type { ReceivedInvite } from '@/lib/communities/received-invites';

const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

/** The name you see for the sender: yours for them, then their profile, then the short address. */
export function inviterName(myAddress: string, from: string): string {
  return profileNameOrNull(resolveContactName(myAddress, from)) ?? profileNameOrNull(getPeerProfile(from)?.displayName) ?? shortAddr(from);
}

export function ReceivedInvitesSheet({ open, myAddress, invites, onRemove, onClose }: {
  open: boolean;
  myAddress: string;
  invites: ReadonlyArray<ReceivedInvite>;
  onRemove: (code: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <LdSheet open={open} title={t("Invitations")} onClose={onClose}>
      <div data-testid="received-invites" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <LdSection>{t("To communities")}</LdSection>
        {invites.length === 0 ? (
          <p className="ld-meta" role="status">{t("No invitations. When someone sends you a link to a community in a chat, it appears here.")}</p>
        ) : (
          <LdCard>
            <ul>
              {invites.map((inv) => {
                const name = inviterName(myAddress, inv.from);
                return (
                  <li key={inv.code} className="ld-row">
                    <UserAvatar address={inv.from} size={40} />
                    <span className="ld-row__text">
                      <span className="ld-body flex items-center gap-1 min-w-0" style={{ fontWeight: 500 }}>
                        <span className="truncate">{name}</span>
                        <GoldTickFor address={inv.from} size={15} />
                      </span>
                      <span className="ld-small block tabular-nums">{t("Invites you · code {code}", { code: inv.code })}</span>
                    </span>
                    <a href={`/join/${encodeURIComponent(inv.code)}`} className="ld-btn ld-btn--secondary ld-btn--compact shrink-0">
                      {t("View")}
                    </a>
                    <button type="button" className="ld-icon-btn shrink-0" aria-label={t("Remove from the list")} title={t("Remove from the list")} onClick={() => onRemove(inv.code)}>
                      <X size={18} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </LdCard>
        )}
        <LdNote icon="check">
          {t("This list comes from the links people sent you in your chats and stays on this device. View opens the invitation page on our server; the community knows nothing until you join.")}
        </LdNote>
      </div>
    </LdSheet>
  );
}
