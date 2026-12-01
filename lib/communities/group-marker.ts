/**
 * lib/communities/group-marker.ts: tell a community's MLS group from a chat group by itself.
 *
 * Community channels are XMTP groups too. Until 1 Dec 2026 they were named `<community> · general`
 * (or the bare channel name) with an empty description, and the chat list hid them only when the
 * server listed the community among yours. A community you left, one that was deleted, or a test
 * one the server no longer returns then showed up in Chats as "ddwa · general" with a group id
 * underneath (report of 1 Dec 2026). From now on every community group carries a marker in its
 * description, and the old ones are recognised by the name the app gave them.
 */

/** Written into the description of every community group this app creates. */
export const COMMUNITY_GROUP_MARK = 'hl.community.v1';

/** The name the app gave a community's first channel before the marker existed. */
export function isLegacyCommunityGroupName(name: unknown): boolean {
  return typeof name === 'string' && / · general$/.test(name.trim());
}

/** A community's group, whether made before or after the marker. Never a chat. */
export function isCommunityGroup(meta: { name?: unknown; description?: unknown } | null | undefined): boolean {
  if (!meta) return false;
  if (typeof meta.description === 'string' && meta.description.trim() === COMMUNITY_GROUP_MARK) return true;
  return isLegacyCommunityGroupName(meta.name);
}
