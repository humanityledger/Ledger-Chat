'use client';

/**
 * components/communities/CommunityReader.tsx
 *
 * The screen a person sees when they open one community: read the posts and
 * write one. One job, and Send is its only action. Managing everything else (pinned
 * posts, members, channels, invite, settings, analytics,
 * leaving) is behind one control, "Manage" (components/communities/CommunityManage.tsx),
 * a list of rows in this same style. A post sent here is stored unpinned.
 *
 * Reading, as in Telegram (4 Dec 2026, lib/communities/daily.ts): the pinned posts show in a bar
 * above the posts (tap: go to it, then the next); @ in the composer lists members and mentions them
 * by wallet; posts that mention you are marked and an @ button walks through the unread ones; a
 * quoted reply or a search result jumps to the post and flashes it; on a computer Enter sends.
 *
 * Two sources. By default posts are read from and written to
 * /api/chat/communities/:id/posts and the server can read every post; the screen says so in one
 * plain sentence and never calls these posts end-to-end encrypted. A community the operator has
 * flagged `communityMls` keeps its posts in an XMTP MLS group (lib/communities/mls.ts): they are
 * read and sent through the person's XMTP client, the server never receives them, and an admin's
 * client keeps the group's members equal to the server's list.
 *
 * A legacy community (made before 24 November 2026, posts stored by our server) is read-only
 * (lib/communities/legacy.ts): the old posts stay readable, the composer is replaced by a notice
 * that says why, and an owner or admin can re-create it end-to-end encrypted. Once re-created, every
 * member sees a button to join the new one; nobody is added for them and old posts are not copied.
 *
 * Built for people who do not want a guide: text at least 18px, labels in
 * ordinary words, text contrast at least 7:1 on its background, tap targets at
 * least 48px. No hashes, contract addresses or protocol names on this screen.
 *
 * Every post says who wrote it: the name the person saved for that wallet, else the author's
 * Ledger Chat name, else the shortened wallet. A name is always followed by the shortened wallet,
 * so two members with the same name are told apart. Right click (long press on a phone) on a post
 * opens its actions: copy the text, copy the wallet, write to the author privately, pin.
 * Private payments, agreements and invoices are never posted here.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ModerationBanner } from './ModerationBanner';
import { isControlContent, isControlMessage as isXmtpControlMessage } from '@/lib/xmtp/message-kind';
import { toast } from 'sonner';
import { ArrowDown, AtSign, BarChart3, BookOpen, Copy, CornerUpRight, Forward, Images, MessageCircle, Mic, Paperclip, Pin, Search, SmilePlus, Square, Trash2, Users, Wallet, X, Settings2 } from 'lucide-react';
import { QUICK_REACTIONS, encodeReaction, encodeReply, encodeUnreact, plainSnippet, searchPosts, tallyReactions, unwrap } from '@/lib/communities/interactions';
import { recordTiming } from '@/lib/perf/client-timings';
import { CommunityMediaSheet } from '@/components/communities/CommunityMediaSheet';
import { MemberSheet, MembersPanel, useCommunityMembers } from '@/components/communities/MemberSheet';
import { ChannelColumn, StaffColumn } from '@/components/communities/CommunityColumns';
import { PostBody, PollComposer } from '@/components/communities/PostBody';
import { isControlMessage, type IndexInput } from '@/lib/communities/media-index';
import { ContextMenu, useContextMenuTrigger, type MenuAt, type MenuItem } from '@/components/chat/ui/ContextMenu';
import { tintFor, initials } from '@/components/chat/ui/kit';
import { addMissingMembers, mlsGroupOf, postToGroup, readGroupPosts, syncAllCommunityChannels, syncGroupMembers, type CommunityLike } from '@/lib/communities/mls';
import { createCommunityGroup, requestHistory, restoreChannelGroup, sendHistoryCapsule } from '@/lib/communities/mls';
import { markWaitingHere } from '@/lib/communities/waiting-here';
import { absorbHistory } from '@/lib/communities/mls-history-backfill';
import { checkPost, effectivePermissions, formatWait, slowModeLeft, encodePin, isPrivileged, mayPinFor, pinnedIds, rankIn, spamIds, type CommunityPermissions, type PostKind, type Rank } from '@/lib/communities/settings';
import { followSuccessor, recreateOnMls } from '@/lib/communities/recreate';
import { resolveInboxIdToAddress, streamGroupCreations } from '@/lib/xmtp/client';
import { reportSyncCode } from '@/lib/sync/telemetry-report';
import { syncBucket } from '@/lib/sync/telemetry-codes';
import { isOpenCommunity, OPEN_VISIBILITY_SENTENCE } from '@/lib/communities/open';
import { userEvents } from '@/lib/events/client';
import { checkChannelAccess } from '@/lib/communities/access-check';
import { alreadySent, loadQueuedPosts, saveQueuedPosts } from '@/lib/communities/queued-posts';
import { askFailureOf, joinAnswer, joinStatus, JOIN_HINT_MS, type AnswerReport, type AskFailure } from '@/lib/communities/join-status';
import { GROUP_NOT_REACHABLE, resolveGroupForClient } from '@/lib/xmtp/groups';
import { MOVED_EVENT, movedView } from '@/lib/xmtp/settle';
import { useT } from '@/lib/i18n/client';
import { knownWords, serverWords } from '@/lib/i18n/server-words';
import { channelKey, firstUnreadId, isNearBottom, loadDraft, newestTime, onNewPosts, readLastRead, saveDraft, writeLastRead } from '@/lib/communities/reading';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { AVATAR_RADIUS, UserAvatar, isWalletAddress } from '@/components/chat/UserAvatar';
import { encodeMentions, insertMention, mentionQuery, mentionsMe, pinnedPosts, rankMembers, serverPinnedIds, unreadMentionIds, type MentionCandidate } from '@/lib/communities/daily';
import { ScrollRow } from '@/components/shared/ScrollRow';

export const VISIBILITY_SENTENCE = 'People in this community can read what you write here. It is not a private conversation.';
/** For a community whose posts live in an XMTP MLS group (lib/communities/mls.ts). */
/** For a read-only legacy community (lib/communities/legacy.ts): nothing new is written here. */
export const LEGACY_VISIBILITY_SENTENCE = 'Our server can read the posts in this community. That is why it no longer takes new ones.';
export const MLS_VISIBILITY_SENTENCE = 'Only members can read what you write here. Posts are end-to-end encrypted and our server does not store them. Who is a member is still known to our server.';

/** Text colours on white used here, with their contrast ratio. All are at least 7:1. */
const INK = '#141900'; // 17.9:1
const INK_SOFT = '#4b4f3b'; // 10.4:1
const DANGER = '#a82e25'; // 8.0:1

export interface ReaderPost {
  id: string;
  authorAddress?: string;
  /** The author's Ledger Chat name, from the server (null when they never set one). */
  authorName?: string | null;
  title?: string | null;
  content?: string | null;
  contentHtml?: string | null;
  createdAt?: string | number;
  /** Restored from another member's history capsule (sent before this device joined). */
  relayed?: boolean;
  /** Server-mode communities: when an owner, admin or allowed member pinned it. */
  pinnedAt?: string | null;
}

// 'queued': written while this device was still joining the encrypted channel; sent when it joins.
/** Waiting for the channel: poll every 3 s for a minute, then 8 s; explain after 45 s; report after 2 min. */
export const JOIN_POLL_FAST_MS = 3_000;
export const JOIN_POLL_SLOW_MS = 8_000;
export { JOIN_HINT_MS };
export const JOIN_STUCK_MS = 120_000;
/** The longest "Loading the posts…" stays without posts: then it says so, with a button to try again. */
export const OPEN_LIMIT_MS = 30_000;
/** How long posts wait for their authors' addresses before they show without a name. */
const NAMES_WAIT_MS = 1_500;
/** An address lookup without an answer after this long is dropped, and the next read asks again. */
const NAME_LIMIT_MS = 20_000;

/** What `p` gives, or `other` when it fails or takes longer than `ms`. */
function within<T>(p: Promise<T>, ms: number, other: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p.catch(() => other),
    new Promise<T>((resolve) => { timer = setTimeout(() => resolve(other), ms); }),
  ]).finally(() => { if (timer) clearTimeout(timer); });
}

type Shown = ReaderPost & { state?: 'sending' | 'failed' | 'queued'; error?: string; unreachable?: boolean };

export interface CommunityReaderProps {
  /** Opens a private conversation and its Pay sheet (the member profile's "Pay"). */
  onPay?: (address: string) => void;
  /** Forwards a post's content to another chat (the chat's own forward picker). */
  onForward?: (content: string) => void;
  communityId: string;
  myAddress: string;
  /** Name for a wallet address, if the person saved one. Otherwise "A member". */
  nameFor?: (address: string) => string | undefined;
  onBack: () => void;
  onManage: () => void;
  /** Opens a private conversation with a wallet (the post menu's "Message privately"). */
  onMessage?: (address: string) => void;
  /** Injected in tests; the browser's fetch otherwise. */
  fetchImpl?: typeof fetch;
  /** The signed-in XMTP client; needed only for a community whose posts live in an MLS group. */
  xmtpClient?: any;
  /** Opens another community (the encrypted re-creation of a read-only one). */
  onOpenCommunity?: (id: string) => void;
  /** Channel to open first (Manage → Channels → Open). Falls back to the main channel when unknown. */
  initialChannelId?: string | null;
}

/** A channel as the reading screen shows it: the server's metadata, never its posts. */
export interface ReaderChannel {
  id: string;
  name: string;
  xmtpGroupId: string | null;
}

/**
 * The channels a reader can open. In an encrypted community only channels whose MLS group exists
 * are listed (a channel still being created has nowhere to read from or post to).
 */
export function readerChannels(c: { channels?: unknown } | null | undefined, mls: boolean): ReaderChannel[] {
  const raw = Array.isArray(c?.channels) ? (c!.channels as Array<Record<string, unknown>>) : [];
  const out: ReaderChannel[] = [];
  for (const ch of raw) {
    const id = typeof ch?.id === 'string' ? ch.id : '';
    if (!id) continue;
    const gid = typeof ch?.xmtpGroupId === 'string' && ch.xmtpGroupId.trim() ? ch.xmtpGroupId.trim() : null;
    if (mls && !gid) continue;
    out.push({ id, name: typeof ch?.name === 'string' && ch.name ? ch.name : 'general', xmtpGroupId: gid });
  }
  return out;
}

/** Which channel is open: the one asked for if it exists, else the current one, else the first. */
export function pickChannel(list: readonly ReaderChannel[], current: string | null, wanted?: string | null): string | null {
  if (current && list.some((c) => c.id === current)) return current;
  if (wanted && list.some((c) => c.id === wanted)) return wanted;
  return list[0]?.id ?? null;
}

/** Why a legacy community no longer takes posts, in one place for the screen and its tests. */
export const READ_ONLY_TITLE = 'This community is read-only';
export const READ_ONLY_SENTENCE = 'It was made before 24 November 2026, when posts were stored on our server, which can read them. It no longer accepts new posts. The old posts stay here as they were: our server can still read them, and they are not moved.';

const DEFAULT_TITLE = /^community post$/i;

/** Plain text of a post. HTML from the rich editor is reduced to its text: nothing from a post is rendered as markup here. */
export function postText(p: ReaderPost): string {
  const raw = (p.content || p.contentHtml || '').toString();
  if (!/[<&]/.test(raw)) return raw.trim();
  const withBreaks = raw.replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6])\s*\/?>/gi, '\n');
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(withBreaks, 'text/html');
    return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  }
  return withBreaks.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
}

/** "Today, 09:14", "Yesterday, 09:14" or "12 December, 09:14", in the reader's language (before 16 Dec 2026 the words were English in every language). */
export function whenLabel(t: string | number | undefined, tr: (key: string, vars?: Record<string, string | number>) => string = (k, v) => k.replace('{time}', String(v?.time ?? ''))): string {
  if (t === undefined) return '';
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return tr('Today, {time}', { time });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return tr('Yesterday, {time}', { time });
  return d.toLocaleDateString([], { day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }) + `, ${time}`;
}

/** A sentence for a refused post, from the server's status. */
export function sendFailure(status: number | null, serverError?: string): string {
  if (status === null) return 'Not sent. This device could not reach the server. Check your connection and try again.';
  // The server knows better why: photos turned off here, too many links. The one about slow mode carries a number that is not kept.
  const known = knownWords(serverError);
  if (known && status !== 401) return known.includes('{') ? 'You are sending messages too fast. Wait a moment.' : known;
  if (status === 403) return 'Not sent. You are not a member of this community yet. Join it first, then write here.';
  if (status === 413) return 'Not sent. This post is too long. Make it shorter and try again.';
  if (status === 410) return 'Not sent. This community does not accept posts on our server.';
  if (status === 401) return 'Not sent. You are signed out. Sign in again, then try again.';
  return 'Not sent. Something went wrong on the server. Try again.';
}

/** 0x1234…abcd: enough to tell two wallets apart at a glance. */
export function shortWallet(a?: string | null): string {
  const s = (a || '').trim();
  return /^0x[0-9a-fA-F]{40}$/.test(s) ? `${s.slice(0, 6)}…${s.slice(-4)}` : s;
}

/** Who wrote a post: your saved name for them, else their Ledger Chat name, else their wallet. */
// The article editor (with KaTeX) loads only when someone writes one.
const ArticleEditor = React.lazy(() => import('@/components/chat/article/ArticleEditor'));

export function authorLabel(p: ReaderPost, me: string, nameFor?: (address: string) => string | undefined): { name: string; wallet: string; mine: boolean } {
  const addr = (p.authorAddress || '').toLowerCase();
  const wallet = shortWallet(addr);
  if (addr && addr === me) return { name: 'You', wallet, mine: true };
  const saved = addr ? nameFor?.(addr)?.trim() : undefined;
  const own = (p.authorName || '').trim();
  const name = saved || own || wallet || 'A member';
  return { name, wallet: name === wallet ? '' : wallet, mine: false };
}

export function CommunityReader({ communityId, myAddress, nameFor, onBack, onManage, onMessage, onPay, onForward, fetchImpl, xmtpClient, onOpenCommunity, initialChannelId }: CommunityReaderProps) {
  const tr = useT();
  // Stable across renders: the loaders below depend on it, and a new function each render would refetch in a loop.
  const f = useMemo<typeof fetch>(() => fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a)), [fetchImpl]);
  const me = myAddress.toLowerCase();
  const headers = useMemo(() => ({ 'x-web3-address': me, 'x-verified-session-address': me }), [me]);

  const [name, setName] = useState('');
  const [members, setMembers] = useState<number | null>(null);
  const [mayPin, setMayPin] = useState(false);
  const [menu, setMenu] = useState<{ at: MenuAt; post: Shown } | null>(null);
  const [posts, setPosts] = useState<Shown[]>([]);
  // A post already on the screen whose writer had to write it again (lib/xmtp/settle.ts): its copy stays, and it goes.
  useEffect(() => {
    const moved = (e: Event) => {
      const { from, to } = (e as CustomEvent<{ from: string; to: string }>).detail;
      setPosts((prev) => (prev.some((p) => p.id === to) && prev.some((p) => p.id === from) ? prev.filter((p) => p.id !== from) : prev));
    };
    window.addEventListener(MOVED_EVENT, moved);
    return () => window.removeEventListener(MOVED_EVENT, moved);
  }, []);
  const [load, setLoad] = useState<'loading' | 'ready' | 'error' | 'waiting'>('loading');
  const [draft, setDraft] = useState('');
  // @-mentions being typed: the open list, the highlighted row, and the names picked so far (sent as wallets).
  const [mention, setMention] = useState<{ start: number; q: string } | null>(null);
  const [mentionRow, setMentionRow] = useState(0);
  const mentionPicks = useRef<Map<string, string>>(new Map());
  // Set from the community: the XMTP group that carries the posts, when the community is on MLS.
  const [mlsOn, setMlsOn] = useState(false);
  const [channels, setChannels] = useState<ReaderChannel[]>([]);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(initialChannelId ?? null);
  const [checking, setChecking] = useState(false);
  const [historyPendingUntil, setHistoryPendingUntil] = useState(0);
  useEffect(() => {
    if (!historyPendingUntil) return;
    const t = setTimeout(() => setHistoryPendingUntil(0), Math.max(0, historyPendingUntil - Date.now()));
    return () => clearTimeout(t);
  }, [historyPendingUntil]);
  /** The group a read is in flight for: one read per group at a time, and a stale read never lands in another channel. */
  const fetchingPosts = useRef<string | null>(null);
  /** When that read began. One that has hung for OPEN_LIMIT_MS no longer keeps the next ones out. */
  const readSince = useRef(0);
  /** The group whose posts kept on this device were already shown on this screen. */
  const shownGroup = useRef<string | null>(null);
  const openGroup = useRef<string | null>(null);
  const activeChannel = useMemo(() => channels.find((c) => c.id === activeChannelId) ?? channels[0] ?? null, [channels, activeChannelId]);
  // The open channel's MLS group: posts are read from and written to that group only.
  const mlsGroup = mlsOn ? activeChannel?.xmtpGroupId ?? null : null;
  // A public community whose posts are on our server (lib/communities/open.ts): the same screen, with
  // replies, reactions, votes and files, read and written at once because no other device is needed.
  const [openOn, setOpenOn] = useState(false);
  const live = !!mlsGroup || openOn;
  /** Where unsent posts of this channel are kept on this device. */
  const queueKey = mlsGroup ?? (openOn && activeChannel ? `open-${activeChannel.id}` : null);
  openGroup.current = mlsGroup;
  const [mlsAdmin, setMlsAdmin] = useState<CommunityLike | null>(null);
  const [mlsMember, setMlsMember] = useState<CommunityLike | null>(null);
  // A legacy community: read-only, with the community it was re-created as, if any.
  const [readOnly, setReadOnly] = useState(false);
  // Ledger Chat's moderation of this community (16 Dec 2026): shown above the posts with the reason.
  const [moderation, setModeration] = useState<{ id?: string; moderationStatus?: string | null; moderationReason?: string | null } | null>(null);
  const [successorId, setSuccessorId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  // The community's rules and roles (lib/communities/settings.ts): applied by this app to what it sends
  // and shows, because posts of an encrypted community never reach our server.
  const [rules, setRules] = useState<CommunityPermissions>(effectivePermissions(null));
  const [roleInfo, setRoleInfo] = useState<{ ownerAddress?: string | null; members?: { walletAddress?: string | null; role?: string | null }[] } | null>(null);
  const [communityLoaded, setCommunityLoaded] = useState(false);
  const myRank: Rank | null = useMemo(() => rankIn(roleInfo, me), [roleInfo, me]);
  const [about, setAbout] = useState<{ description: string; isPrivate: boolean }>({ description: '', isPrivate: true });
  const [moving, setMoving] = useState<'idle' | 'confirm' | 'working'>('idle');
  const [moveError, setMoveError] = useState('');
  // Communities V2 (docs/plan/COMMUNITIES_V2.md): every group message (votes included) for poll
  // results and Shared Media; member list and profiles; attachments and polls from the composer.
  const [rawMsgs, setRawMsgs] = useState<IndexInput[]>([]);
  const [ownerAddress, setOwnerAddress] = useState<string | null>(null);
  const [peopleKey, setPeopleKey] = useState(0);
  const [openMember, setOpenMember] = useState<string | null>(null);
  const [panel, setPanel] = useState<'media' | 'members' | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [articleOpen, setArticleOpen] = useState(false);
  const [attaching, setAttaching] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const filePick = useRef<HTMLInputElement>(null);
  // Phase 2: replies, reactions, search and voice notes (all MLS application messages).
  const [replyTo, setReplyTo] = useState<{ id: string; snippet: string } | null>(null);
  const [reactFor, setReactFor] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [rec, setRec] = useState<{ started: number; recorder: MediaRecorder; chunks: Blob[]; stream: MediaStream } | null>(null);
  const [recSecs, setRecSecs] = useState(0);
  const reactions = useMemo(() => tallyReactions(rawMsgs, me), [rawMsgs, me]);
  const openControl = useRef<(msg: string) => Promise<void>>(async () => {});
  const sendControl = useCallback(async (msg: string) => {
    if (openOn) { await openControl.current(msg); return; }
    if (!mlsGroup || !xmtpClient) return;
    try {
      await postToGroup(xmtpClient, mlsGroup, msg);
    } catch (e) {
      const m = e instanceof Error ? e.message : typeof (e as any)?.message === 'string' ? (e as any).message : '';
      toast.error(tr(m.startsWith('Not sent.') ? m : 'Not sent. Check your connection and try again.'));
    }
    fetchPosts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mlsGroup, xmtpClient, openOn]);
  const memberRows = useCommunityMembers(communityId, peopleKey, f);
  const senders = useRef(new Map<string, string>());
  /** Authors whose address is being looked up now: asked once, however many reads happen meanwhile. */
  const asking = useRef(new Map<string, Promise<void>>());
  /** Authors whose lookup ended without an address: only then is the one a relayed copy states used. */
  const noAddress = useRef(new Set<string>());
  const listEnd = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const fetchCommunity = useCallback(async () => {
    try {
      const res = await f(`/api/chat/communities/${encodeURIComponent(communityId)}`, { headers, credentials: 'include' });
      if (!res.ok) return;
      const d = await res.json();
      const c = d.community ?? d;
      if (typeof c?.name === 'string') setName(c.name);
      const count = c?.membersCount ?? c?._count?.members ?? (Array.isArray(c?.members) ? c.members.length : null);
      setMembers(typeof count === 'number' ? count : null);
      // Same rule as the server (PATCH /api/chat/communities PIN_MESSAGE): owner, admin, or a member where members may pin.
      const mine = (Array.isArray(c?.members) ? c.members : []).find((m: any) => String(m?.walletAddress || '').toLowerCase() === me);
      const owner = String(c?.ownerAddress || '').toLowerCase() === me;
      setOwnerAddress(typeof c?.ownerAddress === 'string' ? c.ownerAddress.toLowerCase() : null);
      const p = effectivePermissions(c?.permissions);
      setRules(p);
      const memberRowsList: { walletAddress?: string | null; role?: string | null }[] = Array.isArray(c?.members)
        ? c.members.map((m: any) => ({ ...m, role: typeof m?.role === 'string' ? m.role.toUpperCase() : m?.role }))
        : [];
      const fallbackRole = typeof c?.myRole === 'string' && c.myRole.trim() ? c.myRole.trim().toUpperCase() : 'MEMBER';
      if (!owner && !mine && c?.isMember === true) {
        memberRowsList.push({ walletAddress: me, role: fallbackRole });
      }
      const nextRoleInfo = { ownerAddress: c?.ownerAddress, members: memberRowsList };
      setRoleInfo(nextRoleInfo);
      setCommunityLoaded(true);
      const myRoleUpper = typeof (mine?.role ?? c?.myRole) === 'string' ? String(mine?.role ?? c?.myRole).toUpperCase() : '';
      const isOwnerOrAdmin = owner || myRoleUpper === 'ADMIN';
      setMayPin(mayPinFor(p, rankIn(nextRoleInfo, me)));
      setIsAdmin(isOwnerOrAdmin);
      setReadOnly(c?.postsReadOnly === true);
      setModeration(c ? { id: c.id, moderationStatus: c.moderationStatus ?? null, moderationReason: c.moderationReason ?? null } : null);
      setSuccessorId(typeof c?.successorId === 'string' && c.successorId ? c.successorId : null);
      setAbout({ description: typeof c?.description === 'string' ? c.description : '', isPrivate: c?.isPrivate !== false });
      const group = mlsGroupOf(c);
      const list = readerChannels(c, group !== null);
      setMlsOn(group !== null);
      setOpenOn(isOpenCommunity(c));
      setChannels((prev) => (JSON.stringify(prev) === JSON.stringify(list) ? prev : list));
      setActiveChannelId((cur) => pickChannel(list, cur, initialChannelId));
      const effectiveCommunity = memberRowsList.length !== (c?.members?.length ?? 0) ? { ...c, members: memberRowsList } : c;
      setMlsAdmin(group && isOwnerOrAdmin ? (effectiveCommunity as CommunityLike) : null);
      setMlsMember(group && (mine || c?.isMember === true) && !isOwnerOrAdmin ? (effectiveCommunity as CommunityLike) : null);
    } catch { /* the header falls back to "Community" */ }
  }, [communityId, f, headers, me, initialChannelId]);

  // Tell online members (welcome-queue) that this device still waits for the encrypted channel;
  // at most every 8 s, and cleared once access arrives.
  const lastSignal = useRef(0);
  const askFailReported = useRef(false);
  // What the access card shows, all of it measured on this device: when members' devices were
  // asked (the server took the request), and when this device last looked for the channel.
  const [askedAt, setAskedAt] = useState<number | null>(null);
  // Why the server did not take the last request, if it did not (lib/communities/join-status.ts).
  const [askFailure, setAskFailure] = useState<AskFailure>(null);
  // Network state of this device: offline, nothing can arrive; on reconnect the wait resumes at once.
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine !== false);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const signalWaiting = useCallback(() => {
    const now = Date.now();
    markWaitingHere(communityId, true);
    if (now - lastSignal.current < 8_000) return;
    lastSignal.current = now;
    void f('/api/chat/communities/welcome-queue', {
      method: 'POST', credentials: 'include',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ communityId }),
    }).then((r) => {
      const failure = askFailureOf(r?.status ?? null);
      setAskFailure(failure);
      if (failure && !askFailReported.current) { askFailReported.current = true; reportSyncCode('join_ask_failed'); }
      if (!failure) setAskedAt((a) => a ?? Date.now());
      else lastSignal.current = 0; // not taken: the next look asks again instead of waiting 8 s
    }).catch(() => {
      setAskFailure('network');
      lastSignal.current = 0;
      if (!askFailReported.current) { askFailReported.current = true; reportSyncCode('join_ask_failed'); }
    });
  }, [f, headers, communityId]);
  // What members' devices answered for this community (welcome-queue reports): read while waiting,
  // at most every 5 s, so the card says what really happened (lib/communities/join-status.ts joinAnswer).
  const [answers, setAnswers] = useState<AnswerReport[]>([]);
  const lastAnswers = useRef(0);
  const pullAnswers = useCallback(() => {
    const now = Date.now();
    if (now - lastAnswers.current < 5_000) return;
    lastAnswers.current = now;
    void f(`/api/chat/communities/welcome-queue?communityId=${encodeURIComponent(communityId)}`, { headers, credentials: 'include', cache: 'no-store' })
      .then((r) => (r?.ok ? r.json() : null))
      .then((d) => { if (Array.isArray(d?.reports)) setAnswers(d.reports as AnswerReport[]); })
      .catch(() => null);
  }, [f, headers, communityId]);
  const signalDone = useCallback(() => {
    markWaitingHere(communityId, false);
    if (lastSignal.current === 0) return;
    lastSignal.current = 0;
    void f('/api/chat/communities/welcome-queue', {
      method: 'POST', credentials: 'include',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ communityId, done: true }),
    }).catch(() => null);
  }, [f, headers, communityId]);

  /**
   * One page of an open community. The newest page replaces what it covers (a post deleted by its
   * author disappears) and keeps the earlier pages already read; an earlier page is added above.
   */
  const [earlier, setEarlier] = useState<{ more: boolean; busy: boolean }>({ more: false, busy: false });
  /** Whether an earlier page was read: from then on only those pages say if there is more above. */
  const readEarlier = useRef(false);
  /** The open channel now, and when this device last wrote there: a slower, older answer is not used. */
  const channelNow = useRef<string | null>(null);
  channelNow.current = activeChannel?.id ?? null;
  const lastWrite = useRef(0);
  const takeOpenPage = useCallback((d: { posts?: ReaderPost[]; controls?: ReaderPost[]; more?: boolean }, older: boolean) => {
    setOpenOn(true);
    const page = (Array.isArray(d.posts) ? d.posts : []).filter((p) => !!p.id);
    const oldest = page.reduce((m, p) => Math.min(m, time(p)), Number.POSITIVE_INFINITY);
    setPosts((prev) => {
      const ids = new Set(page.map((p) => p.id));
      const kept = prev.filter((p) => !ids.has(p.id) && (p.state || older || (page.length > 0 && time(p) < oldest)));
      return [...page, ...kept].sort((a, b) => time(a) - time(b));
    });
    setRawMsgs((prev) => {
      // What this page covers and did not come back was deleted, or a reaction taken away.
      const by = new Map(prev.filter((m) => older || (page.length > 0 && Number(m.createdAt) < oldest)).map((m) => [m.id, m]));
      for (const m of [...(d.controls ?? []), ...page]) by.set(m.id, { id: m.id, content: m.content, authorAddress: m.authorAddress, createdAt: time(m) });
      return [...by.values()].sort((a, b) => Number(a.createdAt) - Number(b.createdAt));
    });
    if (older) readEarlier.current = true;
    setEarlier((e) => (older || !readEarlier.current ? { more: d.more === true, busy: false } : e));
    setLoad('ready');
  }, []);
  const pendingRefetch = useRef(false);
  /** Our server did not answer the last time something was sent here, though the device says it is online. */
  const [cut, setCut] = useState(false);
  /** Ids of posts written while waiting for access (kept across reloads, lib/communities/queued-posts.ts). */
  const queuedIds = useRef(new Set<string>());
  const fetchPosts = useCallback(async () => {
    if (mlsGroup) {
      // Posts live in the XMTP group: read them there, never from the server.
      if (!xmtpClient) { setLoad((s) => (s === 'ready' ? 'ready' : 'loading')); return; }
      const began = Date.now();
      if (fetchingPosts.current === mlsGroup && began - readSince.current < OPEN_LIMIT_MS) { pendingRefetch.current = true; return; }
      fetchingPosts.current = mlsGroup;
      readSince.current = began;
      pendingRefetch.current = false;
      try {
        // Not in the group yet: a member who is online adds people who joined (lib/communities/mls.ts).
        // resolveGroupForClient syncs welcomes of unknown consent and matches the id case-insensitively.
        // A device that has never held this channel asks at once, before the slow syncs below
        // (up to 12 s): its other devices and members start adding it in parallel (2 Dec 2026).
        const seenKey = `hl.comm.seen.v1.${mlsGroup.toLowerCase()}`;
        const seenHere = (() => { try { return localStorage.getItem(seenKey) === '1'; } catch { return true; } })();
        if (!seenHere && !(await Promise.resolve(xmtpClient.conversations?.getConversationById?.(mlsGroup)).catch(() => null))) signalWaiting();
        // Bounded: a group held here is returned at once (readGroupPosts syncs it); one that is not is
        // looked for with two limited syncs. An extra sync without a limit ran before this until
        // 22 Dec 2026, and a network that never answered left the screen loading for ever.
        const inGroup = await resolveGroupForClient(xmtpClient, mlsGroup).catch(() => null);
        if (inGroup) { try { localStorage.setItem(seenKey, '1'); } catch { /* storage blocked */ } }
        if (openGroup.current !== mlsGroup) return;
        if (!inGroup) {
          setLoad((st) => (st === 'ready' ? 'ready' : 'waiting'));
          setCheckedAt(Date.now());
          signalWaiting();
          pullAnswers();
          return;
        }
        signalDone();
        // The server lists this person as a member: a welcome still marked Unknown is theirs to accept.
        if (typeof inGroup.consentState === 'function' && typeof inGroup.updateConsentState === 'function') {
          const st = await within(Promise.resolve(inGroup.consentState()), 2_000, 1);
          if (st !== 1) await within(Promise.resolve(inGroup.updateConsentState(1)), 4_000, undefined);
        }
        const selfInbox = String(xmtpClient?.inboxId ?? '');
        let hadCache: boolean | null = null;
        /** Shows what was read; true while this channel is still the open one. */
        const show = async (native: Awaited<ReturnType<typeof readGroupPosts>>, synced: boolean): Promise<boolean> => {
        // History from before this device joined arrives in members' capsules (mls-history-backfill.ts)
        // and is kept encrypted on this device, so the whole channel shows at once, also after a reload.
        const absorbed = await within(absorbHistory({ wallet: me, communityId, groupId: mlsGroup, selfInbox }, native), 5_000, null);
        const list = absorbed ? absorbed.history : native;
        if (!synced && list.length === 0) return true; // nothing kept here yet: the network decides
        if (absorbed && hadCache === null) hadCache = absorbed.hadCache;
        if (absorbed && synced) {
          for (const r of absorbed.toAnswer) {
            // Small random delay so two members online at once rarely answer the same request.
            const gid = mlsGroup;
            setTimeout(() => { void sendHistoryCapsule(xmtpClient, me, communityId, gid, r.rid).catch(() => 0); }, 400 + Math.floor(Math.random() * 3_600));
          }
          if (!hadCache && myRank !== 'OWNER') {
            // Asked once (every 6 h at most): say for a minute that earlier posts are on their way.
            void requestHistory(xmtpClient, me, mlsGroup).then((asked) => { if (asked) setHistoryPendingUntil(Date.now() + 60_000); }).catch(() => false);
          }
          if (absorbed.history.length > native.length) setHistoryPendingUntil(0);
        }
        const rows = list as Array<{ id: string; senderInboxId: string; content: string; createdAt: number; authorAddress?: string; relayed?: boolean }>;
        // Who wrote each post: asked for everyone at the same time and for a moment only. Until
        // 24 Dec 2026 they were asked one after another without a limit, and one answer that never
        // came hid every post. An address that arrives later puts the name on the posts already shown.
        // A relayed copy also states an address, written by whoever sent it on: never shown while the
        // real one is being looked up, or a member could sign a post (or a pin) as somebody else.
        if (selfInbox) senders.current.set(selfInbox, me);
        const authorOf = (m: { senderInboxId: string; authorAddress?: string }): string | undefined =>
          senders.current.get(m.senderInboxId) || (!m.senderInboxId || noAddress.current.has(m.senderInboxId) ? m.authorAddress : undefined) || undefined;
        const direct = new Set(rows.filter((m) => !m.relayed).map((m) => m.senderInboxId));
        const unknown = [...new Set(rows.map((m) => m.senderInboxId))].filter((id) => id && !senders.current.has(id));
        if (unknown.length) {
          const all = Promise.all(unknown.map((id) => {
            const running = asking.current.get(id);
            if (running) return running;
            const ask = within<string | null | undefined>(resolveInboxIdToAddress(id, xmtpClient).catch(() => null), NAME_LIMIT_MS, undefined)
              .then((a) => {
                if (a === undefined) return; // no answer: nothing is known, the next read asks again
                if (a) noAddress.current.delete(id); else noAddress.current.add(id);
                if (a || direct.has(id)) senders.current.set(id, a ?? '');
                if (openGroup.current !== mlsGroup) return;
                const authors = new Map(rows.filter((m) => m.senderInboxId === id).map((m) => [m.id, authorOf(m)]));
                const named = <P extends { id: string; authorAddress?: string }>(prev: P[]): P[] =>
                  (prev.some((p) => authors.has(p.id) && p.authorAddress !== authors.get(p.id)) ? prev.map((p) => (authors.has(p.id) ? { ...p, authorAddress: authors.get(p.id) } : p)) : prev);
                setPosts(named);
                setRawMsgs(named);
              })
              .finally(() => { asking.current.delete(id); });
            asking.current.set(id, ask);
            return ask;
          }));
          await within(all.then(() => undefined), NAMES_WAIT_MS, undefined);
        }
        const incoming: ReaderPost[] = rows.map((m) => ({ id: m.id, authorAddress: authorOf(m), content: m.content, createdAt: m.createdAt, ...(m.relayed ? { relayed: true } : {}) }));
        if (openGroup.current !== mlsGroup) return false;
        // Votes, reactions and receipts are kept for poll results and media, never shown as posts.
        setRawMsgs(incoming.map((x) => ({ id: x.id, content: x.content, authorAddress: x.authorAddress, createdAt: x.createdAt })));
        const visible = incoming.filter((x) => !isControlMessage(x.content));
        setPosts((prev) => {
          const local = prev.filter((p) => p.state);
          const ids = new Set(visible.map((p) => p.id));
          // 1-to-1 match any in-flight 'sending' placeholder against an incoming confirmed copy from me
          const available = visible.map((v, i) => ({ v, i })).filter(({ v }) => (v.authorAddress || '').toLowerCase() === me);
          const consumedIdx = new Set<number>();
          const remainingLocal = local.filter((p) => {
            if (ids.has(p.id)) return false;
            if (p.state === 'sending') {
              const hit = available.find(
                ({ v, i }) => !consumedIdx.has(i) && (v.content || '') === (p.content || ''),
              );
              if (hit) { consumedIdx.add(hit.i); return false; }
            }
            return true;
          });
          return [...visible, ...remainingLocal].sort((a, b) => time(a) - time(b));
        });
        setLoad('ready');
        return true;
        };
        // First what this device already keeps, without the network: a channel opens at once, and also
        // when XMTP does not answer. Then the network adds what is new.
        if (shownGroup.current !== mlsGroup) {
          const held = await within(readGroupPosts(xmtpClient, mlsGroup, { held: true }), 3_000, []);
          if (!(await show(held, false))) return;
          shownGroup.current = mlsGroup;
        }
        await show(await readGroupPosts(xmtpClient, mlsGroup), true);
      } catch {
        setLoad((st) => (st === 'ready' ? 'ready' : 'error'));
      } finally {
        const queued = pendingRefetch.current;
        if (fetchingPosts.current === mlsGroup && readSince.current === began) fetchingPosts.current = null;
        if (queued && openGroup.current === mlsGroup) {
          pendingRefetch.current = false;
          queueMicrotask(() => { void fetchPosts(); });
        }
      }
      return;
    }
    try {
      // If the community metadata hasn't loaded yet and we know it's MLS, skip the server call.
      if (!mlsGroup && mlsOn) return;
      const q = channels.length > 1 && activeChannel ? `?channelId=${encodeURIComponent(activeChannel.id)}` : '';
      const askedAt = Date.now(), channel = activeChannel?.id ?? null;
      const res = await f(`/api/chat/communities/${encodeURIComponent(communityId)}/posts${q}`, { headers, credentials: 'include', cache: 'no-store' });
      const d = await res.json().catch(() => ({}));
      // 410 COMMUNITY_MLS: the posts live in an XMTP group; the community's details are still loading.
      if (res.status === 410 && d?.code === 'COMMUNITY_MLS') return;
      if (!res.ok) {
        setLoad('error');
        return;
      }
      if (d?.readOnly === true) setReadOnly(true);
      if (d?.open === true) {
        if (channelNow.current !== channel) return; // the person moved to another channel meanwhile
        if (askedAt <= lastWrite.current) { queueMicrotask(() => { void fetchPosts(); }); return; }
        takeOpenPage(d, false);
        setCut(false);
        return;
      }
      if (typeof d?.successorId === 'string' && d.successorId) setSuccessorId(d.successorId);
      const incoming: ReaderPost[] = Array.isArray(d.posts) ? d.posts : [];
      setPosts((prev) => {
        // Posts still sending or failed on this device stay until they are resolved.
        const local = prev.filter((p) => p.state);
        const ids = new Set(incoming.map((p) => p.id));
        return [...incoming.filter((p) => !!p.id), ...local.filter((p) => !ids.has(p.id))].sort((a, b) => time(a) - time(b));
      });
      setLoad('ready');
    } catch {
      setLoad((s) => (s === 'ready' ? 'ready' : 'error'));
    }
  }, [communityId, f, headers, mlsGroup, mlsOn, xmtpClient, channels.length, activeChannel, me, myRank, signalWaiting, signalDone, pullAnswers, takeOpenPage]);

  /**
   * One click for a member still waiting: ask again and look once, for at most ACCESS_CHECK_MS. It
   * does not try to add anyone: a device outside the group cannot (lib/communities/access-check.ts).
   */
  const checkAccess = useCallback(async () => {
    if (!xmtpClient) {
      toast.error(tr("Encrypted messaging is still starting on this device. Try again in a few seconds."));
      return;
    }
    setChecking(true);
    try {
      lastSignal.current = 0;
      lastAnswers.current = 0;
      signalWaiting();
      pullAnswers();
      if (mlsGroup) await checkChannelAccess(xmtpClient, mlsGroup);
      setCheckedAt(Date.now());
      void fetchPosts(); // joins the read in progress, if any (never two at once)
    } finally {
      setChecking(false);
    }
  }, [xmtpClient, mlsGroup, fetchPosts, tr, signalWaiting, pullAnswers]);

  /** Join a public community from Discover / Reader without a join code. */
  const joinCommunity = useCallback(async () => {
    setJoining(true);
    try {
      const res = await f('/api/chat/communities/join', {
        method: 'POST', credentials: 'include',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ communityId }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok && d?.code !== 'ALREADY_MEMBER' && d?.status !== 'ALREADY_MEMBER') {
        toast.error(serverWords(d?.error, tr('Could not join'), tr));
        return;
      }
      await fetchCommunity();
      await fetchPosts();
    } catch {
      toast.error(tr('Could not join'));
    } finally {
      setJoining(false);
    }
  }, [communityId, f, headers, fetchCommunity, fetchPosts, tr]);

  // Switching channel: a reply belongs to the channel it was started in.
  useEffect(() => { setReplyTo(null); setRawMsgs([]); }, [activeChannelId]);

  // An admin's client keeps every encrypted channel's members equal to the server's list (MLS_MIGRATION.md, step 2).
  useEffect(() => {
    if (!mlsGroup || !mlsAdmin || !xmtpClient) return;
    syncGroupMembers(xmtpClient, mlsGroup, mlsAdmin, me)
      .then(() => syncAllCommunityChannels(xmtpClient, mlsAdmin, me, true))
      .catch(() => { /* retried next time the community opens */ });
  }, [mlsGroup, mlsAdmin, xmtpClient, me]);
  // Any other member's client adds people who joined while no admin was online (never removes).
  useEffect(() => {
    if (!mlsGroup || !mlsMember || !xmtpClient) return;
    addMissingMembers(xmtpClient, mlsGroup, mlsMember, me)
      .then(() => syncAllCommunityChannels(xmtpClient, mlsMember, me, false))
      .catch(() => { /* retried next time the community opens */ });
  }, [mlsGroup, mlsMember, xmtpClient, me]);

  // Since when this screen waits for the channel (null when it does not).
  const waitingSince = useRef<number | null>(null);
  const stuckReported = useRef(false);
  // While waiting for the encrypted welcome (2 Dec 2026):
  //   - the welcome stream: the moment a device adds this one, the group arrives here and the posts
  //     are read at once (no poll interval in between);
  //   - a poll as a safety net: every 3 s for the first minute, then every 8 s (a long wait means
  //     nobody who can add this device is open, and a faster poll would not change that).
  useEffect(() => {
    if (!mlsGroup || load !== 'waiting' || !xmtpClient) return;
    const ac = new AbortController();
    const target = mlsGroup.toLowerCase();
    void (async () => {
      try {
        for await (const g of streamGroupCreations(xmtpClient, ac.signal)) {
          if (ac.signal.aborted) break;
          if (String((g as { id?: unknown })?.id ?? '').toLowerCase() === target) void fetchPosts(); // queued if one is running
        }
      } catch { /* the poll below still runs */ }
    })();
    return () => ac.abort();
  }, [mlsGroup, load, xmtpClient, fetchPosts]);
  useEffect(() => {
    if (!mlsGroup || load !== 'waiting') return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const started = waitingSince.current ?? Date.now();
    const tick = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') void fetchPosts();
      t = setTimeout(tick, Date.now() - started < 60_000 ? JOIN_POLL_FAST_MS : JOIN_POLL_SLOW_MS);
    };
    t = setTimeout(tick, JOIN_POLL_FAST_MS);
    return () => { if (t) clearTimeout(t); };
  }, [mlsGroup, load, fetchPosts]);

  // Time to join, as an anonymous bucket (lib/sync/telemetry-codes.ts "join"): from the first
  // "not added yet" on this screen until the channel opened. Nothing else is reported.
  useEffect(() => {
    if (load === 'waiting' && mlsGroup) {
      if (waitingSince.current === null) { waitingSince.current = Date.now(); stuckReported.current = false; }
    } else if (load === 'ready' && waitingSince.current !== null) {
      const waited = Date.now() - waitingSince.current;
      reportSyncCode(`join_${syncBucket(waited)}`);
      waitingSince.current = null;
      setAskFailure(null);
      askFailReported.current = false;
      // Said once, so the card that disappears is explained; a short wait needs no notice.
      if (waited >= 3_000) toast.success(tr("This device joined the encrypted channel. Posts written while waiting are being sent."));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, mlsGroup]);

  // Offline and back: the access card says so, and on reconnect this device asks and looks again at once.
  useEffect(() => {
    const on = () => {
      setOnline(true);
      if (openOn) void fetchPosts();
      if (load === 'waiting' && mlsGroup) { lastSignal.current = 0; signalWaiting(); void fetchPosts(); }
    };
    const off = () => setOnline(false);
    // A background tab that comes back looks at once (timers there run late or not at all).
    const vis = () => { if (document.visibilityState === 'visible' && load === 'waiting' && mlsGroup) void fetchPosts(); };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); document.removeEventListener('visibilitychange', vis); };
  }, [load, mlsGroup, openOn, signalWaiting, fetchPosts]);

  const mlsReady = load === 'ready';
  useEffect(() => {
    if (!mlsGroup || !xmtpClient || !mlsReady) return;
    let cancelled = false;
    const ac = new AbortController();
    let activeStream: { return?: () => Promise<any>; close?: () => any } | null = null;

    const run = async () => {
      // Self-healing reconnect loop: restart the stream on transient errors.
      while (!cancelled && !ac.signal.aborted && openGroup.current === mlsGroup) {
        try {
          const grp = await resolveGroupForClient(xmtpClient, mlsGroup).catch(() => null);
          if (cancelled || openGroup.current !== mlsGroup) return;
          const iterator =
            grp && typeof (grp as any).stream === 'function'
              ? await (grp as any).stream()
              : typeof xmtpClient.conversations?.streamAllGroupMessages === 'function'
                ? await xmtpClient.conversations.streamAllGroupMessages()
                : null;
          if (!iterator || cancelled) {
            try { await iterator?.return?.(); } catch {}
            return;
          }
          activeStream = iterator;
          const selfInbox = String((xmtpClient as any)?.inboxId || '').toLowerCase();
          for await (const m of iterator) {
            if (cancelled || ac.signal.aborted || openGroup.current !== mlsGroup) break;
            if (!m) continue;
            if (isXmtpControlMessage(m)) continue;

            const msgConvId = String((m as any).conversationId || (m as any).groupId || (m as any).conversation?.id || mlsGroup).toLowerCase();
            if (msgConvId !== mlsGroup.toLowerCase()) continue;

            const rawContent = (m as any).content;
            const content =
              typeof rawContent === 'string'
                ? rawContent
                : typeof rawContent?.text === 'string'
                  ? rawContent.text
                  : typeof (m as any).fallback === 'string'
                    ? (m as any).fallback
                    : '';
            const id = String((m as any).id || '');
            // A message that its writer had to write again is shown once (lib/xmtp/settle.ts). Before the next line, which
            // leaves the notes out: they have to be read first.
            if (!id || !movedView({ id, senderInboxId: (m as any).senderInboxId, content })) continue;
            if (!content || isControlContent(content)) continue;
            const senderInbox = String((m as any).senderInboxId || '');
            let addr = senders.current.get(senderInbox);
            if (addr === undefined && senderInbox) {
              addr = (await resolveInboxIdToAddress(senderInbox, xmtpClient).catch(() => null)) ?? '';
              senders.current.set(senderInbox, addr);
            }
            if (cancelled || openGroup.current !== mlsGroup) return;
            const authorAddr = (addr || '').toLowerCase() || undefined;
            const isMineStream =
              (!!senderInbox && !!selfInbox && senderInbox.toLowerCase() === selfInbox) ||
              authorAddr === me;
            const createdAt =
              typeof (m as any).sentAtNs === 'bigint'
                ? Number((m as any).sentAtNs / BigInt(1_000_000))
                : typeof (m as any).sentAtNs === 'number'
                  ? ((m as any).sentAtNs > 1e14 ? Math.floor((m as any).sentAtNs / 1e6) : (m as any).sentAtNs)
                  : (m as any).sentAt
                    ? new Date((m as any).sentAt).getTime()
                    : Date.now();

            const nextEntry: ReaderPost = { id, authorAddress: authorAddr || (isMineStream ? me : undefined), content, createdAt };
            setLoad('ready');
            setRawMsgs((prev) => (prev.some((x) => x.id === id) ? prev : [...prev, { id, content, authorAddress: nextEntry.authorAddress, createdAt }]));
            if (!isControlMessage(content)) {
              setPosts((prev) => {
                if (prev.some((p) => p.id === id)) return prev;
                const sendingIdx = isMineStream
                  ? prev.findIndex(
                      (p) =>
                        p.state === 'sending' &&
                        (p.content || '') === content &&
                        (p.authorAddress || '').toLowerCase() === me,
                    )
                  : -1;
                const base = sendingIdx !== -1 ? prev.filter((_, idx) => idx !== sendingIdx) : prev;
                return [...base, nextEntry].sort((a, b) => time(a) - time(b));
              });
            }
          }
        } catch {
          // Transient stream error — wait 3 s then reconnect.
        }
        activeStream = null;
        if (!cancelled && openGroup.current === mlsGroup) {
          await new Promise((r) => setTimeout(r, 3_000));
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
      ac.abort();
      try { activeStream?.return?.(); } catch {}
      try { activeStream?.close?.(); } catch {}
    };
  }, [mlsGroup, xmtpClient, mlsReady, me]);

  // Whatever does not answer (the community's details, the messaging engine, the network), the screen
  // stops saying "Loading the posts…" after OPEN_LIMIT_MS and offers to try again. A read that
  // finishes later still shows its posts.
  const nothingYet = load === 'loading' && posts.length === 0;
  useEffect(() => {
    if (!nothingYet) return;
    const t = setTimeout(() => {
      setLoad((s) => (s === 'loading' ? 'error' : s));
    }, OPEN_LIMIT_MS);
    return () => clearTimeout(t);
  }, [nothingYet, communityId, mlsGroup]);

  const prevChannelGroupRef = useRef<string | null>(null);
  useEffect(() => {
    prevChannelGroupRef.current = null;
    shownGroup.current = null;
    setCommunityLoaded(false);
    setLoad('loading');
    setPosts([]);
    void fetchCommunity();
    const cTimer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void fetchCommunity();
      }
    }, 12_000);
    return () => clearInterval(cTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset state only when communityId changes
  }, [communityId]);

  // Fetch posts when community metadata, active channel group, or XMTP client becomes ready.
  useEffect(() => {
    const prevGroup = prevChannelGroupRef.current;
    const here = mlsGroup ?? (openOn ? queueKey : null);
    if (prevGroup && here && prevGroup !== here) {
      setLoad('loading');
      setPosts([]);
      shownGroup.current = null;
      setEarlier({ more: false, busy: false });
      readEarlier.current = false;
    }
    prevChannelGroupRef.current = here;
    void fetchPosts();
    const t = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void fetchPosts();
      }
    }, 15_000);
    return () => clearInterval(t);
  }, [communityId, mlsGroup, openOn, queueKey, communityLoaded, xmtpClient, fetchPosts]);

  // Reading (lib/communities/reading.ts). The list follows new posts only while you are at the
  // bottom; reading higher up, they are counted on the "go to the latest" button instead. A channel
  // opens at the first post you have not seen, under a "New posts" line. A post that just failed
  // is brought into view: its error must be seen.
  const chanKey = channelKey(communityId, activeChannelId);
  const scroller = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const [atBottom, setAtBottom] = useState(true);
  const [newBelow, setNewBelow] = useState(0);
  const seenIds = useRef<Set<string>>(new Set());
  const openedKey = useRef('');
  const lastReadAtOpen = useMemo(() => readLastRead(chanKey), [chanKey]);
  const firstUnread = useMemo(() => firstUnreadId(posts, lastReadAtOpen, me), [posts, lastReadAtOpen, me]);
  const markRead = useCallback(() => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    writeLastRead(chanKey, newestTime(posts));
  }, [chanKey, posts]);
  const lastKey = posts.length ? `${posts[posts.length - 1].id}:${posts[posts.length - 1].state ?? ''}` : '';
  const failedKey = posts.filter((p) => p.state === 'failed').map((p) => p.id).join(',');
  useEffect(() => {
    if (openedKey.current !== chanKey) { openedKey.current = ''; seenIds.current = new Set(); setNewBelow(0); }
  }, [chanKey]);
  useEffect(() => {
    if (!posts.length) return;
    if (openedKey.current !== chanKey) {
      // First paint of this channel: open at the first unread post, else at the newest.
      openedKey.current = chanKey;
      seenIds.current = new Set(posts.map((p) => p.id));
      const target = firstUnread && typeof document !== 'undefined' ? document.getElementById(`unread-${chanKey}`) : null;
      if (target) target.scrollIntoView?.({ block: 'start' });
      else listEnd.current?.scrollIntoView?.({ block: 'end' });
      return;
    }
    const { follow, newFromOthers } = onNewPosts(posts, seenIds.current, me, atBottomRef.current);
    if (follow) listEnd.current?.scrollIntoView?.({ block: 'end' });
    if (newFromOthers) setNewBelow((n) => n + newFromOthers);
    if (atBottomRef.current) markRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastKey, chanKey]);
  useEffect(() => {
    const last = failedKey.split(',').filter(Boolean).pop();
    if (last && typeof document !== 'undefined') document.getElementById(`post-${last}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [failedKey]);
  const scrollFrame = useRef(0);
  const onListScroll = useCallback(() => {
    if (scrollFrame.current) return;
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = 0;
      const el = scroller.current;
      if (!el) return;
      const bottom = isNearBottom(el);
      if (bottom !== atBottomRef.current) { atBottomRef.current = bottom; setAtBottom(bottom); }
      if (bottom) { setNewBelow(0); markRead(); }
    });
  }, [markRead]);
  useEffect(() => () => { if (scrollFrame.current) cancelAnimationFrame(scrollFrame.current); }, []);
  const goToLatest = useCallback(() => {
    listEnd.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
    setNewBelow(0);
  }, []);

  // Jump to one post (a pin, a mention, a quoted reply, a search result) and flash it, so the eye
  // finds it. A search is closed first, so the post is shown among its neighbours.
  const [flashId, setFlashId] = useState<string | null>(null);
  const jumpTo = useCallback((id: string) => {
    const go = () => {
      const el = typeof document !== 'undefined' ? document.getElementById(`post-${id}`) : null;
      if (!el) { toast(tr("That post is not loaded on this device yet.")); return; }
      el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      setFlashId(id);
      setTimeout(() => setFlashId((f) => (f === id ? null : f)), 1800);
    };
    if (query.trim()) { setQuery(''); setSearchOpen(false); requestAnimationFrame(() => requestAnimationFrame(go)); }
    else go();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // Pinned bar: newest pin first; a tap jumps to it and moves to the next (lib/communities/daily.ts).
  const pinIds = useMemo(
    () => (mlsGroup
      ? pinnedIds(
          rawMsgs.map((m) => ({ id: m.id, content: m.content ?? '', authorAddress: m.authorAddress, createdAt: typeof m.createdAt === 'number' ? m.createdAt : new Date(m.createdAt ?? 0).getTime() || 0 })),
          (a) => mayPinFor(rules, rankIn(roleInfo, a)),
        )
      : serverPinnedIds(posts)),
    [mlsGroup, rawMsgs, rules, roleInfo, posts],
  );
  const pins = useMemo(() => pinnedPosts(posts, pinIds), [posts, pinIds]);
  const [pinAt, setPinAt] = useState(0);
  useEffect(() => { setPinAt(0); }, [chanKey, pins.length]);
  const pinShown = pins.length ? pins[pinAt % pins.length] : null;
  const openPin = () => {
    if (!pinShown) return;
    jumpTo(pinShown.id);
    setPinAt((i) => (i + 1) % pins.length);
  };

  // Mentions of me in posts I have not read yet, oldest first; the @ button walks through them.
  const [mentionsSeen, setMentionsSeen] = useState<Set<string>>(() => new Set());
  useEffect(() => { setMentionsSeen(new Set()); }, [chanKey]);
  const unreadMentions = useMemo(() => {
    if (!lastReadAtOpen) return [];
    return unreadMentionIds(posts.map((p) => ({ ...p, content: postText(p) })), me, lastReadAtOpen, time).filter((id) => !mentionsSeen.has(id));
  }, [posts, me, lastReadAtOpen, mentionsSeen]);
  // Names for wallets in post text and the @ list: what you saved, else the member's Ledger Chat name.
  const memberSet = useMemo(() => new Set((memberRows ?? []).map((m) => String(m.walletAddress || '').toLowerCase())), [memberRows]);
  const memberName = useCallback((a: string): string | undefined => {
    const k = a.toLowerCase();
    return nameFor?.(k)?.trim() || (memberRows ?? []).find((m) => String(m.walletAddress || '').toLowerCase() === k)?.name?.trim() || undefined;
  }, [nameFor, memberRows]);
  const mentionCandidates = useMemo<MentionCandidate[]>(
    () => (memberRows ?? []).map((m) => { const a = String(m.walletAddress || '').toLowerCase(); return { address: a, name: memberName(a) || shortWallet(a) }; }),
    [memberRows, memberName],
  );
  const mentionList = useMemo(() => (mention ? rankMembers(mentionCandidates, mention.q, me) : []), [mention, mentionCandidates, me]);
  const pickMention = (c: MentionCandidate) => {
    const el = field.current;
    if (!mention) return;
    const base = c.name.replace(/\s+/g, ' ').trim() || shortWallet(c.address);
    // Two members with the same name stay apart: the second gets the end of its wallet.
    const taken = mentionPicks.current.get(base);
    const label = taken && taken !== c.address ? `${base} (${c.address.slice(-4)})` : base;
    const caret = el?.selectionStart ?? draft.length;
    const r = insertMention(draft, mention.start, caret, label);
    mentionPicks.current.set(label, c.address);
    setDraft(r.value);
    setMention(null);
    setMentionRow(0);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(r.caret, r.caret); });
  };
  const onDraftChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const v = e.target.value;
    setDraft(v);
    setMention(mentionQuery(v, e.target.selectionStart ?? v.length));
    setMentionRow(0);
  };
  const onDraftKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mention && mentionList.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setMentionRow((r) => (r + 1) % mentionList.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setMentionRow((r) => (r - 1 + mentionList.length) % mentionList.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMention(mentionList[Math.min(mentionRow, mentionList.length - 1)]); return; }
    }
    if (mention && e.key === 'Escape') { e.preventDefault(); setMention(null); return; }
    // On a computer Enter sends and Shift+Enter starts a new line; a phone keeps Enter for new lines.
    const fine = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;
    if (e.key === 'Enter' && fine && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (draft.trim()) void submit(draft);
    }
  };

  const nextMention = () => {
    const id = unreadMentions[0];
    if (!id) return;
    setMentionsSeen((s) => new Set(s).add(id));
    jumpTo(id);
  };

  // What you were writing, kept per channel on this device (never sent anywhere).
  const draftRef = useRef(draft);
  draftRef.current = draft;
  useEffect(() => {
    setDraft(loadDraft(chanKey));
    return () => saveDraft(chanKey, draftRef.current);
  }, [chanKey]);
  useEffect(() => {
    const t = setTimeout(() => saveDraft(chanKey, draft), 300);
    return () => clearTimeout(t);
  }, [chanKey, draft]);

  /** The rule check for what this person is about to send (lib/communities/settings.ts checkPost). */
  const lastOwnPostAt = useMemo(() => {
    let at: number | null = null;
    for (const m of rawMsgs) {
      const when = typeof m.createdAt === 'number' ? m.createdAt : Date.parse(String(m.createdAt ?? '')) || 0;
      if ((m.authorAddress || '').toLowerCase() === me && !isControlMessage(m.content) && when > (at ?? 0)) at = when;
    }
    return at;
  }, [rawMsgs, me]);
  const allowed = (kind: PostKind, text = ''): boolean => {
    if (!live) return true;
    const r = checkPost(rules, myRank ?? (!communityLoaded ? 'MEMBER' : null), kind, text, lastOwnPostAt);
    if (!r.ok) toast.error(tr(r.reason || 'Not sent.', { seconds: r.waitSec ?? 0 }));
    return r.ok;
  };
  const kindOf = (text: string): PostKind => (text.startsWith('__POLL__') ? 'poll' : /^\s*\{\s*"type"\s*:\s*"hl\.(attachment|largefile)"/.test(text) || text.startsWith('__AUDIO__') ? 'media' : 'text');
  // While this device has no key for the channel yet, members still write: the post is kept on this
  // device as 'queued' and sent the moment a member's device adds this one (1 Dec 2026: members of a
  // new community could not say anything until someone else came online).
  const awaitingAccess = !!mlsGroup && load === 'waiting';
  // What the access card and waiting posts say: only facts this device has (lib/communities/join-status.ts).
  const access = joinStatus({ online, xmtpReady: !!xmtpClient, waitingSince: waitingSince.current, askedAt, askFailure, checkedAt, now: Date.now() });
  const answer = joinAnswer({ reports: answers, groupId: mlsGroup ?? '', waitingSince: waitingSince.current, now: Date.now(), canManage: myRank === 'OWNER' || myRank === 'ADMIN' });
  // A new channel or a new wait starts without the previous answers.
  useEffect(() => { setAnswers([]); lastAnswers.current = 0; }, [mlsGroup]);
  const outsideReported = useRef(false);
  useEffect(() => {
    if (!awaitingAccess) { outsideReported.current = false; return; }
    if (answer.outside && !outsideReported.current) { outsideReported.current = true; reportSyncCode('join_outside'); }
  }, [awaitingAccess, answer.outside]);
  const mayWrite = !live || !communityLoaded || checkPost(rules, myRank, 'text', '', null).ok;
  // Design 137: while slow mode makes this person wait, the wait counts down under the composer
  // and in it. The clock ticks only while there is something to count.
  const [slowNow, setSlowNow] = useState(() => Date.now());
  const slowLeft = live ? slowModeLeft(rules, myRank, lastOwnPostAt, slowNow) : 0;
  useEffect(() => {
    if (!live || !(rules.slowModeSeconds > 0) || !lastOwnPostAt) return;
    setSlowNow(Date.now());
    if (slowModeLeft(rules, myRank, lastOwnPostAt, Date.now()) <= 0) return;
    const iv = setInterval(() => {
      const n = Date.now();
      setSlowNow(n);
      if (slowModeLeft(rules, myRank, lastOwnPostAt, n) <= 0) clearInterval(iv);
    }, 1000);
    return () => clearInterval(iv);
  }, [live, rules, myRank, lastOwnPostAt]);
  // Spam filter: on every member's app, posts it catches are hidden (never for privileged people).
  const spam = useMemo(() => (live && rules.antiSpam ? spamIds(posts.filter((p) => !p.state).map((p) => ({ id: p.id, content: postText(p), authorAddress: p.authorAddress, createdAt: time(p) })), (a) => rankIn(roleInfo, a)) : new Set<string>()), [live, rules.antiSpam, posts, roleInfo]);

  const submit = async (text: string, retryId?: string) => {
    let body = (retryId ? text : encodeMentions(text, mentionPicks.current)).trim();
    if (!retryId) { mentionPicks.current = new Map(); setMention(null); }
    if (body && !retryId && !allowed(kindOf(body), body)) return;
    if (body && !retryId && replyTo && live) { body = encodeReply(replyTo.id, replyTo.snippet, body); setReplyTo(null); }
    if (!body) return;
    const localId = retryId ?? `local-${Date.now()}`;
    if ((mlsGroup && awaitingAccess) || (openOn && (!online || cut))) {
      // Kept on this device and sent when access arrives (the flush effect below).
      const queued: Shown = { id: localId, authorAddress: me, content: body, createdAt: Date.now(), state: 'queued' };
      queuedIds.current.add(localId);
      setPosts((prev) => [...prev.filter((p) => p.id !== localId), queued]);
      if (!retryId) setDraft('');
      if (!mlsGroup) return; // open community, offline: it goes out when the connection is back
      lastSignal.current = 0;
      signalWaiting();
      return;
    }
    const pending: Shown = { id: localId, authorAddress: me, content: body, createdAt: Date.now(), state: 'sending' };
    setPosts((prev) => [...prev.filter((p) => p.id !== localId), pending]);
    if (!retryId) setDraft('');
    let status: number | null = null;
    let serverError: string | undefined;
    if (mlsGroup) {
      try {
        if (!xmtpClient) throw new Error('Not sent. Encrypted messaging is not connected on this device yet. Try again in a moment.');
        const sentId = await postToGroup(xmtpClient, mlsGroup, body);
        setLoad('ready');
        setPosts((prev) => {
          if (sentId && prev.some((p) => p.id === sentId && p.id !== localId)) {
            return prev.filter((p) => p.id !== localId);
          }
          return prev.map((p) => (p.id === localId ? { ...p, id: sentId || p.id, state: undefined } : p));
        });
        fetchPosts();
      } catch (e) {
        const msg = e instanceof Error ? e.message : typeof (e as any)?.message === 'string' ? (e as any).message : typeof e === 'string' ? e : '';
        const unreachable = (e as { code?: unknown } | null)?.code === GROUP_NOT_REACHABLE;
        let text = msg.startsWith('Not sent.') ? tr(msg) : tr('Not sent. The encrypted group did not accept it. Check your connection and try again.');
        // No device may hold this channel's group any more: only the owner or an admin can restore it.
        if (unreachable && !canRestore) text = `${text} ${tr('If it keeps happening, ask the owner or an admin of the community to open it and restore the channel.')}`;
        setPosts((prev) => prev.map((p) => (p.id === localId ? { ...p, state: 'failed', error: text, unreachable } : p)));
      }
      return;
    }
    try {
      const res = await f(`/api/chat/communities/${encodeURIComponent(communityId)}/posts`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        // clientId: the same attempt sent twice (a lost answer, then Try again) is one post.
        body: JSON.stringify({ title: tr("Community post"), content: body, ...(openOn ? { clientId: localId } : {}), ...(activeChannel ? { channelId: activeChannel.id } : {}) }),
      });
      status = res.status;
      const d = await res.json().catch(() => ({}));
      if (res.ok && d?.post?.id) {
        if (openOn) { lastWrite.current = Date.now(); setRawMsgs((prev) => (prev.some((m) => m.id === d.post.id) ? prev : [...prev, { id: d.post.id, content: d.post.content, authorAddress: d.post.authorAddress, createdAt: time(d.post) }])); }
        setPosts((prev) => [...prev.filter((p) => p.id !== localId), d.post as ReaderPost].sort((a, b) => time(a) - time(b)));
        return;
      }
      serverError = typeof d?.error === 'string' ? d.error : undefined;
      if (res.status === 410 && d?.code === 'COMMUNITY_LEGACY_READ_ONLY') {
        // The screen was out of date: show the notice, and keep the text so nothing is lost.
        setReadOnly(true);
        if (typeof d?.successorId === 'string' && d.successorId) setSuccessorId(d.successorId);
        setDraft(body);
        setPosts((prev) => prev.filter((p) => p.id !== localId));
        return;
      }
    } catch { /* status stays null: no answer */ }
    // No answer from an open community: kept on this device and sent when the server answers again. If the
    // first try did arrive, the same clientId makes it one post.
    if (openOn && (status === null || status === 502 || status === 503 || status === 504)) {
      queuedIds.current.add(localId);
      setCut(true);
      setPosts((prev) => prev.map((p) => (p.id === localId ? { ...p, state: 'queued', error: undefined } : p)));
      return;
    }
    // A failed post stays on screen, marked, with what to do next. It never looks sent.
    setPosts((prev) => prev.map((p) => (p.id === localId ? { ...p, state: 'failed', error: sendFailure(status, serverError) } : p)));
  };

  // Access arrived: send what was written while waiting, oldest first, one at a time.
  const flushing = useRef(false);
  useEffect(() => {
    if (!(mlsGroup ? xmtpClient : openOn && online && !cut) || load !== 'ready' || flushing.current) return;
    const queued = posts.filter((p) => p.state === 'queued').sort((a, b) => time(a) - time(b));
    if (!queued.length) return;
    flushing.current = true;
    // Kept from before a reload and already in the channel (the app closed between sending and tidying up): not sent twice.
    // An open community needs no such guess: the server knows the attempt by its id.
    const already = !mlsGroup ? new Set<string>() : alreadySent(queued, posts.filter((p) => !p.state && (p.authorAddress || '').toLowerCase() === me).map((p) => ({ content: p.content ?? '', createdAt: time(p) })));
    if (already.size) setPosts((prev) => prev.filter((p) => !already.has(p.id)));
    void (async () => {
      try { for (const q of queued) if (!already.has(q.id)) await submit(q.content ?? '', q.id); } finally { flushing.current = false; }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, mlsGroup, openOn, online, cut, xmtpClient, posts]);

  // Posts waiting to send are kept encrypted on this device (lib/communities/queued-posts.ts), so a
  // reload or a closed app does not lose them. Restored once per channel, before anything is saved.
  const restoredFor = useRef<string | null>(null);
  useEffect(() => {
    if (!queueKey || !me) return;
    let live = true;
    void loadQueuedPosts(me, communityId, queueKey).then((kept) => {
      if (!live) return;
      restoredFor.current = queueKey;
      if (!kept.length) return;
      for (const q of kept) queuedIds.current.add(q.id);
      setPosts((prev) => {
        const have = new Set(prev.map((p) => p.id));
        const add = kept.filter((q) => !have.has(q.id)).map((q): Shown => ({ id: q.id, authorAddress: me, content: q.content, createdAt: q.createdAt, state: 'queued' }));
        return add.length ? [...prev, ...add] : prev;
      });
    });
    return () => { live = false; restoredFor.current = null; };
  }, [queueKey, me, communityId]);
  const queuedSaved = useRef('');
  useEffect(() => {
    if (!queueKey || !me || restoredFor.current !== queueKey) return;
    const keep = posts.filter((p) => p.state && queuedIds.current.has(p.id)).map((p) => ({ id: p.id, content: p.content ?? '', createdAt: time(p) }));
    const sig = `${queueKey}|${keep.map((k) => k.id).join(',')}`;
    if (sig === queuedSaved.current) return;
    queuedSaved.current = sig;
    void saveQueuedPosts(me, communityId, queueKey, keep);
  }, [posts, queueKey, me, communityId]);

  // Without IndexedDB they live only in this tab: ask before it is closed or reloaded.
  const hasQueued = typeof indexedDB === 'undefined' && posts.some((p) => p.state === 'queued');
  useEffect(() => {
    if (!hasQueued) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasQueued]);
  // While waiting, the access card counts the seconds since the last check (one render a second).
  const [, setNowTick] = useState(0);
  useEffect(() => {
    if (!awaitingAccess) return;
    const t = setInterval(() => {
      setNowTick((n) => n + 1);
      if (!stuckReported.current && waitingSince.current !== null && Date.now() - waitingSince.current >= JOIN_STUCK_MS) {
        stuckReported.current = true;
        reportSyncCode('join_stuck');
      }
    }, 1_000);
    return () => clearInterval(t);
  }, [awaitingAccess]);

  // Voice notes: recorded here, then the same encrypted path as files (isVoiceNote, duration).
  useEffect(() => {
    if (!rec) { setRecSecs(0); return; }
    const t = setInterval(() => {
      const s = Math.floor((Date.now() - rec.started) / 1000);
      setRecSecs(s);
      if (s >= 300) void stopVoice(); // 5 minutes at most
    }, 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec]);
  useEffect(() => () => { rec?.stream.getTracks().forEach((tk) => tk.stop()); }, [rec]);

  const startVoice = async () => {
    if (!live || rec) return;
    if (!allowed('media')) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const { pickRecordingMimeType } = await import('@/lib/chat/recording');
      const mimeType = pickRecordingMimeType(typeof MediaRecorder !== 'undefined' ? MediaRecorder.isTypeSupported?.bind(MediaRecorder) : undefined);
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      recorder.start(250);
      setRec({ started: Date.now(), recorder, chunks, stream });
    } catch {
      toast.error(tr("Microphone access was not allowed. Allow it in your browser settings to record."));
    }
  };

  const stopVoice = async () => {
    const r = rec;
    if (!r) return;
    setRec(null);
    const durationSec = Math.max(1, Math.round((Date.now() - r.started) / 1000));
    await new Promise<void>((done) => { r.recorder.onstop = () => done(); try { r.recorder.stop(); } catch { done(); } });
    r.stream.getTracks().forEach((tk) => tk.stop());
    const mime = (r.recorder.mimeType || 'audio/webm').split(';')[0];
    const blob = new Blob(r.chunks, { type: mime });
    if (blob.size < 512) return; // nothing was recorded
    const { prepareAttachmentMessage } = await import('@/lib/chat/send-attachment');
    const { extensionForRecording } = await import('@/lib/chat/recording');
    setAttaching(tr("Encrypting voice message…"));
    const t0 = performance.now();
    try {
      const prepared = await prepareAttachmentMessage(blob, { filename: `voice-${Date.now()}.${extensionForRecording(mime)}`, mimeType: mime, isVoiceNote: true, durationSec });
      recordTiming('voice.encrypt+upload', performance.now() - t0, blob.size);
      await submit(prepared.message);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tr("Could not send the voice message"));
    } finally { setAttaching(null); }
  };

  /** Encrypts each file on this device, uploads only ciphertext, and posts the attachment message. */
  const attachFiles = async (files: File[]) => {
    if (!live || !files.length) return;
    if (!allowed('media')) return;
    const { prepareAttachmentMessage } = await import('@/lib/chat/send-attachment');
    for (const file of files.slice(0, 10)) {
      setAttaching(tr("Encrypting {name}…", { name: file.name }));
      try {
        const t0 = performance.now();
        const prepared = await prepareAttachmentMessage(file, { filename: file.name, mimeType: file.type || 'application/octet-stream' });
        recordTiming('attachment.encrypt+upload', performance.now() - t0, file.size);
        await submit(prepared.message);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : tr("Could not send the file"));
      }
    }
    setAttaching(null);
  };

  const recreate = async () => {
    setMoving('working');
    setMoveError('');
    const r = await recreateOnMls({
      community: { id: communityId, name: name || 'Community', description: about.description, isPrivate: about.isPrivate },
      headers,
      fetchImpl: f,
      createGroup: async (n) => {
        if (!xmtpClient) throw new Error('not ready');
        return createCommunityGroup(xmtpClient, n);
      },
    });
    if (r.ok) {
      setSuccessorId(r.id);
      setMoving('idle');
      toast.success(tr("The encrypted community is ready. Invite people, or they join from here."));
      onOpenCommunity?.(r.id);
      return;
    }
    setMoving('confirm');
    setMoveError(tr(r.error));
  };

  const follow = async () => {
    if (!successorId) return;
    setMoving('working');
    setMoveError('');
    const r = await followSuccessor(communityId, headers, f);
    setMoving('idle');
    if (r.ok) { onOpenCommunity?.(r.id); return; }
    setMoveError(tr(r.error));
  };

  const dismiss = (id: string) => setPosts((prev) => prev.filter((p) => p.id !== id));

  // Restore a channel whose encrypted group no device can reach (lib/communities/mls.ts
  // restoreChannelGroup), then send the post that failed into the new group.
  const canRestore = myRank === 'OWNER' || myRank === 'ADMIN';
  const [restoring, setRestoring] = useState(false);
  const restoreAndSend = async (postId: string, body: string) => {
    if (!mlsGroup || !xmtpClient || restoring) return;
    setRestoring(true);
    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, state: 'sending', error: undefined } : p)));
    const r = await restoreChannelGroup({ client: xmtpClient, communityId, oldGroupId: mlsGroup, me, headers, fetchImpl: f });
    if (!r.ok) {
      setRestoring(false);
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, state: 'failed', error: tr(r.error), unreachable: true } : p)));
      return;
    }
    try {
      const sentId = await postToGroup(xmtpClient, r.groupId, body);
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, id: sentId || p.id, state: undefined } : p)));
      if (r.restored) toast.success(tr('The channel was restored. Every member can post again.'));
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, state: 'failed', error: msg.startsWith('Not sent.') ? tr(msg) : tr('Not sent. The encrypted group did not accept it. Check your connection and try again.') } : p)));
    } finally {
      setRestoring(false);
      await fetchCommunity();
    }
  };

  // From the access card (2 Dec 2026): the owner or an admin recreates a channel that no device can
  // reach. restoreChannelGroup first checks once more that this device cannot reach the old group.
  const [recreateError, setRecreateError] = useState<string | null>(null);
  const recreateChannel = async () => {
    if (!mlsGroup || !xmtpClient || restoring) return;
    setRestoring(true);
    setRecreateError(null);
    try {
      const r = await restoreChannelGroup({ client: xmtpClient, communityId, oldGroupId: mlsGroup, me, headers, fetchImpl: f });
      if (!r.ok) { setRecreateError(tr(r.error)); return; }
      reportSyncCode('join_recreated');
      if (r.restored) toast.success(tr('The channel was restored. Every member can post again.'));
      await fetchCommunity();
      fetchingPosts.current = null;
      await fetchPosts();
    } finally {
      setRestoring(false);
    }
  };

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(tr(done));
    } catch {
      toast.error(tr("Could not copy on this device."));
    }
  };

  const pin = async (id: string) => {
    if (mlsGroup) {
      if (!xmtpClient) { toast.error(tr("Encrypted messaging is not connected on this device yet. Try again in a moment.")); return; }
      try { await postToGroup(xmtpClient, mlsGroup, encodePin(id)); toast.success(tr("Pin added. You find it in Manage.")); fetchPosts(); }
      catch { toast.error(tr("The pin was not added. Try again.")); }
      return;
    }
    try {
      const res = await f('/api/chat/communities', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ action: 'PIN_MESSAGE', communityId, messageId: id }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d?.ok) toast.success(tr("Pin added. You find it in Manage."));
      else toast.error(serverWords(d?.error, tr("The pin was not added. Try again."), tr));
    } catch {
      toast.error(tr("This device could not reach the server. Check your connection and try again."));
    }
  };

  openControl.current = async (msg: string) => {
    try {
      const res = await f(`/api/chat/communities/${encodeURIComponent(communityId)}/posts`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ content: msg, clientId: `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, ...(activeChannel ? { channelId: activeChannel.id } : {}) }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d?.post?.id) { toast.error(serverWords(d?.error, tr("Not sent. Try again."), tr, { seconds: d?.waitSec ?? 0 })); return; }
      lastWrite.current = Date.now();
      setRawMsgs((prev) => (prev.some((m) => m.id === d.post.id) ? prev : [...prev, { id: d.post.id, content: d.post.content, authorAddress: d.post.authorAddress, createdAt: time(d.post) }]));
    } catch {
      toast.error(tr("This device could not reach the server. Check your connection and try again."));
    }
  };
  const removeOpenPost = async (id: string) => {
    try {
      const res = await f(`/api/chat/communities/${encodeURIComponent(communityId)}/posts?postId=${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'include', headers });
      if (res.ok || res.status === 404) { lastWrite.current = Date.now(); setPosts((prev) => prev.filter((p) => p.id !== id)); toast.success(tr("Post deleted for everyone.")); return; }
      const d = await res.json().catch(() => ({}));
      toast.error(serverWords(d?.error, tr("The post was not deleted. Try again."), tr));
    } catch {
      toast.error(tr("This device could not reach the server. Check your connection and try again."));
    }
  };
  const loadEarlier = async () => {
    const oldest = posts.find((p) => !p.state);
    if (!oldest || earlier.busy) return;
    setEarlier((e) => ({ ...e, busy: true }));
    const el = scroller.current;
    const fromEnd = el ? el.scrollHeight - el.scrollTop : 0;
    try {
      const q = new URLSearchParams({ before: new Date(time(oldest)).toISOString(), ...(activeChannel ? { channelId: activeChannel.id } : {}) });
      const channel = activeChannel?.id ?? null;
      const res = await f(`/api/chat/communities/${encodeURIComponent(communityId)}/posts?${q}`, { headers, credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      if (channelNow.current !== channel) return;
      takeOpenPage(await res.json(), true);
      // The post being read stays where it is; the earlier ones appear above it.
      requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - fromEnd; });
    } catch {
      setEarlier((e) => ({ ...e, busy: false }));
      toast.error(tr("The posts could not be loaded. Check your connection and try again."));
    }
  };
  // New posts, reactions and votes: the server says "ask again" (lib/events); a poll every 5 s covers a stream that is down.
  useEffect(() => {
    if (!openOn) return;
    const ask = () => { if (typeof document === 'undefined' || document.visibilityState === 'visible') void fetchPosts(); };
    const off = userEvents.on('community', ask);
    const timer = setInterval(() => { if (!userEvents.isLive()) ask(); }, 5_000);
    document.addEventListener('visibilitychange', ask);
    return () => { off(); clearInterval(timer); document.removeEventListener('visibilitychange', ask); };
  }, [openOn, fetchPosts]);

  /** A wallet tapped in a post: the member's profile, or a copy of the address for anyone else. */
  const openWallet = (a: string) => {
    const k = a.toLowerCase();
    if (memberSet.has(k)) setOpenMember(k);
    else void copy(k, 'Wallet address copied');
  };

  const menuItems = (p: Shown): MenuItem[] => {
    const addr = (p.authorAddress || '').toLowerCase();
    const mine = addr === me;
    const items: MenuItem[] = [{ label: tr("Copy text"), icon: <Copy size={16} strokeWidth={1.9} />, onSelect: () => copy(postText(p), 'Text copied.') }];
    if (/^0x[0-9a-f]{40}$/.test(addr)) {
      items.push({ label: mine ? 'Copy your wallet' : 'Copy wallet address', icon: <Wallet size={16} strokeWidth={1.9} />, onSelect: () => copy(addr, 'Wallet address copied.') });
      if (!mine && onMessage) items.push({ label: tr("Message privately"), icon: <MessageCircle size={16} strokeWidth={1.9} />, onSelect: () => onMessage(addr) });
    }
    if (live && !readOnly && !p.state && !p.id.startsWith('local-')) {
      items.unshift({ label: tr("Reply"), icon: <CornerUpRight size={16} strokeWidth={1.9} />, onSelect: () => { setReplyTo({ id: p.id, snippet: plainSnippet(postText(p)) }); field.current?.focus(); } });
      items.push({ label: tr("React"), icon: <SmilePlus size={16} strokeWidth={1.9} />, onSelect: () => setReactFor(p.id) });
    }
    if (onForward && !p.state) items.push({ label: tr("Forward to a chat"), icon: <Forward size={16} strokeWidth={1.9} />, onSelect: () => onForward(unwrap(postText(p)).body) });
    if (mayPin && !p.state && !p.id.startsWith('local-')) items.push({ label: tr("Pin"), icon: <Pin size={16} strokeWidth={1.9} />, onSelect: () => pin(p.id) });
    if (openOn && !p.state && (mine || isPrivileged(myRank))) items.push({ label: tr("Delete for everyone"), icon: <Trash2 size={16} strokeWidth={1.9} />, onSelect: () => void removeOpenPost(p.id) });
    return items;
  };

  // In-community search runs on this device over decrypted posts; the query never leaves it.
  const shownPosts = useMemo(() => (query.trim() ? searchPosts(posts, query, nameFor) : posts), [posts, query, nameFor]);

  const title = name || 'Community';
  // Design 124: with several channels, the open one is the title and the community the line under it.
  const channelTitle = channels.length > 1 && activeChannel ? `#${activeChannel.name}` : null;
  const btn = 'min-h-[48px] min-w-[48px] px-4 rounded-2xl text-[18px] font-semibold flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#141900]/25';

  return (
    <section className="lg-canvas flex-1 flex h-full min-h-0 min-w-0" aria-label={title}>
      {/* Design 125: on a wide screen the channels are a column beside the open one, not tabs. */}
      {channels.length > 1 && <ChannelColumn channels={channels} activeId={activeChannel?.id ?? null} onPick={setActiveChannelId} />}
      <div className="flex-1 flex flex-col h-full min-h-0 min-w-0">
      <header className="lg-bar relative z-20 shrink-0 flex items-center gap-2 px-3 sm:px-5 py-3">
        <button type="button" onClick={onBack} className={`${btn} lg-pill px-3 rounded-full`} style={{ color: INK }} aria-label={tr("Back to your communities")}>
          <span aria-hidden="true" className="text-[22px] leading-none">‹</span>
          <span className="hidden sm:inline">{tr("Back")}</span>
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-[21px] sm:text-[22px] font-semibold leading-tight truncate" style={{ color: INK }}>{channelTitle ?? title}</h1>
          {channelTitle ? (
            <p className="text-[16px] leading-snug truncate" style={{ color: INK_SOFT }}>{members !== null ? `${title} · ${members === 1 ? tr("1 member") : tr("{members} members", { members })}` : title}</p>
          ) : members !== null && (
            <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>{members === 1 ? tr("1 member") : tr("{members} members", { members })}</p>
          )}
        </div>
        <button type="button" onClick={() => { setSearchOpen((o) => !o); setQuery(''); }} className={`${btn} lg-pill px-3 rounded-full`} style={{ color: INK }} aria-label={tr("Search in this community")} aria-pressed={searchOpen} title={tr("Search in this community")}>
          <Search size={21} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setPanel('media')} className={`${btn} lg-pill px-3 rounded-full`} style={{ color: INK }} aria-label={tr("Shared media")} title={tr("Shared media")}>
          <Images size={21} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setPanel('members')} className={`${btn} lg-pill px-3 rounded-full`} style={{ color: INK }} aria-label={tr("Members")} title={tr("Members")}>
          <Users size={21} strokeWidth={1.9} aria-hidden="true" />
        </button>
        {/* On a phone Manage is its icon, so the channel's name fits beside the four buttons (design 124). */}
        <button type="button" onClick={onManage} className={`${btn} lg-pill px-3 sm:px-4 rounded-full`} style={{ color: INK }} aria-label={tr("Manage")} title={tr("Manage")}>
          <Settings2 size={21} strokeWidth={1.9} aria-hidden="true" className="sm:hidden" />
          <span className="hidden sm:inline">{tr("Manage")}</span>
        </button>
      </header>
      {channels.length > 1 && (
        <nav className="lg-bar relative z-10 shrink-0 min-[1280px]:hidden" aria-label={tr("Channels")}>
          <ScrollRow rowClassName="items-center gap-2 px-3 sm:px-5 py-2">
          {channels.map((ch) => {
            const on = ch.id === activeChannel?.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => { if (!on) { setActiveChannelId(ch.id); } }}
                aria-pressed={on}
                data-active={on || undefined}
                className={`shrink-0 min-h-[44px] px-4 rounded-full text-[16px] font-semibold whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-[#141900]/25 ${on ? 'bg-[#141900] lg-ink text-white' : 'lg-recessed text-[#141900] hover:bg-[#e8e8e6]'}`}
              >
                #{ch.name}
              </button>
            );
          })}
          </ScrollRow>
        </nav>
      )}
      {searchOpen && (
        <div className="lg-bar relative z-10 shrink-0 flex items-center gap-2 px-3 sm:px-5 py-2">
          <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setSearchOpen(false); setQuery(''); } }}
            placeholder={tr("Search posts, files and people")} aria-label={tr("Search in this community")}
            className="flex-1 min-w-0 h-11 px-4 rounded-full lg-recessed outline-none text-[16px]" style={{ color: INK }} />
          {query && <span className="text-[14px] tabular-nums shrink-0" style={{ color: INK_SOFT }} role="status">{tr("{count} found", { count: shownPosts.length })}</span>}
        </div>
      )}
      {pinShown && !query.trim() && (
        <button type="button" onClick={openPin} data-testid="pinned-bar"
          className="lg-bar relative z-10 shrink-0 w-full flex items-center gap-3 px-3 sm:px-5 py-2 text-left hover:bg-black/[0.03]"
          aria-label={pins.length > 1 ? tr("Pinned post {n} of {count}. Go to it", { n: (pinAt % pins.length) + 1, count: pins.length }) : tr("Pinned post. Go to it")}>
          <span className="flex flex-col gap-0.5 self-stretch py-0.5" aria-hidden="true">
            {(pins.length > 1 ? pins.slice(0, 4) : [pinShown]).map((p, i) => (
              <span key={p.id} className={`w-[3px] flex-1 rounded-full ${i === pinAt % Math.min(pins.length, 4) ? 'bg-[#141900]' : 'bg-[#d3d4ce]'}`} />
            ))}
          </span>
          <Pin size={17} strokeWidth={1.9} className="shrink-0" style={{ color: INK }} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-semibold" style={{ color: INK }}>{pins.length > 1 ? tr("Pinned post {n} of {count}", { n: (pinAt % pins.length) + 1, count: pins.length }) : tr("Pinned post")}</span>
            <span className="block text-[15px] truncate" style={{ color: INK_SOFT }}>{(pinShown.title && !DEFAULT_TITLE.test(pinShown.title.trim()) ? pinShown.title.trim() : '') || plainSnippet(unwrap(postText(pinShown)).body) || pinShown.title || tr("Message")}</span>
          </span>
        </button>
      )}
      {panel === 'media' && (
        <CommunityMediaSheet posts={posts.filter((p) => !p.state).map((p) => ({ id: p.id, content: postText(p), authorAddress: p.authorAddress, createdAt: p.createdAt }))} messages={rawMsgs} title={title} onClose={() => setPanel(null)} />
      )}
      {panel === 'members' && (
        <MembersPanel people={{ communityId, ownerAddress, members: memberRows ?? [] }} me={me} nameFor={nameFor} onOpen={(a) => setOpenMember(a)} onClose={() => setPanel(null)} />
      )}
      {openMember && (
        <MemberSheet
          people={{ communityId, ownerAddress, members: memberRows ?? [] }}
          address={openMember}
          me={me}
          nameFor={nameFor}
          communityName={name || undefined}
          onClose={() => setOpenMember(null)}
          onMessage={onMessage}
          onPay={onPay}
          onChanged={() => { setPeopleKey((k) => k + 1); fetchCommunity(); }}
        />
      )}
      {articleOpen && (
        <React.Suspense fallback={null}>
          <ArticleEditor draftKey={`community:${communityId}`} encrypted={!!mlsGroup} whoReads={openOn ? tr(OPEN_VISIBILITY_SENTENCE) : undefined} onClose={() => setArticleOpen(false)} onSend={(message) => { void submit(message); return true; }} />
        </React.Suspense>
      )}
      {pollOpen && live && (
        <PollComposer onClose={() => setPollOpen(false)} onSend={(encoded) => { setPollOpen(false); void submit(encoded); }} />
      )}

      {moderation && <div className="shrink-0 px-4 sm:px-6 pt-3"><ModerationBanner community={moderation} isAdmin={isAdmin} /></div>}
      <p className="shrink-0 px-4 sm:px-6 py-3 text-[18px] leading-snug lg-card" style={{ color: INK }} role="note">
        {tr(mlsGroup ? MLS_VISIBILITY_SENTENCE : openOn ? OPEN_VISIBILITY_SENTENCE : readOnly ? LEGACY_VISIBILITY_SENTENCE : VISIBILITY_SENTENCE)}
      </p>

      <div className="relative flex-1 min-h-0 flex flex-col">
      <div ref={scroller} onScroll={onListScroll} className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-4 sm:px-6 py-4" data-testid="community-posts">
        {load === 'loading' && posts.length === 0 && (
          <p className="text-[18px] py-10 text-center" style={{ color: INK_SOFT }} role="status">{tr("Loading the posts…")}</p>
        )}
        {load === 'waiting' && posts.length === 0 && (
          <div className="py-10 text-center" role="status" data-testid="mls-waiting">
            <p className="text-[18px] leading-snug" style={{ color: INK }}>{tr("You are in. The posts here are end-to-end encrypted: they appear as soon as another of your devices or a member's device adds this one, together with recent posts from before. You can already write below.")}</p>
            {communityLoaded && myRank === null && !about.isPrivate && (
              <button type="button" disabled={joining} onClick={() => void joinCommunity()} className={`${btn} mx-auto mt-4 bg-[#141900] lg-ink text-white hover:bg-[#292e17] disabled:opacity-60`}>
                {joining ? tr("Joining...") : tr("Join community")}
              </button>
            )}
            <button type="button" onClick={() => { void checkAccess(); }} disabled={checking} aria-busy={checking} className={`${btn} mx-auto mt-4 lg-pill rounded-full disabled:opacity-60`} style={{ color: INK }}>
              {checking ? tr("Checking…") : tr("Check encrypted access now")}
            </button>
            {!xmtpClient && (
              <p className="mt-3 text-[16px] leading-snug" style={{ color: INK_SOFT }}>{tr("Encrypted messaging is still starting on this device. Try again in a few seconds.")}</p>
            )}
          </div>
        )}
        {load === 'error' && posts.length === 0 && (
          <div className="py-10 text-center" role="alert">
            <p className="text-[18px] leading-snug" style={{ color: INK }}>{tr("The posts could not be loaded. Check your connection and try again.")}</p>
            <button type="button" onClick={() => { setLoad('loading'); fetchingPosts.current = null; if (!communityLoaded) void fetchCommunity(); void fetchPosts(); }} className={`${btn} mx-auto mt-4 bg-[#141900] lg-ink text-white hover:bg-[#292e17]`}>{tr("Try again")}</button>
          </div>
        )}
        {load === 'ready' && posts.length === 0 && (
          <div className="py-10 text-center">
            <p className="text-[18px] leading-snug" style={{ color: INK }}>{readOnly ? tr("There are no old posts in this community.") : tr("No posts yet. Write the first one below.")}</p>
          </div>
        )}
        {historyPendingUntil > 0 && load === 'ready' && (
          <p className="max-w-[720px] mx-auto mb-3 text-[15px] leading-snug text-center" style={{ color: INK_SOFT }} role="status" data-testid="mls-history-pending">{tr("Earlier posts are on their way from members' devices.")}</p>
        )}
        {spam.size > 0 && (
          <p className="max-w-[720px] mx-auto mb-3 text-[15px] leading-snug text-center" style={{ color: INK_SOFT }} role="note">{tr("The spam filter hid {count} posts in this community.", { count: spam.size })}</p>
        )}
        {openOn && earlier.more && !query.trim() && posts.length > 0 && (
          <button type="button" onClick={() => void loadEarlier()} disabled={earlier.busy} aria-busy={earlier.busy} className={`${btn} mx-auto mb-4 lg-pill rounded-full disabled:opacity-60`} style={{ color: INK }}>
            {earlier.busy ? tr("Loading…") : tr("Show earlier posts")}
          </button>
        )}
        <ol className="flex flex-col gap-4 max-w-[720px] mx-auto">
          {shownPosts.filter((p) => !spam.has(p.id)).map((p) => {
            const label = authorLabel(p, me, nameFor);
            // Our own words are translated; a person's name never is.
            const author = label.mine || label.name === 'A member' ? { ...label, name: tr(label.name) } : label;
            const divider = !query.trim() && p.id === firstUnread ? (
              <li key={`unread-${p.id}`} id={`unread-${chanKey}`} className="flex items-center gap-3 py-1" aria-label={tr("New posts")}>
                <span className="h-px flex-1 bg-[#d3d4ce]" aria-hidden="true" />
                <span className="text-[15px] font-semibold" style={{ color: INK }}>{tr("New posts")}</span>
                <span className="h-px flex-1 bg-[#d3d4ce]" aria-hidden="true" />
              </li>
            ) : null;
            const text = postText(p);
            const heading = p.title && !DEFAULT_TITLE.test(p.title.trim()) ? p.title.trim() : '';
            const when = p.state !== 'sending' && p.state !== 'failed' ? whenLabel(p.createdAt, tr) : '';
            return (
              <React.Fragment key={p.id}>{divider}<PostItem
                key={p.id}
                anchor={`post-${p.id}`}
                failed={p.state === 'failed'}
                mine={author.mine}
                mentionsMe={!author.mine && mentionsMe(text, me)}
                flash={flashId === p.id}
                label={tr("Post by {name}", { name: author.name })}
                onMenu={(at) => setMenu({ at, post: p })}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isWalletAddress(p.authorAddress) ? (
                    <button type="button" onClick={() => setOpenMember(p.authorAddress!.toLowerCase())} className="shrink-0 flex items-center justify-center leading-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#141900]" style={{ borderRadius: AVATAR_RADIUS }} aria-label={tr("Profile of {name}", { name: author.name })}>
                      <UserAvatar address={p.authorAddress} size={36} />
                    </button>
                  ) : (
                  <span
                    className="w-9 h-9 flex items-center justify-center text-[14px] font-semibold shrink-0 select-none"
                    style={{ borderRadius: AVATAR_RADIUS, ...tintFor(p.authorAddress) }}
                    aria-hidden="true"
                  >
                    {initials(author.mine ? '' : author.name, p.authorAddress)}
                  </span>
                  )}
                  <p className="min-w-0 flex-1 text-[16px] leading-tight">
                    {isWalletAddress(p.authorAddress)
                      ? <button type="button" onClick={() => setOpenMember(p.authorAddress!.toLowerCase())} className="font-semibold hover:underline underline-offset-2 text-left" style={{ color: INK }}>{author.name}</button>
                      : <span className="font-semibold" style={{ color: INK }}>{author.name}</span>}
                    {isWalletAddress(p.authorAddress) ? <GoldTickFor address={p.authorAddress} size={15} className="ml-1" /> : null}
                    {author.wallet ? <span className="ml-1.5 tabular-nums" style={{ color: INK_SOFT }}>{author.wallet}</span> : null}
                    {when ? <span className="block text-[15px] mt-0.5" style={{ color: INK_SOFT }}>{when}</span> : null}
                    {p.relayed ? <span className="block text-[12.5px] mt-0.5" style={{ color: INK_SOFT }} title={tr("Sent before you joined. Shared with you, encrypted, by a member's device.")}>{tr("Restored history")}</span> : null}
                  </p>
                </div>
                {heading && <p className="text-[19px] font-semibold mt-2" style={{ color: INK }}>{heading}</p>}
                {(() => {
                  const u = unwrap(text);
                  const r = reactions.get(p.id);
                  return (
                    <>
                      {u.forwardedFrom && <p className="mt-2 text-[13.5px] italic" style={{ color: INK_SOFT }}>{tr("Forwarded from {from}", { from: u.forwardedFrom })}</p>}
                      {u.reply && (
                        <button type="button" onClick={() => jumpTo(u.reply!.id)}
                          className="mt-2 w-full text-left border-l-[3px] border-[#141900] lg-recessed rounded-r-xl px-3 py-1.5 text-[14.5px] truncate" style={{ color: INK_SOFT }}>
                          {u.reply.snippet || tr("Message")}
                        </button>
                      )}
                      <PostBody content={u.body} author={p.authorAddress} messages={rawMsgs} me={me} onVote={live && !readOnly && myRank !== null ? sendControl : undefined} nameFor={memberName} onMember={openWallet} />
                      {(r || reactFor === p.id) && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {r && [...r.counts].map(([emoji, n]) => (
                            <button key={emoji} type="button" disabled={!live || readOnly} onClick={() => void sendControl(r.mine === emoji ? encodeUnreact(p.id) : encodeReaction(p.id, emoji))}
                              className={`icon-btn lg-pill h-8 px-2.5 rounded-full text-[14px] inline-flex items-center gap-1 ${r.mine === emoji ? 'ring-1 ring-[#141900]' : ''}`} aria-pressed={r.mine === emoji}>
                              <span>{emoji}</span><span className="tabular-nums text-[13px]" style={{ color: INK }}>{n}</span>
                            </button>
                          ))}
                          {reactFor === p.id && (
                            <span className="icon-btn inline-flex items-center gap-0.5 h-9 px-1.5 rounded-full lg-sheet" role="group" aria-label={tr("React")}>
                              {QUICK_REACTIONS.map((e) => (
                                <button key={e} type="button" onClick={() => { setReactFor(null); void sendControl(r?.mine === e ? encodeUnreact(p.id) : encodeReaction(p.id, e)); }} className="icon-btn w-8 h-8 grid place-items-center rounded-full text-[18px] hover:bg-black/[0.05]" aria-label={e}>{e}</button>
                              ))}
                              <button type="button" onClick={() => setReactFor(null)} className="icon-btn w-8 h-8 grid place-items-center rounded-full hover:bg-black/[0.05]" aria-label={tr("Close")}><X size={15} /></button>
                            </span>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
                {query.trim() && !p.state && (
                  <button type="button" onClick={() => jumpTo(p.id)} className="mt-2 text-[15px] font-semibold underline underline-offset-2" style={{ color: INK }}>{tr("Show in the conversation")}</button>
                )}
                {p.state === 'sending' && <p className="text-[16px] mt-2" style={{ color: INK_SOFT }} role="status">{tr("Sending…")}</p>}
                {p.state === 'queued' && <p className="text-[16px] mt-2" style={{ color: INK_SOFT }} role="status" data-testid="queued-status">{openOn ? tr("Waiting for a connection. It is sent when you are back online.") : tr(access.queued)} {typeof indexedDB === 'undefined' ? tr("Keep this tab open until it is sent.") : tr("It is kept on this device until then.")}</p>}
                {p.state === 'failed' && (
                  <div className="mt-2" role="alert">
                    <p className="text-[17px] font-semibold leading-snug" style={{ color: DANGER }}>{p.error ? tr(p.error) : null}</p>
                    <div className="flex flex-wrap gap-2 mt-2">
                      <button type="button" onClick={() => submit(text, p.id)} className={`${btn} bg-[#141900] lg-ink text-white hover:bg-[#292e17]`}>{tr("Try again")}</button>
                      <button type="button" onClick={() => dismiss(p.id)} className={`${btn} lg-pill rounded-full`} style={{ color: INK }}>{tr("Remove")}</button>
                    </div>
                    {p.unreachable && canRestore && (
                      <div className="mt-3">
                        <p className="text-[16px] leading-snug" style={{ color: INK_SOFT }}>{tr("No device can reach this channel's encrypted group. Restoring it creates a new encrypted group with every member, and sends this post. Earlier posts stay on the devices that have them.")}</p>
                        <button type="button" disabled={restoring} onClick={() => restoreAndSend(p.id, text)} className={`${btn} mt-2 rounded-full bg-[#141900] lg-ink text-white hover:bg-[#292e17] disabled:opacity-60`}>{restoring ? tr("Restoring…") : tr("Restore the channel")}</button>
                      </div>
                    )}
                  </div>
                )}
              </PostItem></React.Fragment>
            );
          })}
        </ol>
        {menu && <ContextMenu at={menu.at} items={menuItems(menu.post)} label={tr("Post actions")} onClose={() => setMenu(null)} />}
        <div ref={listEnd} />
      </div>
      {/* Mentions of you not read yet: one tap each, oldest first. */}
      {unreadMentions.length > 0 && (
        <button type="button" onClick={nextMention} data-testid="next-mention"
          className={`absolute right-4 sm:right-6 ${!atBottom && posts.length > 0 ? 'bottom-[76px]' : 'bottom-4'} z-10 min-w-[48px] h-12 px-3 rounded-full lg-pill flex items-center justify-center gap-1.5 shadow-[0_6px_20px_rgba(20,25,0,0.16)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#141900]/25`}
          style={{ color: INK }}
          aria-label={tr("{count} mentions of you. Go to the next one", { count: unreadMentions.length })}>
          <span className="min-w-[24px] h-6 px-1.5 rounded-full bg-[#c8fa00] text-[#141900] text-[14px] font-semibold tabular-nums flex items-center justify-center">{unreadMentions.length > 99 ? '99+' : unreadMentions.length}</span>
          <AtSign size={21} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
      {/* Reading higher up: one button back to the newest post, with what arrived meanwhile. */}
      {!atBottom && posts.length > 0 && (
        <button
          type="button"
          onClick={goToLatest}
          data-testid="go-to-latest"
          className="absolute right-4 sm:right-6 bottom-4 z-10 min-w-[48px] h-12 px-3 rounded-full lg-pill flex items-center justify-center gap-1.5 shadow-[0_6px_20px_rgba(20,25,0,0.16)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#141900]/25"
          style={{ color: INK }}
          aria-label={newBelow > 0 ? tr("{count} new posts. Go to the latest post", { count: newBelow }) : tr("Go to the latest post")}
        >
          {newBelow > 0 && <span className="lg-ink min-w-[24px] h-6 px-1.5 rounded-full bg-[#141900] text-white text-[14px] font-semibold tabular-nums flex items-center justify-center">{newBelow > 99 ? '99+' : newBelow}</span>}
          <ArrowDown size={22} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
      <p className="sr-only" role="status" aria-live="polite">{newBelow > 0 ? tr("{count} new posts below", { count: newBelow }) : ''}</p>
      </div>

      {readOnly ? (
        <div
          className="lg-bar shrink-0 px-4 sm:px-6 pt-4 pb-[max(16px,env(safe-area-inset-bottom))]"
          role="region"
          aria-label={tr(READ_ONLY_TITLE)}
          data-testid="legacy-read-only"
        >
          <div className="max-w-[720px] mx-auto">
            <h2 className="text-[19px] font-semibold leading-snug" style={{ color: INK }}>{tr(READ_ONLY_TITLE)}</h2>
            <p className="text-[18px] leading-snug mt-1" style={{ color: INK }}>{tr(READ_ONLY_SENTENCE)}</p>
            {successorId ? (
              <>
                <p className="text-[18px] leading-snug mt-3" style={{ color: INK }}>{tr("It continues as a new community where posts are end-to-end encrypted and our server does not store them. Joining is your choice.")}</p>
                <button type="button" onClick={follow} disabled={moving === 'working'} className={`${btn} mt-3 px-6 bg-[#141900] lg-ink text-white hover:bg-[#292e17] disabled:bg-[#e8e8e6] disabled:text-[#4b4f3b]`}>
                  {moving === 'working' ? tr("Joining…") : tr("Join the encrypted community")}
                </button>
              </>
            ) : isAdmin ? (
              moving === 'idle' ? (
                <button type="button" onClick={() => { setMoveError(''); setMoving('confirm'); }} className={`${btn} mt-3 px-6 bg-[#141900] lg-ink text-white hover:bg-[#292e17]`}>
                  {tr("Re-create it end-to-end encrypted")}
                </button>
              ) : (
                <div className="mt-3" data-testid="legacy-recreate-confirm">
                  <p className="text-[18px] leading-snug" style={{ color: INK }}>{tr("A new community starts with the same name, and its posts are end-to-end encrypted. Members are not added for them: each one sees a button here to join. Old posts are not copied.")}</p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    <button type="button" onClick={recreate} disabled={moving === 'working'} className={`${btn} px-6 bg-[#141900] lg-ink text-white hover:bg-[#292e17] disabled:bg-[#e8e8e6] disabled:text-[#4b4f3b]`}>
                      {moving === 'working' ? tr("Creating…") : tr("Create the encrypted community")}
                    </button>
                    <button type="button" onClick={() => setMoving('idle')} disabled={moving === 'working'} className={`${btn} lg-pill rounded-full`} style={{ color: INK }}>{tr("Cancel")}</button>
                  </div>
                </div>
              )
            ) : (
              <p className="text-[18px] leading-snug mt-3" style={{ color: INK_SOFT }}>{tr("An owner or admin can re-create it end-to-end encrypted. You will then see a button here to join.")}</p>
            )}
            {moveError && <p className="text-[17px] font-semibold leading-snug mt-2" style={{ color: DANGER }} role="alert">{moveError}</p>}
          </div>
        </div>
      ) : (
      <form
        className="lg-composer-row shrink-0 px-3 sm:px-6 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]"
        onSubmit={(e) => { e.preventDefault(); submit(draft); }}
      >
        <div className="max-w-[720px] mx-auto">
          {awaitingAccess && (
            <div className="lg-card mb-2 rounded-2xl px-3.5 py-3" role="status" aria-live="polite" data-testid="mls-access-card">
              <div className="flex items-start gap-3">
                <p className="flex-1 min-w-0 text-[14.5px] leading-snug" style={{ color: INK }} data-testid="mls-access-text" data-phase={access.phase}>
                  {tr(access.text, { seconds: access.waitedS })}
                </p>
                <button type="button" onClick={() => { void checkAccess(); }} disabled={checking || !online} aria-busy={checking}
                  className="lg-pill shrink-0 min-h-[40px] px-3.5 rounded-full text-[13.5px] font-semibold disabled:opacity-60" style={{ color: INK }}>
                  {checking ? tr("Checking…") : tr("Check access now")}
                </button>
              </div>
              {/* Progress as measured here: no guess about other devices, no animation. */}
              <ol className="mt-2.5 grid gap-1.5 text-[13.5px] leading-snug" data-testid="mls-access-steps">
                <AccessStep done label={tr("Member of this community")} />
                <AccessStep done={access.steps.asked} label={tr("Your other devices and members' devices asked to add this one")} />
                <AccessStep done={false} label={access.checkedS !== null ? tr("Encrypted channel: not added yet, checked {seconds} s ago", { seconds: access.checkedS }) : tr("Encrypted channel: not added yet")} />
              </ol>
              {/* What members' devices answered: the newest fact, never a guess. */}
              {answer.text && (
                <p className="mt-2 text-[13.5px] leading-snug font-medium" style={{ color: INK }} data-testid="mls-access-answer" data-outside={answer.outside ? '1' : '0'}>
                  {tr(answer.text, { seconds: answer.seconds, count: answer.count })}
                </p>
              )}
              {/* What decides the wait (R2): a device already in the channel has to be open. Said plainly. */}
              <p className="mt-2 text-[13.5px] leading-snug" style={{ color: INK_SOFT }} data-testid="mls-access-why">
                {tr(answer.outside && !answer.canRecreate ? "The owner or an admin can recreate this channel from this screen. Ask them to open it." : access.hint)}
              </p>
              {answer.canRecreate && (
                <div className="mt-2.5" data-testid="mls-recreate">
                  <p className="text-[13.5px] leading-snug" style={{ color: INK_SOFT }}>
                    {tr("You can recreate this channel: every member is added to a new encrypted channel at once. Posts of the old one stay on the devices that still have it.")}
                  </p>
                  <button type="button" onClick={() => { void recreateChannel(); }} disabled={restoring || !online} aria-busy={restoring}
                    className="mt-2 w-full min-h-[44px] rounded-full text-[14.5px] font-semibold text-white disabled:opacity-60" style={{ background: '#141900' }} data-testid="mls-recreate-button">
                    {restoring ? tr("Recreating…") : tr("Recreate the encrypted channel")}
                  </button>
                  {recreateError && <p className="mt-1.5 text-[13.5px]" style={{ color: '#c0362c' }} role="alert">{tr(recreateError)}</p>}
                </div>
              )}
            </div>
          )}
          <label htmlFor={`community-write-${communityId}`} className="block text-[15px] font-semibold mb-1.5 px-1" style={{ color: INK_SOFT }}>
            {tr("Write a post")}
          </label>
          {replyTo && (
            <div className="lg-card flex items-center gap-2 mb-2 border-l-[3px] border-[#141900] rounded-2xl pl-3 pr-1 py-1.5">
              <span className="flex-1 min-w-0 text-[14.5px] truncate" style={{ color: INK_SOFT }}>{tr("Replying to: {text}", { text: replyTo.snippet || tr("Message") })}</span>
              <button type="button" onClick={() => setReplyTo(null)} className="icon-btn w-9 h-9 grid place-items-center rounded-full hover:bg-black/[0.05]" aria-label={tr("Cancel reply")}><X size={16} /></button>
            </div>
          )}
          {!mayWrite && communityLoaded && myRank === null && !about.isPrivate && (
            <button type="button" disabled={joining} onClick={() => void joinCommunity()} className="mb-2 w-full min-h-[44px] rounded-2xl bg-[#141900] lg-ink text-white text-[15px] font-semibold disabled:opacity-50">{joining ? tr("Joining...") : tr("Join community")}</button>
          )}
          {!mayWrite && communityLoaded && myRank === null && about.isPrivate && (
            <p className="mb-2 text-[16px] leading-snug" style={{ color: INK_SOFT }} role="note">{tr("Only members can post here.")}</p>
          )}
          {!mayWrite && (!communityLoaded || myRank !== null) && (
            <p className="mb-2 text-[16px] leading-snug" style={{ color: INK_SOFT }} role="note">{tr("Only the owner, admins and moderators can post in this community.")}</p>
          )}
          {live && rules.slowModeSeconds > 0 && !isPrivileged(myRank) && (
            slowLeft > 0 ? (
              <p className="mb-2 text-[15px] leading-snug text-center tabular-nums" style={{ color: INK_SOFT }} role="status" data-testid="slow-mode-wait">{tr("Slow mode: you can post again in {time}", { time: formatWait(slowLeft) })}</p>
            ) :
            <p className="mb-2 text-[15px] leading-snug" style={{ color: INK_SOFT }}>{tr("Slow mode: one post every {time}.", { time: rules.slowModeSeconds >= 3600 ? tr('1 hour') : rules.slowModeSeconds >= 60 ? tr('{n} min', { n: rules.slowModeSeconds / 60 }) : tr('{n} s', { n: rules.slowModeSeconds }) })}</p>
          )}
          <div className="relative">
          {mention && mentionList.length > 0 && (
            <ul id={`mention-list-${communityId}`} role="listbox" aria-label={tr("Mention a member")} data-testid="mention-list"
              className="absolute bottom-full left-0 right-0 mb-2 z-30 lg-sheet rounded-2xl p-1.5 max-h-[280px] overflow-y-auto overscroll-contain list-none m-0 shadow-[0_12px_32px_rgba(20,25,0,0.16)]">
              {mentionList.map((c, i) => (
                <li key={c.address} id={`mention-${communityId}-${i}`} role="option" aria-selected={i === mentionRow}>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickMention(c)} onMouseEnter={() => setMentionRow(i)}
                    className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left ${i === mentionRow ? 'bg-black/[0.06]' : ''}`}>
                    <UserAvatar address={c.address} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 text-[16px] font-semibold min-w-0" style={{ color: INK }}><span className="truncate">{c.name}</span><GoldTickFor address={c.address} size={14} /></span>
                      <span className="block text-[13px] font-mono" style={{ color: INK_SOFT }}>{shortWallet(c.address)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <textarea
            disabled={!mayWrite}
            id={`community-write-${communityId}`}
            ref={field}
            value={draft}
            onChange={onDraftChange}
            onKeyDown={onDraftKey}
            onBlur={() => setTimeout(() => setMention(null), 120)}
            rows={2}
            maxLength={8000}
            data-allow-context
            role="combobox"
            aria-expanded={!!mention && mentionList.length > 0}
            aria-controls={`mention-list-${communityId}`}
            aria-autocomplete="list"
            aria-activedescendant={mention && mentionList.length ? `mention-${communityId}-${mentionRow}` : undefined}
            placeholder={slowLeft > 0 ? tr("Wait {time}", { time: formatWait(slowLeft) }) : channelTitle ? tr("Message in {channel}", { channel: channelTitle }) : tr("Write your message here")}
            className="lg-composer w-full rounded-[24px] outline-none px-5 py-3 text-[18px] leading-relaxed resize-none placeholder:text-[#626554]"
            style={{ color: INK }}
          />
          </div>
          {/* Attach (same pipeline as private chats) and Poll exist in encrypted and in open communities,
              not in the old read-only ones; Send is always last. */}
          <div className="flex items-center gap-2 mt-2">
            {live && (
              <>
                <input ref={filePick} type="file" className="hidden" multiple onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; void attachFiles(fs); }} />
                <button type="button" onClick={() => filePick.current?.click()} disabled={!!attaching} className={`${btn} icon-btn lg-orb px-3 rounded-full disabled:opacity-50`} style={{ color: INK }} aria-label={tr("Attach photos or files")} title={tr("Attach photos or files")}>
                  <Paperclip size={21} strokeWidth={1.9} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => void (rec ? stopVoice() : startVoice())} disabled={!!attaching && !rec}
                  className={`${btn} icon-btn px-3 rounded-full ${rec ? 'bg-[#fdeeec] text-[#c0362c]' : 'lg-orb'} disabled:opacity-50`} style={rec ? undefined : { color: INK }}
                  aria-label={rec ? tr("Stop and send voice message") : tr("Record a voice message")} title={rec ? tr("Stop and send voice message") : tr("Record a voice message")} aria-pressed={!!rec}>
                  {rec ? <Square size={18} strokeWidth={2.2} aria-hidden="true" /> : <Mic size={21} strokeWidth={1.9} aria-hidden="true" />}
                  {rec && <span className="tabular-nums text-[15px]">{Math.floor(recSecs / 60)}:{String(recSecs % 60).padStart(2, '0')}</span>}
                </button>
                <button type="button" onClick={() => { if (allowed('poll')) setPollOpen(true); }} className={`${btn} lg-pill px-3 rounded-full`} style={{ color: INK }} aria-label={tr("Create a poll")} title={tr("Create a poll")}>
                  <BarChart3 size={21} strokeWidth={1.9} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => setArticleOpen(true)} className={`${btn} lg-pill px-3 rounded-full`} style={{ color: INK }} aria-label={tr("Write an article")} title={tr("Write an article")}>
                  <BookOpen size={21} strokeWidth={1.9} aria-hidden="true" />
                </button>
                {attaching && <span className="text-[14px] truncate" style={{ color: INK_SOFT }} role="status">{attaching}</span>}
              </>
            )}
            <button type="submit" disabled={!draft.trim()} className={`${btn} ml-auto px-6 rounded-full bg-[#141900] lg-ink text-white hover:bg-[#292e17] disabled:bg-[#e8e8e6] disabled:text-[#4b4f3b]`}>
              {tr("Send")}
            </button>
          </div>
        </div>
      </form>
      )}
      </div>
      {/* Design 125: who runs the community, from the member list the Members panel already shows (the
          server gives it to members only); a tap opens their profile. */}
      {memberRows && memberRows.length > 0 && <StaffColumn people={{ ownerAddress, members: memberRows }} me={me} nameFor={memberName} onOpen={setOpenMember} />}
    </section>
  );
}

/** One post. Right click, or a long press on a touch screen, opens its actions. */
function PostItem({ anchor, failed, mine, mentionsMe, flash, label, onMenu, children }: { anchor?: string; failed: boolean; mine: boolean; mentionsMe?: boolean; flash?: boolean; label: string; onMenu: (at: MenuAt) => void; children: React.ReactNode }) {
  const { handlers } = useContextMenuTrigger(onMenu);
  return (
    <li
      {...handlers}
      id={anchor}
      aria-label={label}
      data-mentions-me={mentionsMe || undefined}
      className={`lg-card rounded-2xl px-4 py-3 scroll-mt-24 transition-shadow duration-500 ${failed ? 'ring-1 ring-[#a82e25] bg-[#fdeeec]' : mentionsMe ? 'ring-1 ring-[#c8fa00] bg-[#faffe6] shadow-[inset_3px_0_0_#c8fa00]' : mine ? 'ring-1 ring-[#faffe6] bg-[#faffe6]' : ''} ${flash ? 'ring-2 !ring-[#141900] shadow-[0_0_0_6px_rgba(20,25,0,0.08)]' : ''}`}
      style={{ WebkitTouchCallout: 'none' }}
    >
      {children}
    </li>
  );
}

function time(p: ReaderPost): number {
  const t = p.createdAt === undefined ? 0 : new Date(p.createdAt).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/** One line of the access card: a gold tick when done, an empty ring when not. */
function AccessStep({ done, label }: { done: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2.5" data-done={done ? 'true' : 'false'}>
      <span
        aria-hidden
        className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full"
        style={done ? { background: '#c8fa00' } : { border: '1.5px solid #b6b8b0' }}
      >
        {done && <svg width="10" height="10" viewBox="0 0 12 12"><path d="M2.5 6.3l2.3 2.3L9.5 3.8" fill="none" stroke="#141900" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </span>
      <span style={{ color: done ? INK : INK_SOFT }}>{label}</span>
    </li>
  );
}
