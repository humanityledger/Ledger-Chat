/**
 * 292 In-app notice: when a message arrives in a chat that is not open, the island says who wrote
 * ("Sara Ruiz · New message") and opens that chat when tapped (lib/activities/hooks.ts
 * notifyMessage). It never carries the text of the message: the activity has no field for it
 * (lib/activities/types.ts). Ficha: docs/plan/fichas/292-aviso-dentro-de-la-app.md.
 *
 * This is the rule for when it appears. components/terminal/LedgerChatV2.tsx asks it in the branch
 * for background chats only, so the open chat never gets one.
 */
export interface InAppNoticeInput {
  /** The message is from someone else (not ours, sent from another of our devices). */
  fromSomeoneElse: boolean;
  /** A control message (`__…`): calls, receipts, keys. Never a notice. */
  control: boolean;
  /** The G8 shield holds this sender until the person lets them in. */
  heldByShield: boolean;
  /** Do not disturb (`do_not_disturb`). */
  doNotDisturb: boolean;
  /** This chat is muted (`ledger_muted_<chat>`). */
  chatMuted: boolean;
  /** Message alerts are on (`notifications_private` is not false). */
  notificationsOn: boolean;
}

export function showsInAppNotice(i: InAppNoticeInput): boolean {
  return i.fromSomeoneElse && !i.control && !i.heldByShield && !i.doNotDisturb && !i.chatMuted && i.notificationsOn;
}
