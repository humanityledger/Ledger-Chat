import { t } from '@/lib/i18n/runtime';
/**
 * lib/privacy/defaults.ts — privacy is the default; sharing is what a person turns on.
 *
 * A setting that has never been touched (undefined) reads as the private choice. Alignment item 51.
 *  - Notification previews: hidden unless the person turned them on. The operating system's
 *    notification centre, lock screen and any push relay then see "New message" and nothing else:
 *    not the text, not who sent it.
 */

type PrivacySettings = { hide_notification_content?: boolean } | null | undefined;

/** True unless the person explicitly chose to show message content in notifications. */
export function hidesNotificationContent(settings: PrivacySettings): boolean {
  return settings?.hide_notification_content !== false;
}

/** The text an OS notification may carry for a new message. */
export function messageNotification(settings: PrivacySettings, sender: string, preview: string): { title: string; body: string } {
  // Translated in the user's language (lib/i18n/runtime.ts); the product name stays as is.
  return hidesNotificationContent(settings) ? { title: 'Ledger Chat', body: t('New message') } : { title: `Ledger Chat: ${sender}`, body: preview };
}

type AlertSettings = { hide_notification_content?: boolean; do_not_disturb?: boolean; notifications_private?: boolean } | null | undefined;

/**
 * What a push to the person's own devices may carry when a message arrives in a hidden tab
 * (lib/push/usePushNotifications.ts → /api/push/send). That text passes through our server and the
 * browser's push service, so it follows the same rules as the alert on this device: nothing at
 * all with Do not disturb (unless the chat always notifies, design 217), a muted chat or message
 * alerts off, and no text unless the person
 * turned previews on (14 Dec 2026: the text used to be sent whatever the setting said).
 */
export function pushRelayText(settings: AlertSettings, chatMuted: boolean, preview: string, alwaysNotify = false): { send: boolean; body: string | null } {
  // Design 217: a chat marked "Always notify" still alerts with Do not disturb; a mute still wins.
  if ((settings?.do_not_disturb && !alwaysNotify) || chatMuted || settings?.notifications_private === false) return { send: false, body: null };
  return { send: true, body: hidesNotificationContent(settings) ? null : preview };
}
