/**
 * lib/communities/open.ts: public communities whose posts anyone signed in can read (operator's
 * decision, 22 December 2026; docs/communities/OPEN_COMMUNITIES.md).
 *
 * In an encrypted group only a device already inside can let another one in, so entering waited for
 * somebody to be online. A community that anyone may join is not a secret in the first place: its posts
 * are kept on our server, so people read what was said before and write at once, and Ledger Chat can
 * read them. Every screen of such a community says so. Private communities stay end-to-end encrypted.
 *
 *  - Chosen when the community is created; it never changes afterwards. An open community cannot be made
 *    private, because its posts were already readable, and an encrypted one is never opened.
 *  - The rules of the community (who may write, media, polls, links, slow mode) are applied by the
 *    server here, not only by the app.
 *  - Reactions and votes use the same texts as encrypted communities (interactions.ts), stored as
 *    `control` rows, so the reading screen is one and the same.
 *
 * OPEN_COMMUNITIES=off (server) stops new ones; those that exist keep working.
 */
import { checkPost, countLinks, effectivePermissions, isPrivileged, MODERATION_SETTINGS, type PostKind, type Rank, type SettingInfo } from './settings';
import { unwrap } from './interactions';
import { ARTICLE_PREFIX } from '@/lib/chat/article';

export const OPEN_VISIBILITY_SENTENCE = 'Public and not end-to-end encrypted: anyone on Ledger Chat can read this, and so can our server.';
export const OPEN_CODE = 'OPEN_COMMUNITY';
export const OPEN_STAYS_OPEN = 'This community is public and its posts could already be read by anyone, so it cannot be made private. Create a private community for encrypted posts.';

/** In an open community, approval decides who writes: anyone can read. The setting says so. */
export const OPEN_APPROVAL_HELP = 'People who open the invite link send a request instead of joining. They can read the community, but not write in it, until the owner or an admin approves them in Members. Personal invites skip this step.';
export const OPEN_MODERATION_SETTINGS: SettingInfo[] = MODERATION_SETTINGS.map((s) => (s.key === 'requireApproval' ? { ...s, help: OPEN_APPROVAL_HELP } : s));

export const isOpenCommunity = (c: { openPosts?: boolean | null; communityMls?: boolean | null } | null | undefined): boolean => !!c && c.openPosts === true && c.communityMls !== true;

export const openCreationAllowed = (v: string | undefined = process.env.OPEN_COMMUNITIES): boolean => String(v ?? '').trim().toLowerCase() !== 'off';

export const MAX_OPEN_POST = 10_000;
export const OPEN_PAGE = 100;
/** Reactions and votes sent along with a page of posts. */
export const OPEN_CONTROLS = 2_000;

/** What may be stored that is not a post. Anything else that starts like a control message is refused. */
const CONTROLS = [
  /^__REACT__[A-Za-z0-9_-]{1,64}__::[^\s]{1,32}$/u,
  /^__VOTE__[A-Za-z0-9_-]{1,64}__::\d{1,2}$/,
  /^__POLL_CLOSE__[A-Za-z0-9_-]{1,64}$/,
] as const;

export type OpenMessage = { ok: true; control: boolean; kind: PostKind } | { ok: false };

/** Post, reaction or vote; `ok: false` for a text only the app's own signals may use. */
export function classifyOpenMessage(content: string): OpenMessage {
  if (CONTROLS.some((r) => r.test(content))) return { ok: true, control: true, kind: 'text' };
  const { body } = unwrap(content);
  if (body.startsWith('__POLL__')) return { ok: true, control: false, kind: 'poll' };
  if (body.startsWith('__AUDIO__') || /^\s*\{\s*"type"\s*:\s*"hl\.(attachment|largefile)"/.test(body)) return { ok: true, control: false, kind: 'media' };
  // Payment requests, agreements and the like belong to a private chat; signals to the app.
  if (/^\s*\{\s*"type"\s*:\s*"hl\./.test(body)) return { ok: false };
  if (/^__[A-Z_]+/.test(body) && !body.startsWith(ARTICLE_PREFIX)) return { ok: false };
  return { ok: true, control: false, kind: 'text' };
}

export interface OpenDecision { ok: boolean; status: number; error?: string; waitSec?: number }

/** May this member write this now? The same rules the composer shows, decided by the server. */
export function mayWriteOpen(perms: unknown, rank: Rank | null, m: Extract<OpenMessage, { ok: true }>, content: string, lastOwnPostAt: number | null, now = Date.now()): OpenDecision {
  if (!rank) return { ok: false, status: 403, error: 'Only members can post here.' };
  if (m.control) return { ok: true, status: 200 }; // members always react and vote (settings.ts sendMessages)
  const p = effectivePermissions(perms as Record<string, unknown> | null);
  const c = checkPost(p, rank, m.kind, content, lastOwnPostAt, now);
  if (!c.ok) return { ok: false, status: c.waitSec ? 429 : 403, error: c.reason, ...(c.waitSec ? { waitSec: c.waitSec } : {}) };
  if (p.antiSpam && !isPrivileged(rank) && countLinks(unwrap(content).body) > 3) return { ok: false, status: 403, error: 'This community does not accept posts with more than 3 links.' };
  return { ok: true, status: 200 };
}
