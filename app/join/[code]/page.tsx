import React from 'react';
import { prisma } from '@/lib/prisma';
import { Metadata } from 'next';
import { Clock, Globe, Lock } from 'lucide-react';
import Link from 'next/link';
import { isOpenCommunity } from '@/lib/communities/open';
import { getT } from '@/lib/i18n/server';

/**
 * /join/<code>: a community invitation opened in a browser (design 126), or one that no longer
 * works (design 133). On the board structure of 14 Dec 2026: the brand with Status and Help, one
 * card with the community and one action, and a note that says what this page can and cannot see.
 *
 * Every sentence follows the code: a private community is joined with its secret code (holding the
 * link is the invitation, app/api/chat/communities/join GATE 2); approval only applies when the
 * community turned it on (GATE 4). Posts are end-to-end encrypted only in MLS communities.
 */

interface Props {
  params: Promise<{ code: string }>;
}

async function findCommunity(code: string) {
  return (prisma as any).community.findUnique({
    where: { joinCode: code },
    include: { _count: { select: { members: true } } },
  }).catch(() => null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const resolvedParams = await params;
  const code = resolvedParams.code.toUpperCase();
  const community = await findCommunity(code);

  if (!community) {
    return {
      title: 'Invite Link Expired | Ledger Chat',
      description: 'This invite link has expired or been revoked.',
    };
  }

  const title = community.isPrivate
    ? `${community.name} (Private Group) | Ledger Chat`
    : `Join "${community.name}" on Ledger Chat`;

  const description = community.isPrivate
    ? `${community.name} is a private group on Ledger Chat. Only people with the invite link can join.`
    : community.communityMls === true
      ? `${community._count.members} members. Join this community on Ledger Chat. Posts are end-to-end encrypted: only members can read them.`
      : isOpenCommunity(community)
        ? `${community._count.members} members. A public community on Ledger Chat: anyone on Ledger Chat can read it and join.`
        : `${community._count.members} members. Join this community on Ledger Chat. Posts are visible to its members and stored on our server.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: 'Ledger Chat',
      type: 'website',
      url: `https://ledgerchat.org/join/${code}`,
      images: [{
        url: `https://ledgerchat.org/og-community.png`,
        width: 1200,
        height: 630,
        alt: community.name,
      }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function JoinCommunityPage({ params }: Props) {
  const t = await getT();
  const resolvedParams = await params;
  const code = resolvedParams.code.toUpperCase();
  const community = await findCommunity(code);

  // ── 133: the link no longer works (expired or revoked) ───────────────────
  if (!community) {
    return (
      <Layout>
        <section className="flex flex-col items-center text-center gap-3 pt-6" data-testid="join-expired">
          <span className="w-16 h-16 rounded-full bg-[#fdf5e6] text-[var(--ld-warn)] flex items-center justify-center" aria-hidden="true">
            <Clock size={26} strokeWidth={1.9} />
          </span>
          <h1 className="ld-display">{t("This invitation has expired")}</h1>
          <p className="ld-body max-w-sm" style={{ color: 'var(--ld-text-2)' }}>
            {t("It expired or an administrator revoked it. Ask whoever sent it for a new link.")}
          </p>
          <Link href="/chat" className="ld-btn ld-btn--primary mt-4 max-w-sm">
            {t("Open Ledger Chat")}
          </Link>
        </section>
      </Layout>
    );
  }

  const memberCount: number = community._count.members;
  const encrypted = community.communityMls === true;
  const open = isOpenCommunity(community);

  // ── 126: the invitation ──────────────────────────────────────────────────
  return (
    <Layout>
      <div className="ld-card ld-card--pad flex flex-col items-center text-center gap-2" data-testid="join-invite">
        <div className="w-[72px] h-[72px] rounded-[18px] bg-[var(--ld-ink)] text-white text-[26px] font-semibold flex items-center justify-center mb-2" aria-hidden="true">
          {community.name.slice(0, 2).toUpperCase()}
        </div>
        <h1 className="ld-display flex items-center gap-2">
          {community.name}
          {community.isPrivate
            ? <Lock size={18} strokeWidth={2} aria-label={t("Private")} />
            : <Globe size={18} strokeWidth={2} aria-label={t("Public")} />}
        </h1>
        {community.description ? (
          <p className="ld-body" style={{ color: 'var(--ld-text-2)' }}>{community.description}</p>
        ) : null}
        <p className="ld-meta">{memberCount === 1 ? t("1 member") : t("{count} members", { count: memberCount })}</p>
        {community.isPrivate ? (
          <p className="ld-small">{t("You were invited to this private group. Only people with this link can join.")}</p>
        ) : null}
        <Link href={`/chat?join=${code}`} className="ld-btn ld-btn--primary mt-3">
          {t("Open in Ledger Chat")}
        </Link>
      </div>
      <div className="ld-note mt-3">
        <span style={{ flex: 'none', marginTop: 2 }}>{open ? <Globe size={16} strokeWidth={2} aria-hidden="true" /> : <Lock size={16} strokeWidth={2} aria-hidden="true" />}</span>
        <span>
          {encrypted
            ? t("Posts in this community are end-to-end encrypted: this page does not show them. You need an account to join.")
            : open ? t("Anyone on Ledger Chat can read this community, and so can our server: it is not end-to-end encrypted. This page does not show its posts. You need an account to read and join.")
            : t("Posts in this community are visible to its members and stored on our server. This page does not show them. You need an account to join.")}
        </span>
      </div>
    </Layout>
  );
}

// ── Shared layout: the brand with Status and Help, then the content ───────
async function Layout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  return (
    <div className="min-h-screen bg-[var(--ld-canvas)] flex flex-col font-sans">
      <header className="flex items-center gap-4 px-4 sm:px-8 h-16 border-b border-[var(--ld-line)] bg-[var(--ld-surface)]">
        <Link href="/" className="ld-title flex-1">Ledger Chat</Link>
        <Link href="/status" className="ld-meta underline underline-offset-2">{t("Status")}</Link>
        <Link href="/docs" className="ld-meta underline underline-offset-2">{t("Help")}</Link>
      </header>
      <main id="main-content" className="flex-1 w-full max-w-md mx-auto px-4 py-10 flex flex-col justify-center">
        {children}
      </main>
    </div>
  );
}
