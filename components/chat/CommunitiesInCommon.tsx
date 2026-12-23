"use client";

/**
 * Design 196 «Contactos en común», narrow form (23 Dec 2026, ficha docs/plan/fichas/196-en-comun.md):
 * the communities you and the person asking to talk to you are both in. Contact Requests
 * (components/chat/ContactRequestsPanel.tsx) shows the row on a request the server holds (183) and
 * opens the list from it.
 *
 * The list comes from GET /api/chat/communities/in-common, which only answers with communities whose
 * member lists already show you both. Contacts in common are not on this screen: they would show you
 * part of someone else's contacts, and that waits for the operator.
 */

import React, { useEffect, useState } from 'react';
import { useLocale, useT } from '@/lib/i18n/client';
import { LdCard, LdIcon, LdNote, LdRow, LdSection } from '@/components/ledger-ds';
import { communityInitials, parseInCommon, type CommonCommunity } from '@/lib/communities/in-common';

export type InCommonState =
  | { status: 'loading' }
  | { status: 'ready'; list: CommonCommunity[] }
  | { status: 'error' };

/** Asks once per person while the request is open; offline or refused reads as an error, never as «none». */
export function useCommunitiesInCommon(peer: string | null): InCommonState {
  const [state, setState] = useState<InCommonState>({ status: 'loading' });
  useEffect(() => {
    if (!peer) return;
    let dead = false;
    setState({ status: 'loading' });
    (async () => {
      try {
        const res = await fetch(`/api/chat/communities/in-common?with=${encodeURIComponent(peer)}`, { credentials: 'include', cache: 'no-store' });
        const body = res.ok ? await res.json().catch(() => null) : null;
        if (dead) return;
        setState(res.ok && body ? { status: 'ready', list: parseInCommon(body) } : { status: 'error' });
      } catch {
        if (!dead) setState({ status: 'error' });
      }
    })();
    return () => { dead = true; };
  }, [peer]);
  return state;
}

/** The row in «What we know»: a word while it loads or fails, 0, or the number with a way in. */
export function InCommonRow({ state, onOpen }: { state: InCommonState; onOpen: () => void }) {
  const t = useT();
  const title = t('Communities in common');
  if (state.status === 'loading') return <LdRow title={title} trailing={<span className="ld-meta">{t('Loading…')}</span>} />;
  if (state.status === 'error') return <LdRow title={title} trailing={<span className="ld-meta">{t('Could not be checked')}</span>} />;
  if (state.list.length === 0) return <LdRow title={title} trailing={<span className="ld-meta tabular-nums">0</span>} />;
  return (
    <LdRow
      title={title}
      onClick={onOpen}
      trailing={
        <span className="flex items-center gap-1">
          <span className="ld-meta tabular-nums">{state.list.length}</span>
          <LdIcon name="chevron" size={18} color="var(--ld-text-3)" strokeWidth={2} />
        </span>
      }
    />
  );
}

function Mark({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex items-center justify-center font-semibold select-none"
      style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--ld-subtle)', color: 'var(--ld-ink)', fontSize: 14 }}
    >
      {communityInitials(name)}
    </span>
  );
}

/** The board's list: one row per community with its member count, and what the list is made of. */
export function CommunitiesInCommonList({ list }: { list: CommonCommunity[] }) {
  const t = useT();
  const locale = useLocale();
  return (
    <div className="flex flex-col gap-3" data-testid="in-common">
      <LdSection>{t('Communities in common')}</LdSection>
      <LdCard>
        {list.map(c => (
          <LdRow
            key={c.id}
            leading={<Mark name={c.name} />}
            title={c.name}
            subtitle={t(c.membersCount === 1 ? '{count} member' : '{count} members', { count: c.membersCount.toLocaleString(locale) })}
          />
        ))}
      </LdCard>
      <LdNote icon="check">{t('Only communities you are both in. Their member lists already show this to every member.')}</LdNote>
    </div>
  );
}
