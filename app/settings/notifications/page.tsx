import { redirect } from 'next/navigation';

/**
 * Notification settings live in Settings → Notifications, inside the chat
 * (components/chat/LedgerSettingsFull.tsx, design 208). This address used to show a separate page
 * whose switches were never saved and which promised that only an encrypted signal reached our
 * server; old links now open the real screen (14 Dec 2026), as /settings does.
 */
export default function NotificationSettingsPage(): never {
  redirect('/chat?settings=1');
}
