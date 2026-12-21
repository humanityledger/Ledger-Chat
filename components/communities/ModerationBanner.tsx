"use client";
/**
 * What members see when Ledger Chat moderated their community (16 Dec 2026,
 * docs/plan/PROMPT_MODERACION_Y_SOPORTE.md): who acted, the reason the operator wrote, what still works,
 * and a way to appeal in Support. Hidden communities only tell their admins (members notice nothing).
 */
import Link from 'next/link';
import { LdWarn, LdNote } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';
import { normalizeCommunityStatus } from '@/lib/moderation/policy';

export function ModerationBanner({ community, isAdmin = false }: {
  community: { id?: string; moderationStatus?: string | null; moderationReason?: string | null } | null | undefined;
  isAdmin?: boolean;
}) {
  const t = useT();
  const status = normalizeCommunityStatus(community?.moderationStatus);
  if (!community || status === 'ACTIVE') return null;
  if (status === 'PENDING_REVIEW') {
    return isAdmin ? (
      <div data-testid="moderation-banner" data-status="PENDING_REVIEW">
        <LdNote>{t('Ledger Chat is reviewing this community before it appears in Discover. Members can already use it, and people you invite can join.')}{community.moderationReason ? ` ${t(community.moderationReason)}` : ''}</LdNote>
      </div>
    ) : null;
  }
  if (status === 'HIDDEN') {
    return isAdmin ? (
      <div data-testid="moderation-banner" data-status="HIDDEN">
        <LdNote>{t('Ledger Chat took this community out of Discover. Members can keep using it; new people join only with an invite.')}{community.moderationReason ? ` ${t('Reason: {reason}', { reason: community.moderationReason })}` : ''}</LdNote>
      </div>
    ) : null;
  }
  const appeal = `/support?category=appeal${community.id ? `&community=${encodeURIComponent(community.id)}` : ''}`;
  return (
    <div data-testid="moderation-banner" data-status={status}>
      <LdWarn action={<Link href={appeal} className="ld-btn ld-btn--text">{t('Appeal')}</Link>}>
        <strong>{status === 'REMOVED' ? t('Ledger Chat removed this community.') : t('Ledger Chat froze this community.')}</strong>
        {' '}
        {community.moderationReason ? t('Reason: {reason}', { reason: community.moderationReason }) : null}
        {' '}
        {status === 'REMOVED'
          ? t('Nobody can join it, and it is not in Discover. Its data is kept while the decision can be appealed.')
          : t('Nobody can join it, and its settings, invites and roles cannot change until Ledger Chat reviews it.')}
      </LdWarn>
    </div>
  );
}
