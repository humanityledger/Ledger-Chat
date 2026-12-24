/**
 * lib/push/web-push.ts (server only): the web-push module, loaded by Node and not by the bundler
 * (serverExternalPackages). Until 24 Dec 2026 it was not among the dependencies and the bundler put an
 * empty module in its place, so every notification failed: "webpush.setVapidDetails is not a function".
 */
export async function loadWebPush(): Promise<any> {
  const m: any = await import('web-push');
  const api = typeof m.setVapidDetails === 'function' ? m : m.default;
  if (typeof api?.setVapidDetails !== 'function') throw new Error('web-push is not available');
  return api;
}
