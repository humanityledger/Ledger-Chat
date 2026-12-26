/**
 * lib/communities/own-channel.ts: whether an encrypted group is the channel of a community, by what the group itself says
 * (26 Dec 2026). The server says which group a channel uses; before a device adds people to it, takes them out or hands its
 * history over, it asks the group too.
 *
 * What counts is who runs the group: the owner of the community is in it, as its super admin (they made it) or as an admin (an
 * admin made it, and grantAdmins of lib/communities/mls.ts named them). Only a super admin can change those two lists. The name
 * and the description do not count, because any member can change them, and neither does being on a list without being in the
 * group, because someone taken out stays on it. Seen with the real engine: docs/audit/VERIFICATION_2026-12-26_GRUPO_DE_LA_COMUNIDAD.md.
 *
 * Until the owner is named, the device that made a channel for a community knows it did, and goes on.
 */
import { runGroupSerial } from '@/lib/xmtp/groups';

const ADDR = /^0x[0-9a-f]{40}$/;
/** Kept when the person signs out, as the groups themselves are (hooks/useSystemSignOut.ts keeps what is of ledger_xmtp). */
const MADE_KEY = 'ledger_xmtp_channels_made_v1';
const MADE_MAX = 100;
let made: Record<string, string> | null = null;

function madeHere(): Record<string, string> {
  if (made) return made;
  try {
    const v = JSON.parse(localStorage.getItem(MADE_KEY) ?? '{}');
    made = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {};
  } catch { made = {}; }
  return made;
}
/** This device just made this group as a channel of that community. */
export function noteMade(groupId: string, communityId: string): void {
  if (!groupId || !communityId) return;
  made = Object.fromEntries([...Object.entries(madeHere()).filter(([g]) => g !== groupId.toLowerCase()), [groupId.toLowerCase(), communityId]].slice(-MADE_MAX));
  try { localStorage.setItem(MADE_KEY, JSON.stringify(made)); } catch { /* kept while the page is open */ }
}

/** `unknown`: the group is not on this device or could not be read. Nothing is changed without knowing, and it is asked again next time. */
export type ChannelState = 'yes' | 'no' | 'unknown';
export const isOwnChannel = async (group: any, c: { id?: unknown; ownerAddress?: string | null }): Promise<boolean> => (await channelState(group, c)) === 'yes';

export async function channelState(group: any, c: { id?: unknown; ownerAddress?: string | null }): Promise<ChannelState> {
  const owner = String(c.ownerAddress ?? '').toLowerCase(), id = String(group?.id ?? '');
  if (!group || !id || !ADDR.test(owner)) return 'unknown';
  if (typeof c.id === 'string' && c.id && madeHere()[id.toLowerCase()] === c.id) return 'yes';
  return runGroupSerial<ChannelState>(id, async () => {
    const members: any[] = (await group.members?.()) ?? [];
    if (!members.length) return 'unknown';
    for (const inbox of inboxesOf(members, owner)) if ((await group.isSuperAdmin?.(inbox)) === true || (await group.isAdmin?.(inbox)) === true) return 'yes';
    return 'no';
  }).catch(() => 'unknown');
}

/** The inboxes in the group that this address opens. */
export const inboxesOf = (members: readonly any[], address: string): string[] =>
  members.filter((m) => m?.inboxId && (m.accountIdentifiers ?? []).some((i: any) => String(i?.identifier ?? '').toLowerCase() === address)).map((m) => String(m.inboxId));

/** Who owns each community whose list this device has read, for what happens later without that list (a history asked for). */
const owners = new Map<string, string>();
const key = (communityId: string, groupId: string) => `${communityId}|${groupId.toLowerCase()}`;
export function noteOwner(c: { id?: unknown; ownerAddress?: string | null }, groupId: string): void {
  if (typeof c.id === 'string' && c.id && c.ownerAddress) owners.set(key(c.id, groupId), c.ownerAddress);
}
export const ownerOf = (communityId: string, groupId: string): { id: string; ownerAddress: string | null } => ({ id: communityId, ownerAddress: owners.get(key(communityId, groupId)) ?? null });
