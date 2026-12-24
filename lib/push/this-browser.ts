/**
 * lib/push/this-browser.ts (browser): tells the server that this browser gets notifications for an account, or that it no longer does.
 */
const TOLD_KEY = 'hl_push_told';
const DAY = 86_400_000;
const post = (method: 'POST' | 'DELETE', body: unknown) => fetch('/api/push/subscribe', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/**
 * Browsers change their push address by themselves, and another account may have used this one. Once a day the server is told again,
 * so notifications that had stopped without a word come back.
 */
export async function tellAgain(sub: PushSubscription, account: string): Promise<void> {
  const mine = `${account.toLowerCase()} ${sub.endpoint}`;
  try {
    const [at, who] = (localStorage.getItem(TOLD_KEY) ?? '').split('|');
    if (who === mine && Date.now() - Number(at) < DAY) return;
    const r = await post('POST', { subscription: sub.toJSON(), walletAddress: account });
    if (r.ok) localStorage.setItem(TOLD_KEY, `${Date.now()}|${mine}`);
  } catch { /* the next time the chat opens */ }
}

/**
 * Turned off here, or signed out: whoever uses this browser next does not get this account's notifications. It waits for nobody longer
 * than `limitMs`; if the server cannot be told, it finds out when the browser refuses a notification, or when another account asks.
 */
export async function forgetThisBrowser(limitMs = 1500): Promise<PushSubscription | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  let sub: PushSubscription | null = null;
  const work = (async () => {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    sub = (await reg?.pushManager?.getSubscription()) ?? null;
    if (!sub) return;
    localStorage.removeItem(TOLD_KEY);
    await post('DELETE', { endpoint: sub.endpoint });
  })().catch(() => undefined);
  await Promise.race([work, new Promise((r) => setTimeout(r, limitMs))]);
  return sub;
}
