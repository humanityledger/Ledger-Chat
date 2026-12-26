'use client';

/**
 * components/communities/CommunityManage.tsx
 *
 * Manage, for one community. It is the reading screen's sibling: the same type,
 * cards, borders, 18px text and 48px targets (components/communities/CommunityReader.tsx).
 * It replaces the old community surface (tabs Posts, Chat, Apps and More, the
 * "Chat & Channels" row, View Members, Search messages, Pinned Messages and the
 * extra "Write a post" buttons), which is deleted. The settings of a community
 * are this screen.
 *
 * One row, one job. Every row is an action the community already had, wired to
 * the API it already used. Nothing is added:
 *   Pinned posts        GET /api/chat/communities/:id/posts?pinned=1, PATCH PIN_MESSAGE / UNPIN_MESSAGE
 *   Members             GET, POST, PATCH, DELETE /api/chat/communities/:id/members
 *   Invite              the join link from GET /api/chat/communities/:id (members only)
 *   Name and description, Privacy and discovery   PATCH /api/chat/communities/:id
 *   Channels            PATCH /api/chat/communities CREATE_CHANNEL / DELETE_CHANNEL
 *   Permissions, Moderation and slow mode          PATCH /api/chat/communities UPDATE_PERMISSIONS
 *   Analytics (admins)  GET /api/chat/communities/:id/analytics
 *   Leave               DELETE /api/chat/communities/:id/members (yourself)
 *   Delete              DELETE /api/chat/communities/:id (owner only)
 * Rows for admins are hidden from everyone else. There is no switch for
 * communityMls here: only the operator flips it. While it is false, posts stay readable by the
 * server. When it is true, a new channel is created as an XMTP group first (lib/communities/mls.ts)
 * and the server stores only its id. The first
 * screen shows no hash and no contract address.
 */

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { textFace } from '@/lib/ui/canvasFont';
import { communityInviteUrl } from '@/lib/ui/format';
import { authorLabel, postText, MLS_VISIBILITY_SENTENCE, VISIBILITY_SENTENCE, type ReaderPost } from './CommunityReader';
import { createChannelGroup, groupMemberAddresses, isMlsCommunity, mlsGroupOf, readGroupPosts, postToGroup, serverMembers, syncGroupMembers } from '@/lib/communities/mls';
import { restoreChannel, restoreChannelGroup } from '@/lib/communities/mls';
import { isOpenCommunity, OPEN_MODERATION_SETTINGS, OPEN_STAYS_OPEN, OPEN_VISIBILITY_SENTENCE } from '@/lib/communities/open';
import { toast } from 'sonner';
import { Download, Lock, Share2 } from 'lucide-react';
import { BrandedQr, loadQrLogo } from '@/components/chat/profile/BrandedQr';
import { drawBrandedQr } from '@/lib/chat/brandedQr';
import {
  ENFORCEMENT_NOTE_MLS, MODERATION_SETTINGS, PERMISSION_SETTINGS, ROW_HELP, SLOW_MODE_HELP, SLOW_MODE_OPTIONS,
  effectivePermissions, encodeUnpin, isPrivileged, mayPinFor, pinnedIds, rankIn, type Rank, type SettingInfo,
} from '@/lib/communities/settings';
import { resolveInboxIdToAddress } from '@/lib/xmtp/client';
import { useT } from '@/lib/i18n/client';
import { serverWords } from '@/lib/i18n/server-words';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { useVerifiedName } from '@/lib/personhood/verified-names';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { LdIcon, LdNote, LdSection, LdSegmented } from '@/components/ledger-ds';
import { ModerationBanner } from './ModerationBanner';
import { CommunityRulesView } from './CommunityRules';
import { ReportMessageSheet } from '@/components/chat/ReportMessageSheet';
import { ROLE_ABILITIES, ROLE_LABEL, roleMay, staffCount, type CommunityRole } from '@/lib/communities/roles';

const CommunityAnalytics = React.lazy(() => import('@/components/chat/CommunityAnalytics'));

/** Text colours on white used here, with their contrast ratio. All are at least 7:1. */
const INK = '#141900'; // 17.9:1
const INK_SOFT = '#4b4f3b'; // 10.4:1
const DANGER = '#a82e25'; // 8.0:1

export type ManageView =
  | 'rows' | 'pinned' | 'rules' | 'members' | 'invite' | 'profile' | 'channels' | 'permissions'
  | 'moderation' | 'privacy' | 'analytics' | 'report' | 'leave' | 'delete';

export interface ManageRow {
  view: Exclude<ManageView, 'rows'>;
  label: string;
  admin?: boolean;
  danger?: boolean;
}

/**
 * The rows of Manage, in order, for this person. Admin rows are hidden from everyone else.
 * Leave is for every member but the owner (the owner cannot leave; they delete). Delete is the owner's only.
 * Report (16 Dec 2026, docs/plan/PROMPT_MODERACION_Y_SOPORTE.md): every member but the owner can tell
 * Ledger Chat that the community breaks the rules.
 */
export function manageRows(role: { isOwner: boolean; isAdmin: boolean }): ManageRow[] {
  const all: ManageRow[] = [
    { view: 'pinned', label: 'Pinned posts' },
    { view: 'members', label: 'Members' },
    { view: 'invite', label: 'Invite' },
    { view: 'profile', label: 'Name and description', admin: true },
    { view: 'channels', label: 'Channels', admin: true },
    { view: 'permissions', label: 'Permissions', admin: true },
    { view: 'moderation', label: 'Moderation and slow mode', admin: true },
    { view: 'privacy', label: 'Privacy and discovery', admin: true },
    { view: 'analytics', label: 'Analytics', admin: true },
  ];
  const rows = all.filter((r) => !r.admin || role.isAdmin);
  if (!role.isOwner) rows.push({ view: 'report', label: 'Report this community', danger: true });
  if (!role.isOwner) rows.push({ view: 'leave', label: 'Leave this community', danger: true });
  if (role.isOwner) rows.push({ view: 'delete', label: 'Delete this community', danger: true });
  return rows;
}

/**
 * Design 120: the rows in groups. What every member has comes first, then the rows only the owner
 * and admins see, under their own heading, then leaving or deleting on their own. Same rows, same
 * order as manageRows.
 */
export interface ManageGroup { key: 'community' | 'admin' | 'exit'; label: string | null; rows: ManageRow[] }
export function manageGroups(rows: ManageRow[]): ManageGroup[] {
  const groups: ManageGroup[] = [
    { key: 'community', label: null, rows: rows.filter((r) => !r.admin && !r.danger) },
    { key: 'admin', label: 'Administration', rows: rows.filter((r) => r.admin && !r.danger) },
    { key: 'exit', label: null, rows: rows.filter((r) => r.danger) },
  ];
  return groups.filter((g) => g.rows.length > 0);
}

/**
 * Design 121: the member list in two sections, people with a role first (highest role first),
 * then everyone else in the server's order, both filtered by the search on this device.
 */
export function memberSections<T extends { walletAddress?: string | null; role?: string | null }>(
  members: readonly T[], owner: string, query: string, nameOf: (address: string, m: T) => string,
): { staff: T[]; rest: T[] } {
  const q = query.trim().toLowerCase();
  const o = (owner || '').toLowerCase();
  const rankOf = (m: T): Rank => (String(m.walletAddress || '').toLowerCase() === o && o ? 'OWNER' : m.role === 'ADMIN' || m.role === 'MODERATOR' ? m.role : 'MEMBER');
  const shown = members.filter((m) => {
    const a = String(m.walletAddress || '').toLowerCase();
    return !!a && (!q || a.includes(q) || nameOf(a, m).toLowerCase().includes(q));
  });
  const order: Record<Rank, number> = { OWNER: 0, ADMIN: 1, MODERATOR: 2, MEMBER: 3 };
  const staff = shown.filter((m) => rankOf(m) !== 'MEMBER').sort((x, y) => order[rankOf(x)] - order[rankOf(y)]);
  return { staff, rest: shown.filter((m) => rankOf(m) === 'MEMBER') };
}

/** Who can pin: the owner, an admin, or any member when the community lets members pin. Same rule as the server. */
export function canPin(role: { isOwner: boolean; isAdmin: boolean; isMember: boolean }, pinMessages: boolean | undefined): boolean {
  return role.isOwner || role.isAdmin || (role.isMember && pinMessages === true);
}

/** Who can pin, from the community's answer: owner, admins, moderators, or members when allowed. */
export { mayPinFor };

export interface CommunityManageProps {
  communityId: string;
  myAddress: string;
  nameFor?: (address: string) => string | undefined;
  /** Back to the community's posts. */
  onBack: () => void;
  /** After leaving or deleting: back to the list of communities. */
  onGone: () => void;
  fetchImpl?: typeof fetch;
  /** The signed-in XMTP client: a channel of an MLS community is created as an XMTP group first. */
  xmtpClient?: any;
  /** Opens Manage straight on one of its views (for example Members or Channels). */
  initialView?: ManageView;
  /** Opens the community's reading screen on one channel (Channels → Open). */
  onOpenChannel?: (channelId: string) => void;
}

/** Manage views that need the whole width: Analytics gets a wide workspace. */
export function isWideView(view: ManageView): boolean {
  return view === 'analytics';
}

type Note = { kind: 'ok' | 'error'; text: string } | null;

const btn = 'min-h-[48px] min-w-[48px] px-4 rounded-2xl text-[18px] font-semibold flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#141900]/25';
const primary = `${btn} px-5 rounded-full bg-[#141900] lg-ink text-white hover:bg-[#292e17] disabled:bg-[#e8e8e6] disabled:text-[#4b4f3b]`;
const secondary = `${btn} lg-pill rounded-full`;
const dangerBtn = `${btn} px-5 rounded-full bg-[#a82e25] text-white hover:bg-[#a82e25] disabled:bg-[#e8e8e6] disabled:text-[#4b4f3b]`;
const card = 'rounded-2xl lg-card';
const input = 'w-full min-h-[52px] rounded-2xl lg-recessed border-2 border-transparent focus:border-[#141900] outline-none px-4 py-3 text-[18px] placeholder:text-[#4b4f3b]';
const short = (a: string) => (a && a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

export function CommunityManage({ communityId, myAddress, nameFor, onBack, onGone, fetchImpl, xmtpClient, initialView, onOpenChannel }: CommunityManageProps) {
  const t = useT();
  const f = useMemo<typeof fetch>(() => fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a)), [fetchImpl]);
  const me = myAddress.toLowerCase();
  const headers = useMemo(() => ({ 'Content-Type': 'application/json', 'x-web3-address': me, 'x-verified-session-address': me }), [me]);
  const base = `/api/chat/communities/${encodeURIComponent(communityId)}`;

  const [community, setCommunity] = useState<any>(null);
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>('loading');
  const [view, setView] = useState<ManageView>(initialView ?? 'rows');
  const [note, setNote] = useState<Note>(null);

  const fetchCommunity = useCallback(async () => {
    try {
      const res = await f(base, { headers, credentials: 'include', cache: 'no-store' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        const text = res.status === 401
          ? t('You are signed out. Sign in again, then open this community.')
          : res.status === 404
            ? t('This community is not available on this account.')
            : serverWords(d?.error, t('This community could not be loaded. Check your connection and try again.'), t);
        setNote({ kind: 'error', text });
        setLoad('error');
        return;
      }
      setCommunity(d.community ?? d);
      setLoad('ready');
    } catch {
      setNote({ kind: 'error', text: t("This community could not be loaded. Check your connection and try again.") });
      setLoad((s) => (s === 'ready' ? 'ready' : 'error'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, f, headers]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setView(initialView ?? 'rows'); setLoad('loading'); setCommunity(null); fetchCommunity(); }, [fetchCommunity]);
  useEffect(() => { setNote(null); }, [view]);

  const rank: Rank | null = rankIn(community, me);
  const isOwner = rank === 'OWNER';
  const isAdmin = rank === 'OWNER' || rank === 'ADMIN';
  const role = { isOwner, isAdmin, isMember: !!rank };
  const rows = manageRows(role);
  const name = community?.name || t('Community');
  const mls = isMlsCommunity(community);
  const perms = effectivePermissions(community?.permissions);
  // Members may edit name and description when the community allows it (changeInfo).
  const canEditInfo = isAdmin || (!!rank && perms.changeInfo);
  const withInfo = canEditInfo && !isAdmin
    ? [...rows.slice(0, 3), { view: 'profile' as const, label: 'Name and description' }, ...rows.slice(3)]
    : rows;
  // Design 135 (wave 96): «Rules», for every member, after «Pinned posts» (the rules are a pinned post).
  const visibleRows = [withInfo[0], { view: 'rules' as const, label: 'Rules' }, ...withInfo.slice(1)];

  // Design 120: an admin sees on the Members row how many requests to join wait (the same read as Invite).
  const [pending, setPending] = useState(0);
  useEffect(() => {
    if (!isAdmin || view !== 'rows') return;
    let live = true;
    f(`${base}/members`, { headers, credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d && Array.isArray(d.requests)) setPending(d.requests.length); })
      .catch(() => { /* the row keeps its usual line */ });
    return () => { live = false; };
  }, [isAdmin, view, base, f, headers]);

  /** After a membership change: an admin's app makes each encrypted channel match the server's list now. */
  const syncEncrypted = useCallback(async () => {
    if (!mls || !xmtpClient || !isAdmin) return;
    try {
      const res = await f(base, { headers, credentials: 'include', cache: 'no-store' });
      const d = await res.json().catch(() => ({}));
      const c = d.community ?? d;
      for (const ch of (c?.channels || []) as { xmtpGroupId?: string | null }[]) {
        if (ch.xmtpGroupId) await syncGroupMembers(xmtpClient, ch.xmtpGroupId, c, me).catch(() => { /* retried when the community opens */ });
      }
    } catch { /* retried when the community opens */ }
  }, [mls, xmtpClient, isAdmin, f, base, headers, me]);

  const patch = async (url: string, body: unknown, method = 'PATCH'): Promise<{ ok: boolean; data: any }> => {
    try {
      const res = await f(url, { method, headers, credentials: 'include', body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, data };
    } catch {
      return { ok: false, data: { unreachable: true } };
    }
  };
  const fail = (d: any, fallback: string) => setNote({ kind: 'error', text: d?.unreachable ? t('This device could not reach the server. Check your connection and try again.') : serverWords(d?.error, t(fallback), t) });

  const title = t(view === 'rows' ? 'Manage' : visibleRows.find((r) => r.view === view)?.label ?? 'Manage');
  const wide = !!community && view === 'analytics' && isAdmin;
  const loadingWide = <p className="text-[18px] py-10 text-center" style={{ color: INK_SOFT }} role="status">{t("Loading…")}</p>;
  const noteBox = note && (
    <p
      role={note.kind === 'error' ? 'alert' : 'status'}
      className={`rounded-2xl border px-4 py-3 text-[18px] leading-snug ${note.kind === 'error' ? 'border-[#a82e25] bg-[#fdeeec]' : 'border-transparent lg-card'}`}
      style={{ color: note.kind === 'error' ? DANGER : INK }}
    >
      {note.text}
    </p>
  );

  return (
    <section className="lg-canvas flex-1 flex flex-col w-full h-full min-w-0 min-h-0" aria-label={t("Manage {name}", { name })}>
      <header className="lg-bar relative z-20 shrink-0 flex items-center gap-2 px-3 sm:px-5 py-3">
        <button
          type="button"
          onClick={() => (view === 'rows' ? onBack() : setView('rows'))}
          className={`${btn} lg-pill px-3 rounded-full`}
          style={{ color: INK }}
          aria-label={view === 'rows' ? t("Back to {name}", { name }) : t("Back to Manage")}
        >
          <span aria-hidden="true" className="text-[22px] leading-none">‹</span>
          <span className="hidden sm:inline">{t("Back")}</span>
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-[21px] sm:text-[22px] font-semibold leading-tight truncate" style={{ color: INK }}>{title}</h1>
          <p className="text-[16px] leading-snug truncate" style={{ color: INK_SOFT }} data-testid="manage-subtitle">{view === 'rows' && rank ? `${name} · ${t('Your role: {role}', { role: t(ROLE_LABEL[rank]) })}` : name}</p>
        </div>
      </header>

      {wide && (
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden pb-[max(16px,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-[1160px] mx-auto px-4 sm:px-8 py-6 flex flex-col gap-4 min-w-0">
            {noteBox}
            <Suspense fallback={loadingWide}>
              <CommunityAnalytics
                communityId={communityId}
                community={community}
                xmtpClient={xmtpClient}
                myAddress={myAddress}
              />
            </Suspense>
          </div>
        </div>
      )}

      {!wide && (
      <div className="flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-[720px] mx-auto flex flex-col gap-4 min-w-0">
          {noteBox}

          {load === 'loading' && !community && <p className="text-[18px] py-10 text-center" style={{ color: INK_SOFT }} role="status">{t("Loading…")}</p>}
          {load === 'error' && !community && (
            <div className="py-10 text-center" role={note ? undefined : 'alert'}>
              {!note && <p className="text-[18px] leading-snug" style={{ color: INK }}>{t("This community could not be loaded. Check your connection and try again.")}</p>}
              <button type="button" onClick={() => { setNote(null); setLoad('loading'); fetchCommunity(); }} className={`${primary} mx-auto mt-4`}>{t("Try again")}</button>
            </div>
          )}

          {community && view === 'rows' && (
            <>
              <ModerationBanner community={community} isAdmin={isAdmin} />
              {manageGroups(visibleRows).map((g) => (
                <div key={g.key} className="flex flex-col gap-2 min-w-0" data-testid={`manage-group-${g.key}`}>
                  {g.label && <LdSection>{t(g.label)}</LdSection>}
                  <ul className={`${card} divide-y divide-black/[0.06] overflow-hidden`} aria-label={g.label ? t(g.label) : t("Manage this community")}>
                    {g.rows.map((r) => {
                      // An admin with requests waiting reads it on the Members row instead of its usual line.
                      const waiting = r.view === 'members' && isAdmin && pending > 0;
                      const help = waiting
                        ? (pending === 1 ? t('1 request to join · Review in Members') : t('{count} requests to join · Review in Members', { count: pending }))
                        : ROW_HELP[r.view] ? t(ROW_HELP[r.view]) : '';
                      return (
                        <li key={r.view}>
                          <button
                            type="button"
                            onClick={() => setView(r.view)}
                            className="w-full min-h-[56px] px-4 py-3 flex items-center gap-3 text-left text-[18px] font-semibold hover:bg-black/[0.03] focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#141900]/25"
                            style={{ color: r.danger ? DANGER : INK }}
                          >
                            <span className="flex-1 min-w-0">
                              <span className="block">{t(r.label)}</span>
                              {help && <span className={`block text-[15px] leading-snug mt-0.5 ${waiting ? 'font-semibold' : 'font-normal'}`} style={{ color: r.danger ? DANGER : waiting ? INK : INK_SOFT }} data-testid={waiting ? 'manage-requests-waiting' : undefined}>{help}</span>}
                            </span>
                            <RowValue view={r.view} community={community} />
                            <span aria-hidden="true" className="text-[22px] leading-none" style={{ color: INK_SOFT }}>›</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
              <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>{t(mls ? MLS_VISIBILITY_SENTENCE : isOpenCommunity(community) ? OPEN_VISIBILITY_SENTENCE : VISIBILITY_SENTENCE)}</p>
            </>
          )}

          {community && view === 'pinned' && (
            mls
              ? <MlsPinnedPosts community={community} xmtpClient={xmtpClient} me={me} nameFor={nameFor} allowed={mayPinFor(perms, rank)} />
              : <PinnedPosts communityId={communityId} base={base} f={f} headers={headers} me={me} nameFor={nameFor} allowed={mayPinFor(perms, rank)} />
          )}

          {community && view === 'rules' && (
            <CommunityRulesView community={community} communityId={communityId} base={base} f={f} headers={headers} me={me} rank={rank} xmtpClient={xmtpClient} onDone={() => setView('rows')} />
          )}

          {community && view === 'members' && (
            <Members base={base} f={f} headers={headers} me={me} nameFor={nameFor} rank={rank} owner={String(community.ownerAddress || '').toLowerCase()} mls={mls} perms={perms} onChanged={async () => { await fetchCommunity(); await syncEncrypted(); }} />
          )}

          {community && view === 'invite' && (
            <Invite
              joinCode={community.joinCode}
              communityName={name}
              base={base}
              f={f}
              headers={headers}
              isAdmin={isAdmin}
              requireApproval={!!perms.requireApproval}
              onReviewRequests={() => setView('members')}
              canReset={isAdmin}
              onReset={async () => {
                const r = await patch('/api/chat/communities', { action: 'REVOKE_LINK', communityId });
                if (!r.ok) return fail(r.data, 'The link was not reset. Try again.');
                setCommunity((c: any) => ({ ...c, joinCode: r.data?.joinCode ?? c?.joinCode }));
                setNote({ kind: 'ok', text: t("New link ready. The old link no longer works.") });
              }}
            />
          )}

          {community && view === 'profile' && canEditInfo && (
            <Profile
              community={community}
              onSave={async (n, d) => {
                const r = await patch(base, { name: n, description: d });
                if (!r.ok) return fail(r.data, 'The name was not saved. Try again.');
                setNote({ kind: 'ok', text: t("Saved.") });
                fetchCommunity();
              }}
            />
          )}

          {community && view === 'channels' && isAdmin && (
            <Channels
              channels={community.channels || []}
              mls={mls}
              community={community}
              xmtpClient={xmtpClient}
              me={me}
              onReplaced={fetchCommunity}
              onOpen={onOpenChannel}
              onAdd={async (n, step) => {
                // An MLS community: the channel is an XMTP group, created here with every member;
                // the server then stores only its id (lib/communities/mls.ts createChannelGroup).
                let xmtpGroupId: string | undefined;
                if (isMlsCommunity(community)) {
                  if (!xmtpClient) { setNote({ kind: 'error', text: t("Encrypted messaging is not connected on this device yet. Try again in a moment.") }); return false; }
                  step(1);
                  try { xmtpGroupId = await createChannelGroup(xmtpClient, community, n, me); }
                  catch (e) { setNote({ kind: 'error', text: t(e instanceof Error && !e.message.startsWith('[') ? e.message : 'The encrypted channel could not be created. Try again.') }); return false; }
                }
                step(2);
                const r = await patch('/api/chat/communities', { action: 'CREATE_CHANNEL', communityId, name: n, ...(xmtpGroupId ? { xmtpGroupId } : {}) });
                if (!r.ok) { fail(r.data, 'The channel was not added. Try again.'); return false; }
                setNote({ kind: 'ok', text: t('Channel {name} added.', { name: n }) });
                toast.success(t('Channel {name} added.', { name: n }));
                await fetchCommunity();
                // Members who joined between the list read and the group's creation are welcomed now.
                void syncEncrypted();
                return true;
              }}
              onDelete={async (id, n) => {
                const r = await patch('/api/chat/communities', { action: 'DELETE_CHANNEL', communityId, channelId: id });
                if (!r.ok) return fail(r.data, 'The channel was not deleted. Try again.');
                setNote({ kind: 'ok', text: t('Channel {name} deleted.', { name: n }) });
                fetchCommunity();
              }}
            />
          )}

          {community && (view === 'permissions' || view === 'moderation') && isAdmin && (
            <Switches
              items={view === 'permissions' ? PERMISSION_SETTINGS : isOpenCommunity(community) ? OPEN_MODERATION_SETTINGS : MODERATION_SETTINGS}
              values={perms}
              slow={view === 'moderation'}
              mls={mls}
              onChange={async (changes) => {
                const r = await patch('/api/chat/communities', { action: 'UPDATE_PERMISSIONS', communityId, permissions: changes });
                if (!r.ok) return fail(r.data, 'Not saved. Try again.');
                setNote({ kind: 'ok', text: t("Saved.") });
                setCommunity((c: any) => ({ ...c, permissions: { ...(c?.permissions || {}), ...(r.data?.permissions || changes) } }));
                // Turning approval off does not admit anyone: pending requests stay until answered in Members.
              }}
            />
          )}

          {community && view === 'privacy' && isAdmin && (
            <Privacy
              isPrivate={!!community.isPrivate}
              mls={mls}
              open={isOpenCommunity(community)}
              onChange={async (priv) => {
                const r = await patch(base, { isPrivate: priv });
                if (!r.ok) return fail(r.data, 'Not saved. Try again.');
                setNote({ kind: 'ok', text: t(priv ? 'Saved. It is private now.' : 'Saved. It is public now.') });
                setCommunity((c: any) => ({ ...c, isPrivate: priv }));
              }}
            />
          )}

          {community && view === 'report' && !isOwner && (
            <ReportMessageSheet
              open
              target="community"
              preview={name}
              onClose={() => setView('rows')}
              onReport={async (reason) => {
                setView('rows');
                try {
                  const r = await fetch('/api/moderation/report', {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ kind: 'community', communityId, reason, timestamp: Date.now() }),
                  });
                  if (!r.ok) throw new Error(String(r.status));
                  toast.success(t('Reported. Thank you. You can follow it in Support.'));
                } catch {
                  toast.error(t('The report did not go through. Try again in a moment.'));
                }
              }}
            />
          )}

          {community && view === 'leave' && !isOwner && (
            <Confirm
              text={t(mls
                ? 'You stop being a member of {name}. An admin’s app removes you from the encrypted channel the next time it opens; from then on you cannot read new posts. To come back you need a new invite if it is private.'
                : 'You will stop seeing the posts of {name}. To come back you need a new invite if it is private.', { name })}
              action={t('Leave')}
              onConfirm={async () => {
                const r = await patch(`${base}/members`, {}, 'DELETE');
                if (!r.ok) return fail(r.data, 'You did not leave. Try again.');
                onGone();
              }}
              onCancel={() => setView('rows')}
            />
          )}

          {community && view === 'delete' && isOwner && (
            <Confirm
              text={t(mls
                ? 'This deletes {name} for everyone: its name, channels, members and invite links on our server. Posts are end-to-end encrypted and stay on the devices that already received them. It cannot be undone.'
                : 'This deletes {name} for everyone: its posts, channels and members. It cannot be undone.', { name })}
              action={t('Delete for everyone')}
              typeToConfirm={name}
              onConfirm={async () => {
                const r = await patch(base, {}, 'DELETE');
                if (!r.ok) return fail(r.data, 'The community was not deleted. Try again.');
                onGone();
              }}
              onCancel={() => setView('rows')}
            />
          )}
        </div>
      </div>
      )}
    </section>
  );
}

function RowValue({ view, community }: { view: ManageView; community: any }) {
  const t = useT();
  let v = '';
  if (view === 'members' && typeof community?.membersCount === 'number') {
    // Design 120: the count, and how many of them hold a role (owner, admins, moderators).
    const staff = Array.isArray(community?.members) && community.members.length > 0 ? staffCount(community) : 0;
    v = staff > 0 ? t('{members} · {staff} with a role', { members: community.membersCount, staff }) : String(community.membersCount);
  }
  if (view === 'privacy') v = community?.isPrivate ? t('Private') : t('Public');
  if (view === 'channels' && Array.isArray(community?.channels)) v = String(community.channels.length);
  if (view === 'moderation') {
    // Design 120: slow mode, when it is on, in the same words as its own screen.
    const s = effectivePermissions(community?.permissions).slowModeSeconds;
    const o = SLOW_MODE_OPTIONS.find(([x]) => x === s);
    if (s > 0 && o) v = t(o[1]);
  }
  if (!v) return null;
  return <span className="text-[16px] font-normal shrink-0 max-w-[45%] text-right" style={{ color: INK_SOFT }}>{v}</span>;
}

// ─── Pinned posts ────────────────────────────────────────────────────────────

function PinnedPosts({ communityId, base, f, headers, me, nameFor, allowed }: {
  communityId: string; base: string; f: typeof fetch; headers: Record<string, string>; me: string; nameFor?: (a: string) => string | undefined; allowed: boolean;
}) {
  const t = useT();
  const [pinned, setPinned] = useState<ReaderPost[] | null>(null);
  const [recent, setRecent] = useState<ReaderPost[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([
        f(`${base}/posts?pinned=1`, { headers, credentials: 'include', cache: 'no-store' }),
        f(`${base}/posts`, { headers, credentials: 'include', cache: 'no-store' }),
      ]);
      if (!a.ok || !b.ok) throw new Error('load');
      const pa = await a.json();
      const pb = await b.json();
      // Each answer replaces the list. An empty answer is an empty list, never the previous one.
      const pins: ReaderPost[] = (Array.isArray(pa.posts) ? pa.posts : []).filter((p: any) => p && p.id && p.pinnedAt);
      const ids = new Set(pins.map((p) => p.id));
      setPinned(pins);
      setRecent((Array.isArray(pb.posts) ? pb.posts : []).filter((p: any) => p && p.id && !p.pinnedAt && !ids.has(p.id)).slice(0, 20));
      setError('');
    } catch {
      setError(t("The posts could not be loaded. Check your connection and try again."));
    }
  }, [base, f, headers]);

  useEffect(() => { refresh(); }, [refresh]);

  const toggle = async (id: string, pin: boolean) => {
    setBusy(id);
    try {
      const res = await f('/api/chat/communities', {
        method: 'PATCH', headers, credentials: 'include',
        body: JSON.stringify({ action: pin ? 'PIN_MESSAGE' : 'UNPIN_MESSAGE', communityId, messageId: id }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d?.ok) setError(serverWords(d?.error, pin ? t("The post was not pinned. Try again.") : t("The post was not unpinned. Try again."), t));
    } catch {
      setError(t("This device could not reach the server. Check your connection and try again."));
    }
    await refresh();
    setBusy(null);
  };

  const who = (p: ReaderPost) => {
    const l = authorLabel(p, me, nameFor);
    const n = l.mine ? t('You') : l.name;
    return l.wallet ? `${n} · ${l.wallet}` : n;
  };

  return (
    <>
      {error && <p role="alert" className="rounded-2xl border border-[#a82e25] bg-[#fdeeec] px-4 py-3 text-[18px]" style={{ color: DANGER }}>{error}</p>}
      <h2 className="text-[19px] font-semibold" style={{ color: INK }}>{t("Pinned")}</h2>
      {pinned === null ? (
        <p className="text-[18px]" style={{ color: INK_SOFT }} role="status">{t("Loading…")}</p>
      ) : pinned.length === 0 ? (
        <p className={`${card} px-4 py-3 text-[18px]`} style={{ color: INK }} data-testid="pinned-empty">{t("No pinned posts.")}</p>
      ) : (
        <ol className="flex flex-col gap-3" data-testid="pinned-list">
          {pinned.map((p) => (
            <PostCard key={p.id} p={p} who={who(p)}>
              {allowed && (
                <button type="button" disabled={busy === p.id} onClick={() => toggle(p.id, false)} className={secondary} style={{ color: INK }}>
                  {t("Unpin")}
                </button>
              )}
            </PostCard>
          ))}
        </ol>
      )}

      {allowed ? (
        <>
          <h2 className="text-[19px] font-semibold mt-2" style={{ color: INK }}>{t("Choose a post to pin")}</h2>
          {recent === null ? null : recent.length === 0 ? (
            <p className="text-[18px]" style={{ color: INK_SOFT }}>{t("There are no other posts to pin.")}</p>
          ) : (
            <ol className="flex flex-col gap-3" data-testid="pin-candidates">
              {recent.map((p) => (
                <PostCard key={p.id} p={p} who={who(p)}>
                  <button type="button" disabled={busy === p.id} onClick={() => toggle(p.id, true)} className={secondary} style={{ color: INK }}>
                    {t("Pin")}
                  </button>
                </PostCard>
              ))}
            </ol>
          )}
        </>
      ) : (
        <p className="text-[18px] leading-snug" style={{ color: INK_SOFT }}>{t("Admins choose which posts are pinned.")}</p>
      )}
    </>
  );
}

/**
 * Pins of an encrypted community are group messages (__PIN__ / __UNPIN__), read on this device;
 * our server never sees which post is pinned. Pins from people who may not pin are ignored by
 * every app (lib/communities/settings.ts pinnedIds).
 */
function MlsPinnedPosts({ community, xmtpClient, me, nameFor, allowed }: {
  community: any; xmtpClient?: any; me: string; nameFor?: (a: string) => string | undefined; allowed: boolean;
}) {
  const t = useT();
  const group = mlsGroupOf(community);
  const [list, setList] = useState<ReaderPost[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    if (!group || !xmtpClient) { setError(t('Encrypted messaging is not connected on this device yet. Try again in a moment.')); return; }
    try {
      const msgs = await readGroupPosts(xmtpClient, group);
      const addr = new Map<string, string>();
      const withAuthors = [] as { id: string; content: string; authorAddress?: string; createdAt: number }[];
      for (const m of msgs) {
        if (!addr.has(m.senderInboxId)) addr.set(m.senderInboxId, (await resolveInboxIdToAddress(m.senderInboxId, xmtpClient).catch(() => null)) ?? '');
        withAuthors.push({ id: m.id, content: m.content, authorAddress: addr.get(m.senderInboxId) || undefined, createdAt: m.createdAt });
      }
      const p = effectivePermissions(community?.permissions);
      const ids = pinnedIds(withAuthors, (a) => mayPinFor(p, rankIn(community, a)));
      const byId = new Map(withAuthors.map((x) => [x.id, x]));
      setList(ids.map((id) => byId.get(id)).filter(Boolean) as ReaderPost[]);
      setError('');
    } catch {
      setError(t('The posts could not be loaded. Check your connection and try again.'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group, xmtpClient, community]);
  useEffect(() => { refresh(); }, [refresh]);
  const unpin = async (id: string) => {
    if (!group || !xmtpClient) return;
    setBusy(id);
    try { await postToGroup(xmtpClient, group, encodeUnpin(id)); } catch { setError(t('The post was not unpinned. Try again.')); }
    await refresh();
    setBusy(null);
  };
  const who = (p: ReaderPost) => { const l = authorLabel(p, me, nameFor); const n = l.mine ? t('You') : l.name; return l.wallet ? `${n} · ${l.wallet}` : n; };
  return (
    <>
      {error && <p role="alert" className="rounded-2xl border border-[#a82e25] bg-[#fdeeec] px-4 py-3 text-[18px]" style={{ color: DANGER }}>{error}</p>}
      <h2 className="text-[19px] font-semibold" style={{ color: INK }}>{t("Pinned")}</h2>
      {list === null && !error ? (
        <p className="text-[18px]" style={{ color: INK_SOFT }} role="status">{t("Loading…")}</p>
      ) : list && list.length === 0 ? (
        <p className={`${card} px-4 py-3 text-[18px]`} style={{ color: INK }}>{t("No pinned posts.")}</p>
      ) : list ? (
        <ol className="flex flex-col gap-3">
          {list.map((p) => (
            <PostCard key={p.id} p={p} who={who(p)}>
              {allowed && <button type="button" disabled={busy === p.id} onClick={() => unpin(p.id)} className={secondary} style={{ color: INK }}>{t("Unpin")}</button>}
            </PostCard>
          ))}
        </ol>
      ) : null}
      <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>
        {t(allowed ? 'To pin a post, open its menu in the community and choose Pin. Pins are encrypted group messages: our server does not know which posts are pinned.' : 'The owner, admins and moderators choose which posts are pinned.')}
      </p>
    </>
  );
}

function PostCard({ p, who, children }: { p: ReaderPost; who: string; children?: React.ReactNode }) {
  const t = useT();
  return (
    <li className={`${card} px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3`}>
      <div className="flex-1 min-w-0">
        <p className="text-[16px] font-semibold flex items-center gap-1.5 min-w-0" style={{ color: INK_SOFT }}><span className="truncate">{who}</span><GoldTickFor address={p.authorAddress} size={15} /></p>
        <p className="text-[18px] leading-relaxed mt-1 whitespace-pre-wrap break-words" style={{ color: INK }}>{t(postText(p))}</p>
      </div>
      {children ? <div className="shrink-0 flex gap-2">{children}</div> : null}
    </li>
  );
}

// ─── Members ─────────────────────────────────────────────────────────────────

const RANKS: Record<Rank, number> = { OWNER: 3, ADMIN: 2, MODERATOR: 1, MEMBER: 0 };
const ROLE_HELP: Record<string, string> = {
  ADMIN: 'Admins change settings, channels and roles, add and remove people, and answer join requests.',
  MODERATOR: 'Moderators pin posts and remove members. They do not change settings.',
  MEMBER: 'Members read, post and vote, within the community’s permissions.',
};

/** Design 143: the roles whose abilities can be read, starting on Moderator as the board does. */
const ROLES_TO_READ: CommunityRole[] = ['ADMIN', 'MODERATOR', 'MEMBER'];

function Members({ base, f, headers, me, nameFor, rank, owner, mls, perms, onChanged }: {
  base: string; f: typeof fetch; headers: Record<string, string>; me: string; nameFor?: (a: string) => string | undefined;
  rank: Rank | null; owner: string; mls: boolean; perms: { pinMessages?: boolean; changeInfo?: boolean }; onChanged: () => Promise<void>;
}) {
  const t = useT();
  const [members, setMembers] = useState<any[] | null>(null);
  // Design 121: the search runs over the list already on this device; nothing is sent.
  const [q, setQ] = useState('');
  // Design 143: which role's abilities are shown.
  const [roleView, setRoleView] = useState<CommunityRole>('MODERATOR');
  const [requests, setRequests] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [add, setAdd] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  // Removing someone asks first (design 136).
  const [removing, setRemoving] = useState<{ address: string; name: string } | null>(null);
  const isAdmin = rank === 'OWNER' || rank === 'ADMIN';

  const refresh = useCallback(async () => {
    try {
      const res = await f(`${base}/members`, { headers, credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const d = await res.json();
      setMembers(Array.isArray(d.members) ? d.members : []);
      setRequests(Array.isArray(d.requests) ? d.requests : []);
    } catch {
      setError(t("The members could not be loaded. Check your connection and try again."));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, f, headers]);
  useEffect(() => { refresh(); }, [refresh]);

  const call = async (method: string, body: unknown, key: string, failText: string, doneText: string) => {
    setBusy(key);
    setError(''); setOk('');
    let changed = false;
    try {
      const res = await f(`${base}/members`, { method, headers, credentials: 'include', body: JSON.stringify(body) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) setError(serverWords(d?.error, t(failText), t));
      else { changed = true; setOk(t(doneText)); }
    } catch {
      setError(t("This device could not reach the server. Check your connection and try again."));
    }
    await refresh();
    if (changed) await onChanged();
    setBusy(null);
  };

  const validAdd = /^0x[0-9a-fA-F]{40}$/.test(add.trim());
  const rankOfRow = (m: any): Rank => (String(m.walletAddress || '').toLowerCase() === owner ? 'OWNER' : m.role === 'ADMIN' || m.role === 'MODERATOR' ? m.role : 'MEMBER');
  const nameOf = (a: string, m?: any) => nameFor?.(a) || (typeof m?.name === 'string' && m.name) || short(a);
  // Roles you can give: strictly below your own (lib/communities/roles.ts, enforced by the server).
  const givable = (['ADMIN', 'MODERATOR', 'MEMBER'] as Rank[]).filter((r) => isAdmin && rank && RANKS[r] < RANKS[rank]);
  const sections = members ? memberSections(members, owner, q, (a, m) => nameOf(a, m)) : null;

  return (
    <>
      <ConfirmDialog
        open={!!removing}
        title={t('Remove {name}?', { name: removing?.name ?? '' })}
        text={mls
          ? t('They leave the community and can no longer read new posts once the encrypted channel is updated. What they already read stays with them.')
          : t('They leave the community and no longer see new posts. What they already read stays with them.')}
        confirmLabel={t('Remove')}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const r = removing;
          setRemoving(null);
          if (r) call('DELETE', { walletAddress: r.address }, r.address, 'The member was not removed. Try again.', mls ? 'Removed. They can no longer read new posts once the encrypted channel is updated.' : 'Removed.');
        }}
      />
      {error && <p role="alert" className="rounded-2xl border border-[#a82e25] bg-[#fdeeec] px-4 py-3 text-[18px]" style={{ color: DANGER }}>{error}</p>}
      {ok && <p role="status" className="rounded-2xl lg-card px-4 py-3 text-[18px]" style={{ color: INK }}>{ok}</p>}

      {isAdmin && requests.length > 0 && (
        <section className={`${card} px-4 py-4 flex flex-col gap-3`} aria-label={t('Requests to join')}>
          <h2 className="text-[19px] font-semibold" style={{ color: INK }}>{t('Requests to join')} · {requests.length}</h2>
          <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>{t('These people opened your invite link. They see nothing until you approve them.')}</p>
          {/* Design 122's closing line, corrected to what each kind of community does on approval. */}
          <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>{t(mls
            ? 'When you approve someone, they join and get the earlier posts from members’ devices, encrypted for them.'
            : 'When you approve someone, they join and can read the earlier posts.')}</p>
          <ul className="divide-y divide-black/[0.06]">
            {requests.map((r) => {
              const a = String(r.walletAddress || '').toLowerCase();
              return (
                <li key={a} className="py-3 flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <UserAvatar address={a} size={40} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[18px] font-semibold flex items-center gap-1.5 min-w-0" style={{ color: INK }}><span className="truncate">{nameOf(a, r)}</span><GoldTickFor address={a} size={17} /></p>
                      <RequestFacts address={a} at={r.at} />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy === a} className={primary} onClick={() => call('POST', { walletAddress: a }, a, 'The request was not approved. Try again.', 'Approved. They are a member now.')}>{t('Approve')}</button>
                    <button type="button" disabled={busy === a} className={secondary} style={{ color: DANGER, borderColor: DANGER }} onClick={() => call('DELETE', { walletAddress: a, request: true }, a, 'The request was not declined. Try again.', 'Request declined.')}>{t('Decline')}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {members === null && !error && <p className="text-[18px]" style={{ color: INK_SOFT }} role="status">{t("Loading…")}</p>}
      {members && members.length > 0 && (
        <label className="flex items-center gap-2 min-h-[52px] px-4 rounded-2xl lg-recessed" style={{ color: INK_SOFT }}>
          <span className="sr-only">{t('Search members')}</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search members')} data-testid="manage-member-search"
            className="flex-1 min-w-0 bg-transparent outline-none text-[18px] placeholder:text-[#4b4f3b]" style={{ color: INK }} autoComplete="off" spellCheck={false} />
        </label>
      )}
      {sections && sections.staff.length + sections.rest.length === 0 && q.trim() && (
        <p className="text-[18px] py-4 text-center" style={{ color: INK_SOFT }} role="status">{t('No members match.')}</p>
      )}
      {sections && ([['staff', 'Administration', sections.staff], ['rest', 'Members', sections.rest]] as const).map(([key, label, list]) => list.length > 0 && (
        <div key={key} className="flex flex-col gap-2 min-w-0" data-testid={`member-section-${key}`}>
        <LdSection>{t(label)} · {list.length}</LdSection>
        <ul className={`${card} divide-y divide-black/[0.06]`}>
          {list.map((m: any) => {
            const a = String(m.walletAddress || '').toLowerCase();
            const isMe = a === me;
            const r = rankOfRow(m);
            const label = isMe ? t('You') : nameOf(a, m);
            const roleText = t(r === 'OWNER' ? 'Owner' : r === 'ADMIN' ? 'Admin' : r === 'MODERATOR' ? 'Moderator' : 'Member');
            // Act only on someone below you; moderators may remove members but not change roles.
            const canRemove = !isMe && !!rank && isPrivileged(rank) && RANKS[r] < RANKS[rank];
            const roleChoices = !isMe && rank && RANKS[r] < RANKS[rank] ? givable.filter((x) => x !== r) : [];
            return (
              <li key={a} className="px-4 py-3 flex flex-col gap-2">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-[18px] font-semibold truncate flex items-center gap-2" style={{ color: INK }}>
                      <span className="truncate">{label}</span>
                      {/* 29 Nov 2026: the gold tick (ZKPassport) replaces the older green "ZK verified" badge. */}
                      <GoldTickFor address={a} size={17} />
                    </p>
                    <p className="text-[16px]" style={{ color: INK_SOFT }}>{roleText}{label !== short(a) ? <span className="tabular-nums"> · {short(a)}</span> : null}</p>
                  </div>
                  {(roleChoices.length > 0 || canRemove) && (
                    <div className="flex flex-wrap gap-2">
                      {roleChoices.map((x) => (
                        <button key={x} type="button" disabled={busy === a} className={secondary} style={{ color: INK }}
                          onClick={() => call('PATCH', { walletAddress: a, role: x }, a, 'The role was not changed. Try again.', 'Role changed.')}>
                          {t(x === 'ADMIN' ? 'Make admin' : x === 'MODERATOR' ? 'Make moderator' : 'Make member')}
                        </button>
                      ))}
                      {canRemove && (
                        <button type="button" disabled={busy === a} className={secondary} style={{ color: DANGER, borderColor: DANGER }}
                          onClick={() => setRemoving({ address: a, name: nameFor?.(a) || short(a) })}>
                          {t("Remove")}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        </div>
      ))}
      {members && (
        <LdNote>{t('Roles decide who moderates. No role, not even the owner, can read the private chats of members.')}</LdNote>
      )}
      {/* Design 143: what each role can do. Roles are fixed, so this reads; it has nothing to save. */}
      <section className={`${card} px-4 py-4 flex flex-col gap-3`} aria-labelledby="role-abilities-title" data-testid="role-abilities">
        <h2 id="role-abilities-title" className="text-[19px] font-semibold" style={{ color: INK }}>{t('What each role can do')}</h2>
        <LdSegmented<CommunityRole>
          label={t('What each role can do')}
          options={ROLES_TO_READ.map((r) => ({ value: r, label: t(ROLE_LABEL[r]) }))}
          value={roleView}
          onChange={setRoleView}
        />
        <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>{t(ROLE_HELP[roleView])}</p>
        <ul className="divide-y divide-black/[0.06]">
          {ROLE_ABILITIES.map((ab) => {
            const yes = roleMay(ab, roleView, perms);
            return (
              <li key={ab.key} className="py-3 min-h-[48px] flex items-center gap-3" data-ability={ab.key} data-allowed={yes ? 'yes' : 'no'}>
                <span className="flex-1 min-w-0">
                  <span className="block text-[17px] leading-snug" style={{ color: INK }}>{t(ab.label)}</span>
                  {roleView === 'MEMBER' && ab.memberSetting && <span className="block text-[15px] leading-snug" style={{ color: INK_SOFT }}>{t('Set in Permissions')}</span>}
                </span>
                <span className="shrink-0 inline-flex items-center gap-1.5 text-[16px] font-semibold" style={{ color: yes ? INK : INK_SOFT }}>
                  <LdIcon name={yes ? 'check' : 'x'} size={18} strokeWidth={2.2} />{yes ? t('Yes') : t('No')}
                </span>
              </li>
            );
          })}
        </ul>
        <LdNote>{t('The owner can always do everything, including deleting the community. There is one owner.')}</LdNote>
        <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>{t('Roles are fixed: what each one can do cannot be changed.')}</p>
      </section>
      {isAdmin && (
        <form className={`${card} px-4 py-4 flex flex-col gap-3`} onSubmit={(e) => { e.preventDefault(); if (validAdd) call('POST', { walletAddress: add.trim() }, 'add', 'The member was not added. Try again.', 'Added.').then(() => setAdd('')); }}>
          <label htmlFor="manage-add-member" className="text-[18px] font-semibold" style={{ color: INK }}>{t("Add a member by wallet address")}</label>
          <p className="text-[16px] leading-snug -mt-1" style={{ color: INK_SOFT }}>{t(mls ? 'They join as a member and can read new posts as soon as the encrypted channel adds them (your app does it now).' : 'They join as a member.')}</p>
          <input id="manage-add-member" value={add} onChange={(e) => setAdd(e.target.value)} placeholder="0x…" className={input} style={{ color: INK }} autoComplete="off" spellCheck={false} />
          <div className="flex justify-end">
            <button type="submit" disabled={!validAdd || busy === 'add'} className={primary}>{t("Add")}</button>
          </div>
        </form>
      )}
    </>
  );
}

/** Design 122: under a request, verified or not (in words) and when they asked. */
function RequestFacts({ address, at }: { address: string; at?: string | number }) {
  const t = useT();
  const { verified } = useVerifiedName(address);
  const d = at ? new Date(at) : null;
  const when = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString([], { day: 'numeric', month: 'short' }) : '';
  return (
    <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>
      {verified ? t('Verified person') : t('Not verified')}
      {when ? ` · ${t('asked on {date}', { date: when })}` : ''}
      <span className="tabular-nums"> · {short(address)}</span>
    </p>
  );
}

// ─── Invite ──────────────────────────────────────────────────────────────────

/** Saves an invite QR as a PNG: the same code as on screen (drawBrandedQr), with the community's name. */
async function downloadInviteQr(link: string, communityName: string, code: string): Promise<void> {
  const W = 1080, Q = 880, pad = (W - Q) / 2, H = Q + pad * 2 + 120;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff9f2';
  ctx.fillRect(0, 0, W, H);
  const logo = await loadQrLogo();
  drawBrandedQr(ctx, link, pad, pad, Q, logo, 48);
  ctx.fillStyle = '#141900';
  ctx.textAlign = 'center';
  ctx.font = `600 44px ${textFace()}`;
  ctx.fillText(communityName.slice(0, 40), W / 2, Q + pad + 70, W - 2 * pad);
  ctx.fillStyle = '#4b4f3b';
  ctx.font = `400 30px ${textFace()}`;
  ctx.fillText('Ledger Chat', W / 2, Q + pad + 120);
  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('png');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ledgerchat-invite-${code.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 6) || 'link'}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2_000);
}

/** Share sheet on phones; the clipboard everywhere else. */
async function shareLink(link: string, title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text, url: link });
      return 'shared';
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return 'failed';
  }
  try { await navigator.clipboard.writeText(link); return 'copied'; } catch { return 'failed'; }
}

function QrFrame({ value, title }: { value: string; title: string }) {
  return (
    <div className="self-center p-4 rounded-2xl lg-card shadow-[var(--hl-shadow-xs)]">
      <BrandedQr value={value} title={title} className="mx-auto" style={{ width: 216, height: 216 }} />
    </div>
  );
}

function Invite({ joinCode, communityName, base, f, headers, isAdmin, requireApproval, onReviewRequests, canReset, onReset }: {
  joinCode?: string | null;
  communityName: string;
  base: string;
  f: typeof fetch;
  headers: Record<string, string>;
  isAdmin: boolean;
  requireApproval: boolean;
  onReviewRequests: () => void;
  canReset?: boolean;
  onReset?: () => Promise<void>;
}) {
  const t = useT();
  const link = communityInviteUrl(joinCode);
  const [copied, setCopied] = useState<'' | 'yes' | 'no' | 'code'>('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(0);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setCopied(''); }, [link]);
  useEffect(() => {
    if (!isAdmin || !requireApproval) return;
    let live = true;
    f(`${base}/members`, { headers, credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d && Array.isArray(d.requests)) setPending(d.requests.length); })
      .catch(() => { /* the count is a hint; Members shows the list */ });
    return () => { live = false; };
  }, [isAdmin, requireApproval, base, f, headers]);

  if (!link) return <p className={`${card} px-4 py-3 text-[18px]`} style={{ color: INK }}>{t("This community has no invite link yet.")}</p>;
  const code = String(joinCode || '');
  const share = async () => {
    const r = await shareLink(link, communityName, t('Join {name} on Ledger Chat', { name: communityName }));
    if (r === 'copied') setCopied('yes');
    if (r === 'failed') setCopied('no');
  };
  const save = async () => {
    setSaving(true);
    try { await downloadInviteQr(link, communityName, code); }
    catch { toast.error(t('The QR image could not be made on this device.')); }
    finally { setSaving(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className={`${card} px-4 py-5 flex flex-col gap-4`}>
        <h2 className="text-[22px] font-display font-normal leading-[1.06] tracking-[-0.045em]" style={{ color: INK }}>{t('Invite people to {name}', { name: communityName })}</h2>
        <QrFrame value={link} title={t("Invite QR code")} />
        <div className="flex flex-col gap-1.5">
          <span className="text-[14px]" style={{ color: INK_SOFT }}>{t('Invite link')}</span>
          <p
            className="rounded-2xl lg-recessed px-4 py-3 font-mono text-[16px] break-all select-all cursor-text"
            style={{ color: INK }}
            data-testid="invite-link"
            onClick={(e) => { const r = document.createRange(); r.selectNodeContents(e.currentTarget); const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(r); }}
          >
            {link}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={primary} onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied('yes'), () => setCopied('no'))}>
            {t("Copy the link")}
          </button>
          <button type="button" className={secondary} style={{ color: INK }} onClick={share}>
            <Share2 size={18} aria-hidden="true" />{t('Share')}
          </button>
          <button type="button" className={secondary} style={{ color: INK }} disabled={saving} onClick={save}>
            <Download size={18} aria-hidden="true" />{saving ? t('Preparing…') : t('Download QR')}
          </button>
        </div>
        {copied === 'yes' && <span role="status" className="text-[18px]" style={{ color: INK }}>{t("Copied.")}</span>}
        {copied === 'code' && <span role="status" className="text-[18px]" style={{ color: INK }}>{t("Code copied.")}</span>}
        {copied === 'no' && <span role="alert" className="text-[18px]" style={{ color: DANGER }}>{t("Not copied. Select the link and copy it.")}</span>}
        {code && code.length <= 24 && (
          <div className="flex flex-wrap items-center gap-3 border-t border-black/[0.06] pt-3">
            <div className="flex-1 min-w-0">
              <p className="text-[14px]" style={{ color: INK_SOFT }}>{t('Invite code')}</p>
              <p className="font-mono text-[20px] font-semibold tracking-[0.06em] tabular-nums break-all" style={{ color: INK }}>{code}</p>
            </div>
            <button type="button" className={secondary} style={{ color: INK }} onClick={() => navigator.clipboard?.writeText(code).then(() => setCopied('code'), () => setCopied('no'))}>
              {t('Copy code')}
            </button>
          </div>
        )}
        <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>
          {requireApproval
            ? t('People who open this link ask to join. An admin approves them in Members before they see anything.')
            : t('People who open this link join right away.')}
        </p>
        {isAdmin && requireApproval && pending > 0 && (
          <button type="button" onClick={onReviewRequests} className="self-start rounded-full lg-pill px-4 min-h-[48px] text-[17px] font-semibold" style={{ color: INK }}>
            {pending === 1 ? t('1 request to join · Review in Members') : t('{count} requests to join · Review in Members', { count: pending })}
          </button>
        )}
        {canReset && onReset && (
          <div className="border-t border-black/[0.06] pt-3 flex flex-col gap-2">
            {!confirmReset ? (
              <button type="button" className={`${btn} lg-pill rounded-full px-4 self-start`} style={{ color: DANGER }} onClick={() => setConfirmReset(true)} data-testid="invite-reset">
                {t("Reset the link")}
              </button>
            ) : (
              <>
                <p className="text-[16px] leading-snug" style={{ color: INK }}>{t("Anyone with the old link will not be able to join with it. People already in stay.")}</p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" disabled={busy} className={primary} onClick={async () => { setBusy(true); try { await onReset(); } finally { setBusy(false); setConfirmReset(false); } }}>
                    {busy ? t("Resetting…") : t("Reset now")}
                  </button>
                  <button type="button" className={`${btn} lg-pill rounded-full px-4`} style={{ color: INK }} onClick={() => setConfirmReset(false)}>{t("Cancel")}</button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      {isAdmin && <PersonalInvite base={base} f={f} headers={headers} communityName={communityName} />}
    </div>
  );
}

/** A signed invite for one person: a role, an expiry, optionally one use (POST /api/chat/communities/[id]/invite). */
function PersonalInvite({ base, f, headers, communityName }: { base: string; f: typeof fetch; headers: Record<string, string>; communityName: string }) {
  const t = useT();
  const [role, setRole] = useState<'MEMBER' | 'MODERATOR'>('MEMBER');
  const [hours, setHours] = useState(24);
  const [singleUse, setSingleUse] = useState(true);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ url: string; expiresAt: string | null; role: string; singleUse: boolean } | null>(null);
  const [error, setError] = useState('');
  const make = async () => {
    setBusy(true); setError('');
    try {
      const res = await f(`${base}/invite`, { method: 'POST', headers, credentials: 'include', body: JSON.stringify({ role, durationHours: hours, singleUse }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || typeof d?.inviteUrl !== 'string') { setError(t('The invite was not created. Try again.')); return; }
      setMade({ url: d.inviteUrl, expiresAt: d.expiresAt ?? null, role: d.role ?? role, singleUse: !!d.singleUse });
    } catch {
      setError(t('This device could not reach the server. Check your connection and try again.'));
    } finally {
      setBusy(false);
    }
  };
  const pill = (on: boolean) => `min-h-[44px] px-4 rounded-full text-[16px] font-semibold ${on ? 'bg-[#141900] lg-ink text-white' : 'lg-pill text-[#141900]'}`;
  return (
    <details className={`${card} px-4 py-4`}>
      <summary className="cursor-pointer min-h-[44px] flex items-center text-[18px] font-semibold" style={{ color: INK }}>{t('Personal invite')}</summary>
      <div className="mt-3 flex flex-col gap-4">
        <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>
          {t('A signed link for one person, with a role and an expiry. It lets them in directly, without waiting for approval.')}
        </p>
        <div className="flex flex-col gap-2">
          <span className="text-[15px] font-semibold" style={{ color: INK }}>{t('Role')}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={role === 'MEMBER'} className={pill(role === 'MEMBER')} onClick={() => setRole('MEMBER')}>{t('Member')}</button>
            <button type="button" aria-pressed={role === 'MODERATOR'} className={pill(role === 'MODERATOR')} onClick={() => setRole('MODERATOR')}>{t('Moderator')}</button>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[15px] font-semibold" style={{ color: INK }}>{t('Valid for')}</span>
          <div className="flex flex-wrap gap-2">
            {[[24, '24 hours'], [168, '7 days'], [720, '30 days']].map(([h, l]) => (
              <button key={h} type="button" aria-pressed={hours === h} className={pill(hours === h)} onClick={() => setHours(h as number)}>{t(l as string)}</button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-3 min-h-[44px] text-[17px]" style={{ color: INK }}>
          <input type="checkbox" checked={singleUse} onChange={(e) => setSingleUse(e.target.checked)} className="w-5 h-5 accent-[#141900]" />
          {t('Single use')}
        </label>
        {error && <p role="alert" className="text-[16px]" style={{ color: DANGER }}>{error}</p>}
        <button type="button" className={`${primary} self-start`} disabled={busy} onClick={make}>{busy ? t('Creating…') : t('Create personal invite')}</button>
        {made && (
          <div className="flex flex-col gap-3 border-t border-black/[0.06] pt-4">
            <QrFrame value={made.url} title={t("Invite QR code")} />
            <p className="rounded-2xl lg-recessed px-4 py-3 font-mono text-[15px] break-all select-all" style={{ color: INK }}>{made.url}</p>
            <p className="text-[15px]" style={{ color: INK_SOFT }}>
              {t(made.role === 'MODERATOR' ? 'Moderator' : 'Member')}
              {made.singleUse ? ` · ${t('Single use')}` : ''}
              {made.expiresAt ? ` · ${t('Valid until {date}', { date: new Date(made.expiresAt).toLocaleString() })}` : ''}
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className={primary} onClick={() => navigator.clipboard?.writeText(made.url).then(() => toast.success(t('Copied.')), () => toast.error(t('Not copied. Select the link and copy it.')))}>{t('Copy the link')}</button>
              <button type="button" className={secondary} style={{ color: INK }} onClick={async () => { const r = await shareLink(made.url, communityName, t('Join {name} on Ledger Chat', { name: communityName })); if (r === 'copied') toast.success(t('Copied.')); }}>
                <Share2 size={18} aria-hidden="true" />{t('Share')}
              </button>
            </div>
          </div>
        )}
      </div>
    </details>
  );
}

// ─── Name and description ────────────────────────────────────────────────────

function Profile({ community, onSave }: { community: any; onSave: (name: string, description: string) => Promise<void> }) {
  const t = useT();
  const [n, setN] = useState(community?.name || '');
  const [d, setD] = useState(community?.description || '');
  const [busy, setBusy] = useState(false);
  return (
    <form className={`${card} px-4 py-4 flex flex-col gap-3`} onSubmit={async (e) => { e.preventDefault(); if (!n.trim()) return; setBusy(true); await onSave(n.trim(), d.trim()); setBusy(false); }}>
      <label htmlFor="manage-name" className="text-[18px] font-semibold" style={{ color: INK }}>{t("Name")}</label>
      <input id="manage-name" value={n} onChange={(e) => setN(e.target.value)} maxLength={60} className={input} style={{ color: INK }} />
      <label htmlFor="manage-description" className="text-[18px] font-semibold" style={{ color: INK }}>{t("Description")}</label>
      <textarea id="manage-description" value={d} onChange={(e) => setD(e.target.value)} maxLength={280} rows={3} className={`${input} resize-none`} style={{ color: INK }} />
      <div className="flex justify-end">
        <button type="submit" disabled={!n.trim() || busy} className={primary}>{t("Save")}</button>
      </div>
    </form>
  );
}

// ─── Channels ────────────────────────────────────────────────────────────────

/** Channel names: 2–32 characters, lowercase letters, digits and hyphens, starting with a letter or digit. */
export const CHANNEL_NAME = /^[a-z0-9][a-z0-9-]{1,31}$/;

/** What a person typed, as the channel name it becomes (spaces → hyphens, other characters dropped). */
export function channelSlug(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').slice(0, 32);
}

/** Why a channel name cannot be used, or null when it can. */
export function channelNameProblem(slug: string, existing: readonly string[]): string | null {
  if (!slug) return null;
  if (!CHANNEL_NAME.test(slug)) return 'Use 2 to 32 lowercase letters, digits or hyphens, starting with a letter or digit.';
  if (existing.some((e) => String(e).toLowerCase() === slug)) return 'A channel with this name already exists.';
  return null;
}

/** One channel's encrypted group against the server's member list: "X / Y members", with a repair button. */
function ChannelSync({ groupId, community, xmtpClient, me, onReplaced }: { groupId: string; community: any; xmtpClient: any; me: string; onReplaced: () => Promise<unknown> }) {
  const t = useT();
  const expected = useMemo(() => serverMembers(community).length, [community]);
  const [inGroup, setInGroup] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // The group answers, but the owner of the community does not run it: nobody can come in or go out (lib/communities/own-channel.ts).
  const [apart, setApart] = useState(false);
  const count = useCallback(async () => {
    const list = await groupMemberAddresses(xmtpClient, groupId).catch(() => null);
    setInGroup(list ? list.length : null);
  }, [xmtpClient, groupId]);
  useEffect(() => { void count(); }, [count]);
  const isAdmin = useMemo(() => {
    const m = String(me || '').toLowerCase();
    if (String(community?.ownerAddress || '').toLowerCase() === m) return true;
    return (community?.members ?? []).some((x: any) => String(x?.walletAddress || '').toLowerCase() === m && x?.role === 'ADMIN');
  }, [community, me]);
  // Restore channel: members, every member's new devices, pending commits, and a history capsule
  // for whoever joined recently (lib/communities/mls.ts restoreChannel). Always available, because a
  // member's new phone is missing even when the member count looks complete.
  const sync = async () => {
    setBusy(true);
    try {
      const r = await restoreChannel(xmtpClient, groupId, community, me, isAdmin);
      await count();
      setApart(r.apart === true);
      if (r.reachable === false) {
        if (!r.apart) toast.error(t('The encrypted group could not be updated now. It is retried when the community opens.'));
        return;
      }
      toast.success(r.added || r.removed
        ? t('Encrypted group updated: {added} added, {removed} removed.', { added: r.added, removed: r.removed })
        : t('Channel restored. Every member and device that can be reached has access.'));
    } catch {
      toast.error(t('The encrypted group could not be updated now. It is retried when the community opens.'));
    } finally {
      setBusy(false);
    }
  };
  const replace = async () => {
    setBusy(true);
    try {
      const made = await restoreChannelGroup({ client: xmtpClient, communityId: String(community?.id ?? ''), oldGroupId: groupId, me, headers: {}, replace: true });
      if (!made.ok) { toast.error(t(made.error)); return; } // its own sentences, or one of the server's that a person can read
      if (!made.restored && made.groupId === groupId) { toast.error(t('The encrypted group could not be updated now. It is retried when the community opens.')); return; }
      setApart(false);
      if (made.restored) toast.success(t('The channel was restored. Every member can post again.'));
      await onReplaced();
    } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[15px] tabular-nums" style={{ color: INK_SOFT }} role="status">
        {inGroup === null ? t('Checking the encrypted group…') : t('{inGroup} / {expected} members in the encrypted group', { inGroup, expected })}
      </span>
      {inGroup !== null && (
        <button type="button" disabled={busy} data-testid="restore-channel" className={`${btn} lg-pill min-h-[44px] text-[16px]`} style={{ color: INK }} onClick={sync}>
          {busy ? t('Restoring…') : inGroup < expected ? t('Sync members') : t('Restore channel')}
        </button>
      )}
      {apart && isAdmin && (
        <div className="basis-full" data-testid="channel-apart">
          <p className="text-[15px] leading-snug" style={{ color: INK_SOFT }}>{t('You can recreate this channel: every member is added to a new encrypted channel at once. Posts of the old one stay on the devices that still have it.')}</p>
          <button type="button" disabled={busy} className={`${btn} lg-pill mt-2 min-h-[44px] text-[16px]`} style={{ color: INK }} onClick={() => { void replace(); }}>
            {busy ? t('Recreating…') : t('Recreate the encrypted channel')}
          </button>
        </div>
      )}
    </div>
  );
}

function Channels({ channels, mls, community, xmtpClient, me, onOpen, onAdd, onDelete, onReplaced }: {
  onReplaced: () => Promise<unknown>;
  channels: any[];
  mls: boolean;
  community: any;
  xmtpClient?: any;
  me: string;
  onOpen?: (channelId: string) => void;
  onAdd: (name: string, step: (n: 1 | 2) => void) => Promise<boolean>;
  onDelete: (id: string, name: string) => Promise<void>;
}) {
  const t = useT();
  const [n, setN] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [confirm, setConfirm] = useState<string | null>(null);
  const slug = channelSlug(n);
  const problem = channelNameProblem(slug, channels.map((c) => String(c.name)));
  const stepText = step === 1
    ? t('1/2 Creating the encrypted group and inviting every member…')
    : step === 2 ? t(mls ? '2/2 Saving the channel…' : 'Saving the channel…') : '';
  return (
    <>
      <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>
        {t(mls ? 'Each channel is its own end-to-end encrypted group with every member. The first channel carries the community’s main posts and cannot be deleted.' : 'The first channel carries the community’s main posts and cannot be deleted.')}
      </p>
      <ul className={`${card} divide-y divide-black/[0.06]`}>
        {channels.map((c, i) => (
          <li key={c.id} className="px-4 py-3 flex flex-col gap-2 min-h-[56px]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex-1 min-w-0 flex items-center gap-2 text-[18px] font-semibold" style={{ color: INK }}>
                {c.xmtpGroupId && <Lock size={17} strokeWidth={2} aria-label={t('End-to-end encrypted')} />}
                <span className="truncate">#{c.name}</span>
                {i === 0 && <span className="shrink-0 rounded-full lg-recessed px-2.5 py-0.5 text-[14px] font-medium" style={{ color: INK_SOFT }}>{t('Main')}</span>}
                {typeof c.memberCount === 'number' && <span className="shrink-0 text-[15px] font-normal tabular-nums" style={{ color: INK_SOFT }}>{c.memberCount}</span>}
              </span>
              {onOpen && (!mls || c.xmtpGroupId) && (
                <button type="button" className={secondary} style={{ color: INK }} onClick={() => onOpen(c.id)}>{t('Open')}</button>
              )}
              {i > 0 && confirm !== c.id && (
                <button type="button" className={secondary} style={{ color: DANGER, borderColor: DANGER }} onClick={() => setConfirm(c.id)}>{t("Delete")}</button>
              )}
            </div>
            {mls && xmtpClient && c.xmtpGroupId && <ChannelSync groupId={c.xmtpGroupId} community={community} xmtpClient={xmtpClient} me={me} onReplaced={onReplaced} />}
            {confirm === c.id && (
              <div className="flex flex-col gap-2">
                <p className="text-[16px] leading-snug" style={{ color: INK }}>{t(mls ? 'Delete {name}? It disappears from the community for everyone. Posts already sent stay on the devices that received them.' : 'Delete {name}? Its posts are deleted for everyone.', { name: c.name })}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy} className={dangerBtn} onClick={async () => { setBusy(true); await onDelete(c.id, c.name); setBusy(false); setConfirm(null); }}>{t('Delete for everyone')}</button>
                  <button type="button" className={secondary} style={{ color: INK }} onClick={() => setConfirm(null)}>{t('Cancel')}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      <form
        className={`${card} px-4 py-4 flex flex-col gap-3`}
        aria-busy={busy}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!slug || problem || busy) return;
          setBusy(true);
          try { if (await onAdd(slug, setStep)) setN(''); } finally { setBusy(false); setStep(0); }
        }}
      >
        {/* Design 130 (16 Dec 2026): a new channel has a title, the community it goes into, and its name.
            The board's "what it is for" and "who writes" are not here: no screen shows a channel's
            description and channels have no posting permission of their own. */}
        <div data-testid="new-channel">
          <h2 className="ld-title">{t('New channel')}</h2>
          {community?.name ? <p className="ld-small">{String(community.name)}</p> : null}
        </div>
        <label htmlFor="manage-channel" className="ld-meta font-semibold" style={{ color: INK }}>{t('Name')}</label>
        <input
          id="manage-channel"
          value={n}
          disabled={busy}
          onChange={(e) => setN(e.target.value)}
          placeholder={t("announcements")}
          maxLength={40}
          aria-invalid={!!problem}
          aria-describedby="manage-channel-help"
          className={input}
          style={{ color: INK }}
        />
        <p id="manage-channel-help" className="text-[16px] leading-snug" style={{ color: problem ? DANGER : INK_SOFT }} role={problem ? 'alert' : undefined}>
          {problem ? t(problem) : slug ? t('Will appear as #{slug}', { slug }) : t('2 to 32 lowercase letters, digits or hyphens.')}
        </p>
        {busy && stepText && (
          // A still line with an icon, never a bar in a loop (NORMA §7).
          <div role="status" aria-live="polite"><LdNote icon="clock">{stepText}</LdNote></div>
        )}
        <div className="flex justify-end">
          <button type="submit" disabled={!slug || !!problem || busy} className={primary}>{busy ? t('Creating…') : t('Create the channel')}</button>
        </div>
      </form>
    </>
  );
}

// ─── Permissions, moderation and slow mode ───────────────────────────────────

function Switches({ items, values, slow, mls, onChange }: {
  items: SettingInfo[]; values: Record<string, any>; slow: boolean; mls: boolean; onChange: (changes: Record<string, boolean | number>) => Promise<void>;
}) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, changes: Record<string, boolean | number>) => { setBusy(key); await onChange(changes); setBusy(null); };
  return (
    <>
      <ul className={`${card} divide-y divide-black/[0.06]`}>
        {items.map(({ key, label, help }) => {
          const on = values[key] === true;
          return (
            <li key={key}>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-describedby={`help-${key}`}
                disabled={busy === key}
                onClick={() => run(key, { [key]: !on })}
                className="w-full min-h-[56px] px-4 py-3 flex items-center gap-3 text-left text-[18px] hover:bg-black/[0.03] focus:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#141900]/25"
                style={{ color: INK }}
              >
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold">{t(label)}</span>
                  <span id={`help-${key}`} className="block text-[15px] leading-snug mt-0.5" style={{ color: INK_SOFT }}>{t(help)}</span>
                </span>
                <span className={`min-w-[64px] text-center rounded-full px-3 py-1 text-[16px] font-semibold shrink-0 ${on ? 'bg-[#141900] lg-ink text-white' : 'lg-recessed text-[#141900]'}`}>{busy === key ? '…' : on ? t("On") : t("Off")}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {slow && (
        <fieldset className={`${card} px-4 py-4`}>
          <legend className="px-1 text-[18px] font-semibold" style={{ color: INK }}>{t("Slow mode")}</legend>
          <p className="text-[16px] mb-3" style={{ color: INK_SOFT }}>{t(SLOW_MODE_HELP)}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label={t("Slow mode")}>
            {SLOW_MODE_OPTIONS.map(([v, l]) => {
              const on = (values.slowModeSeconds ?? 0) === v;
              return (
                <button key={v} type="button" role="radio" aria-checked={on} disabled={busy === 'slow'} onClick={() => run('slow', { slowModeSeconds: v })}
                  className={`${btn} rounded-full ${on ? 'bg-[#141900] lg-ink text-white' : 'lg-pill text-[#141900]'}`}>
                  {t(l)}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>
        {t(mls ? ENFORCEMENT_NOTE_MLS : 'These rules apply to new posts in this community.')}
      </p>
    </>
  );
}

// ─── Privacy and discovery ───────────────────────────────────────────────────

function Privacy({ isPrivate, mls, open, onChange }: { isPrivate: boolean; mls: boolean; open: boolean; onChange: (priv: boolean) => Promise<void> }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  // An open community stays public: its posts could already be read (lib/communities/open.ts).
  if (open) return (
    <div className={`${card} px-4 py-4 flex flex-col gap-2`} data-testid="manage-privacy-open">
      <p className="text-[18px] font-semibold" style={{ color: INK }}>{t('Public')}</p>
      <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>{t(OPEN_VISIBILITY_SENTENCE)}</p>
      <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>{t(OPEN_STAYS_OPEN)}</p>
    </div>
  );
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">{t("Who can join")}</legend>
      {([
        [true, 'Private', 'Not listed in Discover. Only people with your invite link or a personal invite can join.'],
        [false, 'Public', 'Listed in Discover with its name and description. Anyone can join and read new posts.'],
      ] as const).map(([priv, label, text]) => (
        <button key={label} type="button" role="radio" aria-checked={isPrivate === priv} disabled={busy}
          onClick={async () => { if (isPrivate === priv) return; setBusy(true); await onChange(priv); setBusy(false); }}
          className={`${card} min-h-[56px] px-4 py-3 flex items-center gap-3 text-left ${isPrivate === priv ? 'ring-2 ring-[#141900]' : 'hover:bg-black/[0.03]'}`}>
          <span className="flex-1 min-w-0">
            <span className="block text-[18px] font-semibold" style={{ color: INK }}>{t(label)}</span>
            <span className="block text-[16px]" style={{ color: INK_SOFT }}>{t(text)}</span>
          </span>
          <span className="text-[16px] font-semibold shrink-0" style={{ color: INK }}>{isPrivate === priv ? t("Selected") : t("Choose")}</span>
        </button>
      ))}
      <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>
        {t(mls
          ? 'Either way, posts are end-to-end encrypted: only members can read them and our server never stores them. Our server knows the name, the description and who is a member.'
          : 'Either way, posts are stored on our server and people in the community can read them.')}
      </p>
      <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>{t('To control who gets in one by one, turn on “Approve new members before they join” in Moderation.')}</p>
    </fieldset>
  );
}

// ─── Leave and Delete ────────────────────────────────────────────────────────

function Confirm({ text, action, typeToConfirm, onConfirm, onCancel }: {
  text: string; action: string; typeToConfirm?: string; onConfirm: () => Promise<void>; onCancel: () => void;
}) {
  const t = useT();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = !typeToConfirm || typed.trim() === typeToConfirm.trim();
  return (
    <div className={`${card} px-4 py-4 flex flex-col gap-3`}>
      <p className="text-[18px] leading-snug" style={{ color: INK }}>{text}</p>
      {typeToConfirm && (
        <>
          <label htmlFor="manage-confirm" className="text-[18px] font-semibold" style={{ color: INK }}>{t("Type the name to confirm: {typeToConfirm}", { typeToConfirm })}</label>
          <input id="manage-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} className={input} style={{ color: INK }} autoComplete="off" />
        </>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className={secondary} style={{ color: INK }}>{t("Cancel")}</button>
        <button type="button" disabled={!ready || busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false); }} className={dangerBtn}>{action}</button>
      </div>
    </div>
  );
}
