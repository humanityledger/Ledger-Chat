/**
 * lib/communities/mls.ts — communities whose posts live in an XMTP MLS group (R-17, item 73).
 *
 * Design: docs/communities/MLS_MIGRATION.md. A community flagged `communityMls` (only the operator
 * flips it) keeps each channel's posts in an XMTP group whose id is stored on the channel
 * (`CommunityChannel.xmtpGroupId`). Our server then holds the community's metadata (name, members,
 * channels, invite codes) and never the posts: its post route answers 410 for these communities.
 *
 * Membership: the server decides who is a member (invite codes, approvals). Any member's client adds
 * the server's members who are not in the group yet (XMTP's default group policy lets members add),
 * so a person who joins while no admin is online can read as soon as any member opens the
 * community. Only an admin's client removes, from a complete member list. Removing a member starts
 * a new MLS epoch, so they cannot read what is posted afterwards.
 *
 * New communities start on MLS (24/11/2026): the creator's client makes the first channel's group,
 * with the creator only, before the community is created, and the server stores its id
 * (app/api/chat/communities/route.ts POST). Existing communities are not migrated.
 */

import { COMMUNITY_GROUP_MARK, isCommunityGroup } from './group-marker';
import { channelState, inboxesOf, isOwnChannel, noteMade, noteOwner, ownerOf } from './own-channel';
import { isSyncWaitError } from '@/lib/xmtp/syncErrors';
import {
  addGroupMember,
  createSecureGroup,
  getGroupMessages,
  removeGroupMember,
  resolveGroupForClient,
  runGroupSerial,
  sendGroupMessage,
} from '@/lib/xmtp/groups';

import { knownWords } from '@/lib/i18n/server-words';
import { membersComplete, reconcileMembers, serverMembers, type CommunityLike } from './mls-membership';
import { absorbHistory, buildCapsuleChunks, encodeHistoryRequest, takeSlot, type RawGroupMsg } from './mls-history-backfill';
export { isMlsCommunity, membersComplete, mlsGroupOf, reconcileMembers, serverMembers, type CommunityLike } from './mls-membership';

const ADDR = /^0x[0-9a-fA-F]{40}$/;
const normInst = (x: unknown): string => String(x ?? '').replace(/^0x/i, '').toLowerCase();

/** Waits for a sync at most `ms`; an error or a network that never answers does not hold the rest up. */
function bounded(p: unknown, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    Promise.resolve(p).then(() => undefined, () => undefined),
    new Promise<void>((resolve) => { timer = setTimeout(resolve, ms); }),
  ]).finally(() => { if (timer) clearTimeout(timer); });
}

async function checksumIdentifiers(list: readonly string[]): Promise<{ identifier: string; identifierKind: 'Ethereum' }[]> {
  try {
    const { getAddress } = await import('viem');
    return list.map((a) => ({ identifier: getAddress(a), identifierKind: 'Ethereum' as const }));
  } catch {
    return list.map((a) => ({ identifier: a, identifierKind: 'Ethereum' as const }));
  }
}

export interface GroupPost {
  id: string;
  senderInboxId: string;
  content: string;
  createdAt: number;
}

/**
 * Text posts of the group, oldest first. Non-text content (reactions, receipts) is left out.
 * `held`: only those already on this device, without asking the network.
 */
export async function readGroupPosts(client: any, groupId: string, opts: { held?: boolean } = {}): Promise<GroupPost[]> {
  const msgs = await getGroupMessages(client, groupId, opts);
  return msgs
    .filter((m: any) => {
      if (m?.deliveryStatus === 2 || m?.deliveryStatus === 'failed') return false;
      const c = m?.content;
      if (typeof c === 'string') return c.trim().length > 0;
      if (c && typeof c === 'object' && typeof c.text === 'string') return c.text.trim().length > 0;
      if (typeof m?.fallback === 'string') return m.fallback.trim().length > 0;
      return false;
    })
    .map((m: any) => {
      const c = m.content;
      const text = typeof c === 'string' ? c : (c?.text ?? m?.fallback ?? '');
      return {
        id: String(m.id),
        senderInboxId: String(m.senderInboxId ?? ''),
        content: String(text),
        createdAt: m.sentAtNs !== undefined ? Number(BigInt(m.sentAtNs) / 1_000_000n) : Date.now(),
      };
    })
    .sort((a: GroupPost, b: GroupPost) => a.createdAt - b.createdAt);
}

export async function postToGroup(client: any, groupId: string, text: string): Promise<string | undefined> {
  return sendGroupMessage(client, groupId, text);
}

/** Wallet addresses currently in the group, from the SDK's member list. */
export async function groupMemberAddresses(client: any, groupId: string): Promise<string[]> {
  const group = await resolveGroupForClient(client, groupId);
  if (!group) return [];
  const members: any[] = await runGroupSerial(groupId, async () => {
    await bounded(group.sync?.(), 8_000);
    return (await group.members?.()) ?? [];
  });
  const out: string[] = [];
  for (const m of members) {
    const ids: any[] = m?.accountIdentifiers ?? [];
    for (const id of ids) {
      const a = String(id?.identifier ?? '').toLowerCase();
      if (ADDR.test(a)) out.push(a);
    }
  }
  return out;
}

/**
 * Welcome any new XMTP installations (for instance, a computer just linked via Linked Devices)
 * belonging to existing group members who are still in the server's member list.
 */
type Welcomed = { welcomed: number; failed: number };
const NONE: Welcomed = { welcomed: 0, failed: 0 };

/** One scan per group at a time: opening a community, the background sync and a waiting device can all ask at once. */
const scans = new WeakMap<object, Map<string, Promise<Welcomed>>>();
function syncMemberInstallations(client: any, groupId: string, group: any, allowedAddresses: readonly string[]): Promise<Welcomed> {
  if (!client || typeof client !== 'object') return Promise.resolve(NONE);
  const mine = scans.get(client) ?? new Map<string, Promise<Welcomed>>();
  scans.set(client, mine);
  const key = `${groupId.toLowerCase()}|${allowedAddresses.length}`;
  const running = mine.get(key);
  if (running) return running; // both tell the waiting device what this device really did
  const task = scanMemberInstallations(client, groupId, group, allowedAddresses).finally(() => mine.delete(key));
  mine.set(key, task);
  return task;
}

async function scanMemberInstallations(client: any, groupId: string, group: any, allowedAddresses: readonly string[]): Promise<Welcomed> {
  const inboxStateFn = client?.preferences?.inboxStateFromInboxIds;
  if (typeof inboxStateFn !== 'function' || typeof group?.addMembers !== 'function') return NONE;
  const members: any[] = await runGroupSerial<any[]>(groupId, async () => (await group.members?.().catch(() => [])) ?? []).catch(() => []);
  if (!members.length) return NONE;
  const allowed = new Set(allowedAddresses.map((a) => a.toLowerCase()));
  const candidates = members.filter((m) =>
    (m?.accountIdentifiers ?? []).some((id: any) => allowed.has(String(id?.identifier ?? '').toLowerCase()))
  );
  if (!candidates.length) return NONE;
  const states: any[] = await inboxStateFn.call(client.preferences, candidates.map((m) => String(m.inboxId)), true).catch(() => []);
  const byInbox = new Map(states.map((s) => [String(s?.inboxId ?? '').toLowerCase(), s]));

  const missingByInbox = new Map<string, string[]>();
  const allMissingInstIds: string[] = [];
  for (const m of candidates) {
    const inboxId = String(m?.inboxId ?? '');
    const st = byInbox.get(inboxId.toLowerCase());
    if (!inboxId || !st?.installations?.length) continue;
    const inGroup = new Set((m?.installationIds ?? []).map(normInst));
    const missing = st.installations
      .map((inst: any) => normInst(inst?.id))
      .filter((id: string) => id && !inGroup.has(id));
    if (missing.length) {
      missingByInbox.set(inboxId, missing);
      allMissingInstIds.push(...missing);
    }
  }
  if (!missingByInbox.size) return NONE;

  // Skip expired/invalid legacy installations so they do not force FailedToVerifyInstallations commits.
  let statuses: Map<string, any> | null = null;
  if (typeof client?.getKeyPackageStatusesForInstallationIds === 'function' && allMissingInstIds.length) {
    const res = await client.getKeyPackageStatusesForInstallationIds(allMissingInstIds).catch(() => null);
    if (res instanceof Map) statuses = res;
  }

  const needsWelcome: string[] = [];
  for (const [inboxId, missing] of missingByInbox) {
    if (!statuses) {
      needsWelcome.push(inboxId);
      continue;
    }
    const hasValidMissing = missing.some((id) => {
      const st = statuses!.get(id) ?? statuses!.get(`0x${id}`);
      return !st || !st.validationError;
    });
    if (hasValidMissing) needsWelcome.push(inboxId);
  }
  if (!needsWelcome.length) return NONE;

  // addMembers with inboxes already in the group is how XMTP adds their new installations: the
  // commit carries every member whose identity changed since (libxmtp "Adding missing installations").
  try {
    await runGroupSerial(groupId, () => Promise.resolve(group.addMembers(needsWelcome)));
    return { welcomed: needsWelcome.length, failed: 0 };
  } catch {
    const out = { welcomed: 0, failed: 0 };
    for (const inboxId of needsWelcome) {
      try { await runGroupSerial(groupId, () => Promise.resolve(group.addMembers([inboxId]))); out.welcomed++; } catch { out.failed++; }
    }
    return out;
  }
}

/**
 * Adds people in one commit (one MLS epoch), for admins and members alike; until 22 Dec 2026 a
 * member's app added them one by one, and with several waiting the last one waited for all the
 * others. When the group refuses the batch (someone has no XMTP inbox yet), one by one.
 */
async function addPeople(client: any, groupId: string, group: any, list: readonly string[]): Promise<{ added: number; failed: number }> {
  if (!list.length) return { added: 0, failed: 0 };
  if (list.length > 1 && typeof group?.addMembersByIdentifiers === 'function') {
    const ids = await checksumIdentifiers(list);
    try {
      await runGroupSerial(groupId, () => group.addMembersByIdentifiers(ids));
      return { added: list.length, failed: 0 };
    } catch (err) {
      if (isSyncWaitError(err)) {
        await runGroupSerial(groupId, () => bounded(group.sync?.(), 6_000)).catch(() => {});
        return { added: list.length, failed: 0 };
      }
    }
  }
  let added = 0, failed = 0;
  for (const a of list) { try { await addGroupMember(client, groupId, a); added++; } catch { failed++; /* not on XMTP yet */ } }
  return { added, failed };
}

/**
 * Admin only: make the group match the server's members. Returns what changed.
 *
 * Adds go in one commit and removals in one commit (one MLS epoch each, not one per person). The
 * group's creator (the community owner, XMTP super admin) also makes the community's admins XMTP
 * admins, so their apps can remove people too; before 27/11/2026 only the owner's app could, and a
 * person removed by another admin kept reading new posts until the owner opened the community.
 */
export async function syncGroupMembers(client: any, groupId: string, c: CommunityLike, self: string): Promise<{ added: number; removed: number; reachable?: boolean; /** It is here, and it is not run by the owner of the community. */ apart?: boolean } & Partial<Welcomed>> {
  const group = await resolveGroupForClient(client, groupId);
  if (!group) return { added: 0, removed: 0, reachable: false };
  noteOwner(c, groupId);

  await runGroupSerial(groupId, async () => {
    if (typeof group.consentState === 'function' && typeof group.updateConsentState === 'function') {
      const st = await group.consentState().catch(() => 1);
      if (st !== 1) await group.updateConsentState(1).catch(() => {});
    }
    await bounded(group.sync?.(), 8_000);
    if (typeof group.isActive === 'function' && (await group.isActive().catch(() => true)) === false) {
      await bounded(group.publishMessages?.(), 8_000);
      await bounded(group.sync?.(), 6_000);
    }
  }).catch(() => {});

  const server = serverMembers(c);
  const plan = reconcileMembers(server, await groupMemberAddresses(client, groupId), self);
  const state = await channelState(group, c);
  if (state !== 'yes') return { added: 0, removed: 0, reachable: false, ...(state === 'no' ? { apart: true } : {}) };
  // Removing needs a complete list (membersComplete): a partial answer from the server must never
  // empty the group.
  const remove = membersComplete(c) ? plan.remove : [];
  const ids = (list: string[]) => list.map((a) => ({ identifier: a, identifierKind: 'Ethereum' as const }));
  let added = 0, removed = 0;
  if (plan.add.length) added = (await addPeople(client, groupId, group, plan.add)).added;
  if (remove.length) {
    try { await runGroupSerial(groupId, () => group.removeMembersByIdentifiers(ids(remove))); removed = remove.length; }
    catch { for (const a of remove) { try { await removeGroupMember(client, groupId, a); removed++; } catch { /* retried next time */ } } }
  }
  const w = await syncMemberInstallations(client, groupId, group, server).catch(() => NONE);
  await runGroupSerial(groupId, () => grantAdmins(client, group, c)).catch(() => { /* only the super admin can; others skip */ });
  // Whoever adds people also hands them the history they cannot decrypt (mls-history-backfill.ts).
  if (added > 0) void sendHistoryCapsule(client, self, communityIdOf(c), groupId).catch(() => {});
  return { added, removed, reachable: true, ...w };
}

/** The super admin's app: community ADMINs (and the owner) are XMTP admins; nobody else is. */
async function grantAdmins(client: any, group: any, c: CommunityLike): Promise<void> {
  const selfInbox: string = client?.inboxId ?? '';
  if (!selfInbox || !(await group.isSuperAdmin?.(selfInbox))) return;
  const wanted = new Set<string>();
  const inGroup: any[] = (await Promise.resolve(group.members?.()).catch(() => null)) ?? [];
  // Somebody who could not be looked up is not somebody who stopped being an admin: then nobody is taken off the list.
  let sure = true;
  // The owner too, whatever their row says: it is how every other device knows the group (own-channel.ts).
  for (const m of [...(c.members ?? []), { walletAddress: c.ownerAddress, role: 'ADMIN' }]) {
    const a = String(m?.walletAddress ?? '').toLowerCase();
    if (m?.role === 'ADMIN' && ADDR.test(a)) {
      const here = inboxesOf(inGroup, a);
      const found: string[] = here.length ? here : [await Promise.resolve(client.findInboxIdByIdentifier?.({ identifier: a, identifierKind: 'Ethereum' })).catch(() => { sure = false; return undefined; })].filter(Boolean);
      if (!found.length && a === String(c.ownerAddress ?? '').toLowerCase()) sure = false;
      for (const inbox of found) wanted.add(inbox);
    }
  }
  const current: string[] = (await group.listAdmins?.()) ?? [];
  for (const inbox of wanted) if (!current.includes(inbox)) await group.addAdmin(inbox).catch(() => {});
  if (sure) for (const inbox of current) if (!wanted.has(inbox) && inbox !== selfInbox) await group.removeAdmin(inbox).catch(() => {});
}

/** Non-admin members: add the server's members missing from the group, never remove anyone. */
export async function addMissingMembers(client: any, groupId: string, c: CommunityLike, self: string): Promise<number> {
  return (await addMissingMembersDetailed(client, groupId, c, self)).added;
}

async function addMissingMembersDetailed(client: any, groupId: string, c: CommunityLike, self: string): Promise<{ added: number; reachable: boolean } & Welcomed> {
  const group = await resolveGroupForClient(client, groupId);
  if (!group) return { added: 0, reachable: false, ...NONE };
  noteOwner(c, groupId);
  const server = serverMembers(c);
  const plan = reconcileMembers(server, await groupMemberAddresses(client, groupId), self);
  if (!(await isOwnChannel(group, c))) return { added: 0, reachable: false, ...NONE };
  const { added: n, failed } = await addPeople(client, groupId, group, plan.add);
  const w = await syncMemberInstallations(client, groupId, group, server).catch(() => NONE);
  if (n > 0) void sendHistoryCapsule(client, self, communityIdOf(c), groupId).catch(() => {});
  return { added: n, reachable: true, welcomed: w.welcomed, failed: failed + w.failed };
}

/**
 * What this device could do for someone waiting in a community, per channel (2 Dec 2026). Sent back
 * to the waiting device (welcome-queue report), so it can say what really happened instead of a
 * wait without end:
 *   added   — this device added a person or a new device of a member to the channel just now;
 *   current — this device is in the channel and found nobody missing;
 *   outside — this device is not in the channel either, so it cannot add anyone;
 *   failed  — XMTP refused the addition.
 */
export type ChannelOutcome = 'added' | 'current' | 'outside' | 'failed';

export async function welcomeIntoChannels(client: any, c: CommunityLike, self: string, isAdmin: boolean): Promise<Record<string, ChannelOutcome>> {
  const out: Record<string, ChannelOutcome> = {};
  if (!client || !c || c.communityMls !== true) return out;
  for (const ch of c.channels ?? []) {
    const gid = typeof ch?.xmtpGroupId === 'string' ? ch.xmtpGroupId.trim() : '';
    if (!gid || out[gid.toLowerCase()]) continue;
    try {
      const r = isAdmin ? await syncGroupMembers(client, gid, c, self) : await addMissingMembersDetailed(client, gid, c, self);
      out[gid.toLowerCase()] = r.reachable === false ? 'outside' : r.added + (r.welcomed ?? 0) > 0 ? 'added' : (r as { failed?: number }).failed ? 'failed' : 'current';
    } catch {
      out[gid.toLowerCase()] = 'failed';
    }
  }
  return out;
}

const communityIdOf = (c: CommunityLike): string => String((c as { id?: unknown })?.id ?? '');

/** The group's messages (posts and controls) in the backfill shape, oldest first. */
export async function readGroupRaw(client: any, groupId: string): Promise<RawGroupMsg[]> {
  const posts = await readGroupPosts(client, groupId);
  return posts.map((p) => ({ id: p.id, senderInboxId: p.senderInboxId, content: p.content, createdAt: p.createdAt }));
}

/**
 * Send this device's history of the channel as a capsule inside the group (current epoch only).
 * Throttled to one unsolicited capsule per channel every 5 minutes on this device; an answer to a
 * specific request (forRid) is sent once per request.
 */
export async function sendHistoryCapsule(
  client: any,
  wallet: string,
  communityId: string,
  groupId: string,
  forRid?: string,
): Promise<number> {
  if (!client || !groupId || !wallet) return 0;
  if (!(await isOwnChannel(await resolveGroupForClient(client, groupId).catch(() => null), ownerOf(communityId, groupId)))) return 0;
  const slot = forRid ? `hl:hist:ans:${groupId}:${forRid}` : `hl:hist:cap:${groupId}`;
  if (!takeSlot(slot, forRid ? 24 * 3600_000 : 5 * 60_000)) return 0;
  const all = await readGroupRaw(client, groupId).catch(() => [] as RawGroupMsg[]);
  const { history } = communityId
    ? await absorbHistory({ wallet, communityId, groupId, selfInbox: String(client?.inboxId ?? '') }, all)
    : { history: all.filter((m) => !m.content.startsWith('__HL_HIST_')) };
  if (!history.length) return 0;
  const chunks = buildCapsuleChunks(history, { forRid });
  let sent = 0;
  for (const chunk of chunks) {
    try { await sendGroupMessage(client, groupId, chunk); sent++; } catch { break; }
  }
  return sent;
}

/** A member who just got access with no history on this device asks once (every 6 h at most). */
export async function requestHistory(client: any, wallet: string, groupId: string): Promise<boolean> {
  if (!takeSlot(`hl:hist:req:${wallet.toLowerCase()}:${groupId}`, 6 * 3600_000)) return false;
  try { await sendGroupMessage(client, groupId, encodeHistoryRequest()); return true; } catch { return false; }
}

/**
 * "Restore channel": bring the encrypted channel back in line with the server for everyone —
 * add missing members (admins also remove), welcome every member's new devices, republish
 * anything pending in this epoch, sync, and send a history capsule.
 */
export async function restoreChannel(client: any, groupId: string, c: CommunityLike, self: string, isAdmin: boolean): Promise<{ added: number; removed: number; capsules: number; reachable?: boolean; apart?: boolean }> {
  const done: Awaited<ReturnType<typeof syncGroupMembers>> = isAdmin ? await syncGroupMembers(client, groupId, c, self) : { ...(await addMissingMembersDetailed(client, groupId, c, self)), removed: 0 };
  const { added, removed } = done;
  if (done.reachable === false) return { added, removed, capsules: 0, reachable: false, ...(done.apart ? { apart: true } : {}) };
  const group = await resolveGroupForClient(client, groupId, { patient: true });
  if (group) {
    await runGroupSerial(groupId, async () => {
      await Promise.resolve(group.publishMessages?.()).catch(() => {});
      await Promise.resolve(group.sync?.()).catch(() => {});
    }).catch(() => {});
  }
  const capsules = await sendHistoryCapsule(client, self, communityIdOf(c), groupId).catch(() => 0);
  return { added, removed, capsules };
}

/** Sync membership across EVERY MLS channel in a community. */
export async function syncAllCommunityChannels(client: any, c: CommunityLike, self: string, isAdmin: boolean): Promise<void> {
  if (!client || !c || c.communityMls !== true) return;
  const seen = new Set<string>();
  for (const ch of c.channels ?? []) {
    const gid = typeof ch?.xmtpGroupId === 'string' ? ch.xmtpGroupId.trim() : '';
    if (!gid || seen.has(gid)) continue;
    seen.add(gid);
    if (isAdmin) await syncGroupMembers(client, gid, c, self).catch(() => {});
    else await addMissingMembers(client, gid, c, self).catch(() => {});
  }
}

const mlsSyncInFlight = new Map<string, Promise<Set<string>>>();
const mlsSyncLastAt = new Map<string, number>();
const mlsKnownGroupIds = new Map<string, Set<string>>();

/** Clears the 20 s sync cooldown so newly created/joined community channels refresh immediately. */
export function invalidateCommunityMlsCache(myAddress?: string): void {
  if (myAddress) {
    mlsSyncLastAt.delete(myAddress.trim().toLowerCase());
  } else {
    mlsSyncLastAt.clear();
  }
}

/**
 * Background community MLS sync (throttled per account to once every 20s unless `force` is set).
 * Keeps owners/admins welcoming newly joined members even while they are on Chats, Manage, or Invite
 * instead of inside CommunityReader. Also returns all known community XMTP channel groupIds so
 * standalone Group Chat discovery can keep community MLS channels separate.
 */
export async function syncCommunitiesMlsMembership(
  client: any,
  myAddress: string,
  fetchImpl: typeof fetch = fetch,
  minIntervalMs = 20_000,
  force = false,
  /** Communities where someone is waiting for access (welcome-queue): send them a capsule too. */
  capsuleFor?: ReadonlySet<string>,
  /**
   * This account owns or administers a community where someone waits, and this device can let nobody into any channel: it is outside,
   * or it is inside one that the owner does not run (`apart`), which is made again in Manage.
   */
  onOutside?: (c: { id: string; name: string; apart?: boolean }) => void,
): Promise<Set<string>> {
  const me = (myAddress || '').trim().toLowerCase();
  const cached = mlsKnownGroupIds.get(me) ?? new Set<string>();
  if (!client || !ADDR.test(me)) return cached;
  const now = Date.now();
  const prev = mlsSyncLastAt.get(me) ?? 0;
  if (!force && now - prev < minIntervalMs) return cached;
  // A targeted run (someone waits) has its own slot, so it never waits behind a full background run.
  const slot = force && capsuleFor && capsuleFor.size ? `${me}|${[...capsuleFor].sort().join(',')}` : me;
  const running = mlsSyncInFlight.get(slot);
  if (running) return running;

  const task = (async (): Promise<Set<string>> => {
    const groupIds = new Set<string>(cached);
    try {
      const headers = { 'x-web3-address': me, 'x-verified-session-address': me };
      // Someone waits in these communities (welcome-queue): handle only them, straight away, without
      // first listing and walking every community of the account (2 Dec 2026: with many communities
      // the waiting one could be reached only after all the others were synced).
      const targeted = force && !!capsuleFor && capsuleFor.size > 0;
      let mlsOnes: any[];
      if (targeted) {
        mlsOnes = [...capsuleFor!].slice(0, 20).map((id) => ({ id, channels: [] }));
      } else {
        const listRes = await fetchImpl('/api/chat/communities', { credentials: 'include', headers, cache: 'no-store' });
        if (!listRes.ok) return groupIds;
        const listJson = await listRes.json().catch(() => ({}));
        const list: any[] = Array.isArray(listJson?.communities) ? listJson.communities : [];
        mlsOnes = list.filter((c) => c?.communityMls === true && c?.id && Array.isArray(c?.channels) && c.channels.some((ch: any) => ch?.xmtpGroupId));
      }
      // Kept apart from the chats: only what is a channel, so a chat never leaves the list because a community names it.
      const keepApart = async (c: any) => {
        for (const ch of c?.channels ?? []) {
          const gid = typeof ch?.xmtpGroupId === 'string' ? ch.xmtpGroupId.trim() : '';
          if (!gid || groupIds.has(gid.toLowerCase())) continue;
          const here = await Promise.resolve(client.conversations?.getConversationById?.(gid)).catch(() => null);
          if (!here || isCommunityGroup(here) || (await isOwnChannel(here, c))) groupIds.add(gid.toLowerCase());
        }
      };
      for (const summary of mlsOnes) {
        await keepApart(summary);
        try {
          const detRes = await fetchImpl(`/api/chat/communities/${encodeURIComponent(summary.id)}`, { credentials: 'include', headers, cache: 'no-store' });
          if (!detRes.ok) continue;
          const detJson = await detRes.json().catch(() => ({}));
          const full = detJson?.community ?? detJson;
          if (!full || full.communityMls !== true) continue;
          await keepApart(full);
          const isOwner = String(full.ownerAddress || '').toLowerCase() === me;
          const mine = Array.isArray(full.members)
            ? full.members.find((m: any) => String(m?.walletAddress || '').toLowerCase() === me)
            : null;
          const isAdmin = isOwner || mine?.role === 'ADMIN';
          if (isOwner || mine) {
            if (capsuleFor?.has(String(summary.id))) {
              // Someone waits here: do it, then tell the waiting device what this device could do.
              const outcomes = await welcomeIntoChannels(client, full, me, isAdmin);
              if (Object.keys(outcomes).length) void fetchImpl('/api/chat/communities/welcome-queue', {
                method: 'POST', credentials: 'include',
                headers: { ...headers, 'Content-Type': 'application/json' },
                body: JSON.stringify({ communityId: String(summary.id), report: outcomes }),
              }).catch(() => null);
              const said = Object.values(outcomes);
              if (isAdmin && said.length && said.every((o) => o === 'outside')) {
                const here = await Promise.all(Object.keys(outcomes).map((gid) => resolveGroupForClient(client, gid).catch(() => null)));
                onOutside?.({ id: String(summary.id), name: typeof full.name === 'string' ? full.name : '', apart: here.some(Boolean) });
              }
              for (const [gid, o] of Object.entries(outcomes)) {
                if (o !== 'outside') await sendHistoryCapsule(client, me, String(summary.id), gid).catch(() => 0);
              }
            } else {
              await syncAllCommunityChannels(client, full, me, isAdmin);
            }
          }
        } catch { /* retry on next tick */ }
      }
      mlsKnownGroupIds.set(me, groupIds);
      // A targeted run covered only some communities: the next full run is not postponed.
      if (!targeted) mlsSyncLastAt.set(me, Date.now());
    } catch {
      /* background best-effort */
    } finally {
      mlsSyncInFlight.delete(slot);
    }
    return groupIds;
  })();
  mlsSyncInFlight.set(slot, task);
  return task;
}

/** The first channel's group of a community being created: the creator only, members join later. */
export async function createCommunityGroup(client: any, communityName: string): Promise<string> {
  return createSecureGroup(client, [], `${communityName} · general`.slice(0, 100), COMMUNITY_GROUP_MARK, { allowCreatorOnly: true });
}

/**
 * Creates the group for a new channel of an MLS community with every current member.
 * If batch creation fails because one member does not have an XMTP inbox yet, creates the
 * group optimistically and adds every reachable member individually (periodic sync adds the rest).
 */
export async function createChannelGroup(client: any, c: CommunityLike, channelName: string, self: string): Promise<string> {
  const me = self.toLowerCase();
  const others = serverMembers(c).filter((a) => a !== me);
  let groupId: string;
  try {
    groupId = await createSecureGroup(client, others, channelName, COMMUNITY_GROUP_MARK, { allowCreatorOnly: true });
  } catch (err) {
    if (!others.length) throw err;
    groupId = await createSecureGroup(client, [], channelName, COMMUNITY_GROUP_MARK, { allowCreatorOnly: true });
    for (const a of others) {
      try { await addGroupMember(client, groupId, a); } catch { /* not on XMTP yet; periodic sync welcomes them later */ }
    }
  }
  noteMade(groupId, communityIdOf(c));
  const group = await resolveGroupForClient(client, groupId).catch(() => null);
  if (group) {
    await syncMemberInstallations(client, groupId, group, serverMembers(c)).catch(() => {});
    await runGroupSerial(groupId, () => grantAdmins(client, group, c)).catch(() => {});
  }
  return groupId;
}

export type RestoreResult =
  | { ok: true; groupId: string; restored: boolean }
  | { ok: false; error: string };

/**
 * Restores an MLS channel whose group no device can reach (28 Nov 2026). Communities start with a
 * group created on the creator's device only (createCommunityGroup); until something is published,
 * that group exists nowhere else, and when that browser's storage is gone (iOS Safari evicts it)
 * nobody can post and nobody can add members: every member sees "This device has not received
 * access to the encrypted group yet".
 *
 * Also a group that this device reaches and is not run by the community (own-channel.ts), only when the person
 * asks for a new one (`replace`): nobody could come in or be taken out of it.
 *
 * For the owner or an admin: checks the old group is still unreachable on this device after a full
 * sync, creates a new group with every server member (welcomes are sent at once), and points the
 * channel at it on the server with a compare-and-set on the old id. If another admin restored it
 * first, their group is returned. Posts of the old group stay on devices that still have it.
 */
const RECREATE_ASK_MS = 12_000;
export async function restoreChannelGroup(opts: {
  client: any;
  communityId: string;
  oldGroupId: string;
  me: string;
  headers: Record<string, string>;
  fetchImpl?: typeof fetch;
  replace?: boolean;
}): Promise<RestoreResult> {
  const f = opts.fetchImpl ?? fetch;
  const me = (opts.me || '').toLowerCase();
  if (!opts.client) return { ok: false, error: 'Encrypted messaging is not connected on this device yet. Try again in a moment.' };
  const old = await resolveGroupForClient(opts.client, opts.oldGroupId).catch(() => null);
  if (old && !opts.replace) return { ok: true, groupId: opts.oldGroupId, restored: false };
  const res = await f(`/api/chat/communities/${encodeURIComponent(opts.communityId)}`, { credentials: 'include', headers: opts.headers, cache: 'no-store' }).catch(() => null);
  if (!res?.ok) return { ok: false, error: 'The community could not be loaded. Check your connection and try again.' };
  const d = await res.json().catch(() => ({}));
  const full = d?.community ?? d;
  if (opts.replace) {
    // Only when it is certain, just after asking the network: the posts of a healthy channel must never be left behind.
    // One operation of the group at a time, and no answer in time is the same as not knowing.
    const asked = !!old && runGroupSerial(opts.oldGroupId, async () => { await old.sync?.(); return true; });
    const fresh = !!asked && (await Promise.race([asked.catch(() => false), new Promise<false>((no) => setTimeout(() => no(false), RECREATE_ASK_MS))]));
    if (!fresh || (await channelState(old, full ?? {})) !== 'no') return { ok: true, groupId: opts.oldGroupId, restored: false };
  }
  const target = String(opts.oldGroupId).toLowerCase();
  const channel = (Array.isArray(full?.channels) ? full.channels : []).find((ch: any) => String(ch?.xmtpGroupId || '').toLowerCase() === target);
  if (!channel?.id) return { ok: false, error: 'This channel changed on another device. Reload the community.' };
  const name = typeof channel.name === 'string' && channel.name ? channel.name : 'general';
  let groupId: string;
  try {
    groupId = await createChannelGroup(opts.client, full as CommunityLike, `${full?.name ? `${full.name} · ` : ''}${name}`.slice(0, 100), me);
  } catch (e) {
    return { ok: false, error: e instanceof Error && !e.message.startsWith('[') ? e.message : 'The encrypted channel could not be created. Try again.' };
  }
  const patch = await f('/api/chat/communities', {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    body: JSON.stringify({ action: 'REPLACE_CHANNEL_GROUP', communityId: opts.communityId, channelId: channel.id, expectedXmtpGroupId: channel.xmtpGroupId, xmtpGroupId: groupId }),
  }).catch(() => null);
  if (patch?.ok) return { ok: true, groupId, restored: true };
  const pd = await patch?.json().catch(() => ({}));
  if (patch?.status === 409 && typeof pd?.xmtpGroupId === 'string' && pd.xmtpGroupId) {
    return { ok: true, groupId: pd.xmtpGroupId, restored: false };
  }
  return { ok: false, error: knownWords(pd?.error) ?? 'The channel could not be restored. Try again.' };
}
