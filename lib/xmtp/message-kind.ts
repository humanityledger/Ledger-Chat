/**
 * lib/xmtp/message-kind.ts — one place to recognise XMTP control messages across SDK versions
 * (B3, 2 Dec 2026, docs/xmtp/SDK_UPGRADE_PR1.md §2).
 *
 * Browser SDK 5.x gives `kind` as a string ("membership_change"); 6.x+ gives the GroupMessageKind
 * enum (MembershipChange = 1) and some builds only expose the content type. A control message is
 * any of:
 *   - kind 1, or a kind string that names a membership change or a group update, in any spelling
 *     ("membership_change", "MembershipChange", "group_updated", "GroupUpdated");
 *   - contentType.typeId "group_membership_change" or "group_updated" (any case);
 *   - contentType given as a string id, e.g. "xmtp.org/group_updated:1.0".
 *
 * Pure: no SDK import, no I/O. The numbers here are the ones scripts/xmtp/check-sdk.mjs checks
 * against the installed SDK's enums (EXPECTED_ENUM_VALUES), so a renumbered enum fails the gate.
 */

/** GroupMessageKind.MembershipChange in Browser SDK ≥ 6. */
export const MEMBERSHIP_CHANGE_KIND = 1;
/** DeliveryStatus values the app compares against in Browser SDK ≥ 6. */
export const DELIVERY_PUBLISHED = 1;
export const DELIVERY_FAILED = 2;

export const CONTROL_TYPE_IDS = ['group_membership_change', 'group_updated'] as const;
const CONTROL_KIND_NAMES = new Set(['membershipchange', 'groupupdated']);

const norm = (s: string) => s.toLowerCase().replace(/[\s_-]/g, '');

/** The content type id of a message, lower case, whichever shape the SDK uses ('' if none). */
export function contentTypeId(m: any): string {
  const ct = m?.contentType;
  if (ct == null) return '';
  if (typeof ct === 'string') {
    // "authority/typeId:major.minor" or just "typeId"
    const m2 = ct.match(/^(?:[^/]+\/)?([^/:]+)(?::[\d.]+)?$/);
    return (m2 ? m2[1] : ct).toLowerCase();
  }
  return String(ct.typeId ?? '').toLowerCase();
}

/** True for membership-change and group-updated messages, from `kind` or the content type. */
export function isControlKindOrType(m: any): boolean {
  if (!m) return false;
  const kind = m.kind;
  if (kind === MEMBERSHIP_CHANGE_KIND) return true;
  if (typeof kind === 'string' && CONTROL_KIND_NAMES.has(norm(kind))) return true;
  return (CONTROL_TYPE_IDS as readonly string[]).includes(contentTypeId(m));
}

/** Keys that only XMTP's group-updated / membership-change payloads carry. */
const CONTROL_PAYLOAD_KEYS = [
  'initiatedByInboxId',
  'addedInboxes',
  'removedInboxes',
  'metadataFieldChanges',
  'metadataFieldChanged',
  'addedAdminInboxes',
  'removedAdminInboxes',
  'groupUpdated',
] as const;

function hasControlKeys(o: unknown): boolean {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
  return CONTROL_PAYLOAD_KEYS.some((k) => k in (o as Record<string, unknown>));
}

/**
 * True when a message's content is an XMTP control payload, whatever shape it reached us in:
 * the decoded object, or the same object already turned into text (a cached copy, a
 * `JSON.stringify` fallback). Ordinary text that only mentions one of these words is not
 * hidden: the text must parse as a JSON object that carries one of the control keys.
 */
export function isControlContent(content: unknown): boolean {
  if (hasControlKeys(content)) return true;
  if (typeof content !== 'string') return false;
  const s = content.trim();
  if (s === 'group is inactive') return true;
  // A payload that reached us wrapped in other text still names its key with JSON quotes.
  if (s.includes('"initiatedByInboxId":')) return true;
  if (!s.startsWith('{') || !s.endsWith('}')) return false;
  try {
    return hasControlKeys(JSON.parse(s));
  } catch {
    return false;
  }
}

/**
 * The single test every path that lists, stores, previews or draws a message uses: a control
 * message (by kind, content type or payload) is never shown as a chat bubble. Before this, six
 * copies of a string check in LedgerChatV2 disagreed, and the thread's own render filter had
 * none, so a group-updated payload saved as text showed as raw JSON sent by you.
 */
export function isControlMessage(m: any): boolean {
  if (!m) return false;
  return isControlKindOrType(m) || isControlContent(m.content);
}
