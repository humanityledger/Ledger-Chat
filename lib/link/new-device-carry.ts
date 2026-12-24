/**
 * lib/link/new-device-carry.ts: what reaches a new device of the same account (design 039, 15 Dec 2026).
 *
 * One row per kind of data, each with the code that backs it. Pure: no storage, no React.
 *
 *   chats        DMs open on the new device (bootstrapNewDevice, lib/sync/device-setup.ts) and the
 *                person's other open devices add it (coverOwnInstallations); community channels add
 *                the new installation (syncMemberInstallations in lib/communities/mls.ts).
 *   new          Messages from the moment it is linked (SyncStatusStrip: "New messages arrive here
 *                from now on").
 *   earlier      The person's other device sends them, encrypted, after a yes there: up to 500 per chat
 *                (lib/sync/history-relay.ts, 23 Dec 2026; the yes, lib/sync/history-consent.ts). A chat
 *                history backup (designs 031/032, restoreChatHistory) brings the rest.
 *   notes        Private notes travel encrypted in the person's own sync channel (lib/sync/runtime.ts,
 *                serializeNoteForSync); a large attachment is stored as ciphertext and its key travels
 *                only in that channel (lib/chat/private-notes.ts).
 *   wallet       The same account opens with the same sign-in (passkey, or the Ethereum wallet until
 *                ETHEREUM_ACCESS_UNTIL); a linked computer holds no keys and asks the phone to approve
 *                (LinkedDevicesPanel).
 *
 * The board said "Private notes: No" next to a note saying they arrive encrypted: the code syncs them,
 * so the row says "Yes, encrypted" (docs/design/canvas/gen/s1.py corrected).
 */

export type CarryKind = 'ok' | 'muted';

export interface CarryRow {
  id: 'chats' | 'new' | 'earlier' | 'notes' | 'wallet';
  /** English key, translated with t(). */
  title: string;
  status: string;
  kind: CarryKind;
  /** One line under the title, or null. */
  detail: string | null;
}

export const NEW_DEVICE_CARRY: ReadonlyArray<CarryRow> = [
  { id: 'chats', title: 'Your chats and communities', status: 'Yes', kind: 'ok', detail: 'Any that are missing arrive when another of your devices is open.' },
  { id: 'new', title: 'Messages from when you link it', status: 'Yes', kind: 'ok', detail: null },
  { id: 'earlier', title: 'Earlier messages', status: 'If you allow it', kind: 'muted', detail: 'Your other device sends the most recent ones, encrypted. A chat history backup brings the rest.' },
  { id: 'notes', title: 'Private notes', status: 'Yes, encrypted', kind: 'ok', detail: null },
  { id: 'wallet', title: 'Wallet', status: 'Yes', kind: 'ok', detail: 'It opens with the same sign-in. A linked computer holds no keys: your phone approves.' },
];

export const NEW_DEVICE_CARRY_NOTE = 'Private notes reach your other devices encrypted. Nobody else can read them, not even us.';
