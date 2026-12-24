/**
 * lib/push/notifyOwnDevices.ts (server only): a web push notification to the account's own subscribed
 * devices, sent by the server itself (no caller-supplied text, so it cannot be used for phishing).
 *
 * 29 Nov 2026: a phone that passed ZKPassport waits for the computer that holds the account's passkey
 * (components/connect/AddThisDevice.tsx). The computer only saw the request while Ledger Chat was open in
 * a visible tab, so the request usually expired unseen. Now the server also pushes a notification.
 *
 * Best effort: without VAPID keys (NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY), without the web-push
 * module or without a subscription it does nothing. It never throws. True when at least one device took it.
 */
import { sendToDevices } from './devices';

export async function notifyOwnDevices(wallet: string, msg: { title: string; body: string; url: string }): Promise<boolean> {
  if (!/^0x[0-9a-f]{40}$/i.test(wallet)) return false;
  try {
    const r = await sendToDevices(wallet.toLowerCase(), { title: msg.title, body: msg.body, icon: '/icon.png', badge: '/icon.png', url: msg.url }, { TTL: 900, urgency: 'high' });
    return r.sent > 0;
  } catch {
    return false;
  }
}
