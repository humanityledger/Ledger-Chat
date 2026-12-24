'use client';
/**
 * Design 125 (24 Dec 2026): a community on a wide screen. Beside the open channel, on the left, the
 * channels as a list (from 1280 px; below that they stay the row of tabs under the header), and on
 * the right, from 1440 px, who runs the community: the owner, admins and moderators, each opening
 * the member profile that already exists (MemberSheet).
 *
 * Left out of the board, because the code does not do it: the last post and the unread count of
 * each channel (the reader only loads the open channel's posts), "Muted" on a channel (channels
 * cannot be muted; 146 is a ficha waiting for the operator) and "Rules" (communities have no rules
 * in the model; 135 is a ficha waiting for the operator). Nothing here reads or sends anything new:
 * the channels and roles come from the community answer the reader already has.
 */
import React, { useMemo } from 'react';
import { Hash } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { RoleBadge } from '@/components/communities/MemberSheet';
import { staffList } from '@/lib/communities/roles';

const shortWallet = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function ChannelColumn({ channels, activeId, onPick }: {
  channels: readonly { id: string; name: string }[];
  activeId: string | null;
  onPick: (id: string) => void;
}) {
  const t = useT();
  return (
    <nav
      aria-label={t('Channels')}
      data-testid="channel-column"
      className="hidden min-[1280px]:flex flex-col gap-1 w-[248px] shrink-0 min-h-0 overflow-y-auto px-2 py-4"
      style={{ background: 'var(--ld-surface)', borderRight: '1px solid var(--ld-divider)' }}
    >
      <p className="ld-label px-3 pb-1">{t('Channels')}</p>
      {channels.map((ch) => {
        const on = ch.id === activeId;
        return (
          <button
            key={ch.id}
            type="button"
            onClick={() => { if (!on) onPick(ch.id); }}
            aria-current={on ? 'page' : undefined}
            className="flex items-center gap-2.5 min-h-[44px] px-3 rounded-[10px] text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ld-ink)]"
            style={{ background: on ? 'var(--ld-subtle)' : 'transparent', color: 'var(--ld-ink)' }}
          >
            <Hash size={18} strokeWidth={1.9} aria-hidden="true" style={{ color: on ? 'var(--ld-ink)' : 'var(--ld-text-3)' }} className="shrink-0" />
            <span className="ld-body truncate" style={{ fontWeight: on ? 600 : 500 }}>{ch.name}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function StaffColumn({ people, me, nameFor, onOpen }: {
  people: { ownerAddress?: string | null; members?: { walletAddress?: string | null; role?: string | null }[] | null };
  me: string;
  nameFor?: (address: string) => string | undefined;
  onOpen: (address: string) => void;
}) {
  const t = useT();
  const staff = useMemo(() => staffList(people), [people]);
  if (staff.length === 0) return null;
  const mine = me.toLowerCase();
  return (
    <aside
      aria-label={t('Administration')}
      data-testid="staff-column"
      className="hidden min-[1440px]:flex flex-col gap-2 w-[280px] shrink-0 min-h-0 overflow-y-auto px-3 py-4"
      style={{ background: 'var(--ld-surface)', borderLeft: '1px solid var(--ld-divider)' }}
    >
      <p className="ld-label px-1">{t('Administration')}</p>
      <ul className="list-none m-0 p-0 flex flex-col">
        {staff.map((s) => {
          const name = nameFor?.(s.address)?.trim() || shortWallet(s.address);
          return (
            <li key={s.address}>
              <button
                type="button"
                onClick={() => onOpen(s.address)}
                aria-label={t('Open {name}', { name })}
                className="w-full flex items-center gap-2.5 min-h-[56px] px-1 rounded-[10px] text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ld-ink)]"
              >
                <UserAvatar address={s.address} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="ld-body flex items-center gap-1 min-w-0" style={{ fontWeight: 500, color: 'var(--ld-ink)' }}>
                    <span className="truncate">{name}{s.address === mine ? ` (${t('You')})` : ''}</span>
                    <GoldTickFor address={s.address} size={15} />
                  </span>
                  <span className="block mt-0.5"><RoleBadge role={s.role} /></span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
