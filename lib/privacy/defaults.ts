import { t } from '@/lib/i18n/runtime';
/**
 * lib/privacy/defaults.ts — privacy is the default; sharing is what a person turns on.
 *
 * A setting that has never been touched (undefined) reads as the private choice. Alignment item 51.
 *  - Notification previews: hidden unless the person turned them on. The operating system's
 *    notification centre, lock screen and any push relay then see "New message" and nothing else:
 *    not the text, not who sent it.
 */

type PrivacySettings = { hide_notification_content?: boolean; notification_show_sender?: boolean } | null | undefined;

/** True unless the person explicitly chose to show message content in notifications. */
export function hidesNotificationContent(settings: PrivacySettings): boolean {
  return settings?.hide_notification_content !== false;
}

/**
 * What an alert shows (Settings › Notifications, designs 208 and 290): the text, only who wrote
 * («Only the name», `notification_show_sender`, which counts only while the text is hidden) or
 * only «New message». Never touched: the private choice.
 */
export type AlertShows = 'text' | 'name' | 'none';
export function alertShows(settings: PrivacySettings): AlertShows {
  if (!hidesNotificationContent(settings)) return 'text';
  return settings?.notification_show_sender === true ? 'name' : 'none';
}

/**
 * The text an OS notification may carry for a new message. The name is written by the device that
 * shows the alert: with «Only the name» nothing more goes through a server (pushRelayText still
 * sends neither the name nor the text).
 */
export function messageNotification(settings: PrivacySettings, sender: string, preview: string): { title: string; body: string } {
  // Translated in the user's language (lib/i18n/runtime.ts); the product name stays as is.
  const shows = alertShows(settings);
  if (shows === 'text') return { title: `Ledger Chat: ${sender}`, body: preview };
  if (shows === 'name' && sender.trim()) return { title: sender.trim(), body: t('Wrote to you') };
  return { title: 'Ledger Chat', body: t('New message') };
}

/**
 * Design 291: the alert of an incoming call while the page is hidden, by the same rules. With the
 * text or «Only the name», the caller's name and the kind of call; with only «New message», no name.
 */
export function callNotification(settings: PrivacySettings, caller: string, kind: 'audio' | 'video'): { title: string; body: string } {
  const name = caller.trim();
  if (alertShows(settings) !== 'none' && name) {
    return { title: name, body: kind === 'video' ? t('Video call · Ledger Chat') : t('Voice call · Ledger Chat') };
  }
  return { title: kind === 'video' ? t('Incoming video call') : t('Incoming voice call'), body: 'Ledger Chat' };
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
