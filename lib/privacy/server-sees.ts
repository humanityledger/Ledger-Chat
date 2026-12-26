/**
 * lib/privacy/server-sees.ts — what our server can and cannot read, for Settings › Who sees what
 * (design 220, 16 Dec 2026). Every row names the files that show it, and
 * test/unit/settings/security-server-boards-213-220.test.ts checks that each one exists, so the
 * list cannot point at code that is gone. The longer page is /docs/data-inventory
 * (lib/docs/pages/security.ts, docs/privacy/DATA_INVENTORY.md).
 *
 * Not from the board (design 220):
 *  - "Never" as the heading: messages sent through the server fallback are readable by the server,
 *    so the heading is "It cannot read" and that row says the exception.
 *  - "Payment amounts · they do not pass here": server routes for the wallet receive transaction
 *    data (app/api/aztec/transactions); that sentence needs its own review, and the wallet's own
 *    screens say what each payment reveals (lib/privacy/disclosure.ts).
 *  - How long the IP address is kept ([PLAZO]): The operator decides it (design 207). Until then the row
 *    says why the server sees it and no period.
 *  - "you will see it in News": News (048) does not exist yet.
 */

export interface ServerSeesRow {
  /** English key, shown through t(). */
  label: string;
  /** One line under the label, English key; optional. */
  note?: string;
  /** Files that show the row is true. */
  evidence: readonly string[];
}

/** What travels or is stored encrypted, so our server cannot read it. */
export const SERVER_CANNOT_READ: readonly ServerSeesRow[] = [
  {
    label: 'Message text',
    note: 'If XMTP is unavailable, a message can go through our server. Those messages are not end to end encrypted and are marked in the chat.',
    evidence: ['lib/xmtp/client.ts', 'app/api/chat/queue/route.ts'],
  },
  {
    label: 'Files, photos and voice notes',
    note: 'Our server stores them encrypted and never has the key.',
    evidence: ['app/api/chat/attachments/route.ts', 'lib/chat/remote-attachment.ts'],
  },
  {
    label: 'Calls',
    note: 'For relayed calls, our TURN server sees addresses and timing; the signalling server sees which peers connect',
    evidence: ['app/api/calls/ice/route.ts'],
  },
];

/** What our server can read or keeps, and why. */
export const SERVER_CAN_READ: readonly ServerSeesRow[] = [
  { label: 'Your username', note: 'Linked to your account, so people can find you by it.', evidence: ['app/api/chat/username/lookup/route.ts'] },
  { label: 'When you are online', evidence: ['app/api/chat/presence/route.ts', 'lib/chat/presencePolicy.ts'] },
  { label: 'Your IP address', note: 'To limit abuse, and in sign-in and security records.', evidence: ['lib/security/rateLimiter.ts', 'lib/auth.ts'] },
  { label: 'Contact requests and who sends them', evidence: ['app/api/chat/contacts/request/route.ts'] },
  { label: 'Your contact list', evidence: ['app/api/chat/contacts/route.ts'] },
  { label: 'Status updates', note: 'Status is stored on our server for 24 hours and is not end to end encrypted.', evidence: ['app/api/chat/stories/route.ts'] },
  { label: 'Your settings', note: 'So your devices share them. Stories you archive stay on your devices.', evidence: ['app/api/chat/settings/route.ts', 'lib/settings/store.ts'] },
  { label: 'Gifts: who gives each one, who has it and since when', note: 'The note that goes with a gift only travels in the encrypted chat.', evidence: ['app/api/gifts/free/route.ts', 'lib/gifts/free.ts'] },
  { label: 'Posts in public communities, and in those made before 24 November 2026', note: 'Private communities are encrypted groups that our server cannot read.', evidence: ['lib/communities/open.ts', 'lib/communities/legacy.ts'] },
  { label: 'Support tickets you write, and the technical data you choose to add to a problem', note: 'We read them to answer you: they are not end to end encrypted.', evidence: ['app/api/support/tickets/route.ts', 'lib/support/diagnostics.ts'] },
  { label: 'The address of a link in a chat, to show its preview', note: 'Our server reads the page at that address. Turn it off in Privacy › Link previews.', evidence: ['app/api/link-preview/route.ts', 'components/chat/LedgerLinkPreview.tsx'] },
  { label: 'Message text in alerts, if you choose to show it', note: "With Ledger Chat closed, the text passes through our server and your browser's push service to reach this device.", evidence: ['app/api/push/send/route.ts'] },
];

/** Every English key the panel shows, for the translation check. */
export function serverSeesKeys(): string[] {
  const keys = new Set<string>();
  for (const r of [...SERVER_CANNOT_READ, ...SERVER_CAN_READ]) {
    keys.add(r.label);
    if (r.note) keys.add(r.note);
  }
  return [...keys];
}
