/**
 * lib/push/notifyOwnDevices.ts (server only): a web push notification to the account's own subscribed
 * device, sent by the server itself (no caller-supplied text, so it cannot be used for phishing).
 *
 * 29 Nov 2026: a phone that passed ZKPassport waits for the computer that holds the account's passkey
 * (components/connect/AddThisDevice.tsx). The computer only saw the request while Ledger Chat was open in
 * a visible tab, so the request usually expired unseen. Now the server also pushes a notification.
 *
 * Best effort: without VAPID keys (NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY), without the web-push
 * module or without a subscription it does nothing. It never throws.
 */
import { createRequire } from 'module';

export async function notifyOwnDevices(wallet: string, msg: { title: string; body: string; url: string }): Promise<boolean> {
  const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY;
  if (!vapidPublic || !vapidPrivate || !/^0x[0-9a-f]{40}$/i.test(wallet)) return false;
  const address = wallet.toLowerCase();
  try {
    const { prisma } = await import('@/lib/prisma');
    const sub = await (prisma as any).pushSubscription.findUnique({ where: { walletAddress: address } });
    if (!sub) return false;
    const webpush = createRequire(import.meta.url)('web-push');
    webpush.setVapidDetails(process.env.VAPID_EMAIL || 'mailto:contact@ledgerchat.org', vapidPublic, vapidPrivate);
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ title: msg.title, body: msg.body, icon: '/icon.png', badge: '/icon.png', url: msg.url }),
        { TTL: 900, urgency: 'high' },
      );
      return true;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) {
        await (prisma as any).pushSubscription.delete({ where: { walletAddress: address } }).catch(() => {});
      }
      return false;
    }
  } catch {
    return false;
  }
}
