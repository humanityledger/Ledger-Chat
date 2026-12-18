/**
 * The service worker's URL, the same in every place that registers it (V02, V03; prompt «arranque y
 * visibilidad», 18 Dec 2026). It carries the build (NEXT_PUBLIC_BUILD_EPOCH, set once per
 * `next build`), so each deploy installs a new worker, which drops the pages cached by the previous
 * build. The worker's cache name was a fixed date: pages saved by an older build were served while
 * offline, and their scripts no longer existed. All registrations must use this one URL, or the
 * browser would swap workers back and forth.
 */
export function serviceWorkerUrl(epoch: string | undefined = process.env.NEXT_PUBLIC_BUILD_EPOCH): string {
  return /^\d{13}$/.test(epoch ?? '') ? `/sw.js?v=${epoch}` : '/sw.js';
}
