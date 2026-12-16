/**
 * Who is in a group chat, for the group's details (design 106) and the line under its name in the
 * conversation header (design 107). Read from the XMTP member list this device already holds
 * (lib/xmtp/groups.ts, readGroupRoster); nothing is sent anywhere to build it.
 *
 * Pure: no SDK import, so the screens and the tests share the same rules.
 */

export interface GroupRoster {
  /** Everyone in the group, you included. */
  count: number;
  /** The wallet addresses of the other members (lower case), in the SDK's order. */
  others: string[];
}

/**
 * What the group screens show, worked out once by the conversation (LedgerChatV2) with the names
 * this device uses for each address. `roster` is null while the member list is not known.
 */
export interface GroupSummary {
  roster: GroupRoster | null;
  /** groupMembersLine for this roster: "Ana G., Jonas K. and you". */
  membersLine: string;
}

const ADDR = /^0x[0-9a-f]{40}$/;

type Translate = (text: string, vars?: Record<string, string | number>) => string;

/**
 * The roster from the SDK's `group.members()` list. A member whose inbox is yours is counted but
 * not listed; a member with no Ethereum identifier is counted and not listed (there is no name to
 * show). Duplicated inboxes are counted once.
 */
export function rosterFromMembers(members: unknown, selfInboxId?: string | null): GroupRoster {
  const self = String(selfInboxId || '').toLowerCase();
  const seen = new Set<string>();
  const others: string[] = [];
  let count = 0;
  for (const m of Array.isArray(members) ? members : []) {
    if (!m || typeof m !== 'object') continue;
    const inbox = String((m as { inboxId?: unknown }).inboxId ?? '').toLowerCase();
    if (!inbox || seen.has(inbox)) continue;
    seen.add(inbox);
    count++;
    if (inbox === self) continue;
    const ids = (m as { accountIdentifiers?: unknown }).accountIdentifiers;
    const addr = (Array.isArray(ids) ? ids : [])
      .map((id) => String((id as { identifier?: unknown })?.identifier ?? '').toLowerCase())
      .find((a) => ADDR.test(a));
    if (addr && !others.includes(addr)) others.push(addr);
  }
  return { count, others };
}

/** "Group · 4 people" under the group's name; "Group" while the member list is not known. */
export function groupMetaLine(roster: GroupRoster | null | undefined, tr: Translate): string {
  if (!roster || roster.count < 1) return tr('Group');
  return roster.count === 1 ? tr('Group · 1 person') : tr('Group · {count} people', { count: roster.count });
}

/**
 * The line under the group's name in the conversation (design 107): "Ana G., Jonas K. and you".
 * At most `max` names; the rest is a number. Names are the ones this device already shows for
 * those addresses (verified name, contact name or short address), passed in by the caller.
 */
export function groupMembersLine(roster: GroupRoster | null | undefined, nameOf: (address: string) => string, tr: Translate, max = 3): string {
  if (!roster || roster.count < 1) return tr('Group');
  const names = roster.others.map((a) => nameOf(a)).filter((n) => !!n && n.trim());
  if (!names.length) return roster.count > 1 ? tr('Group · {count} people', { count: roster.count }) : tr('Only you');
  if (names.length <= max && roster.count === names.length + 1) return tr('{names} and you', { names: names.join(', ') });
  const shown = names.slice(0, max);
  return tr('{names} and {count} more', { names: shown.join(', '), count: roster.count - shown.length });
}
