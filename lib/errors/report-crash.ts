/**
 * A part of the screen failed while drawing: one line in the server log, so that a person's "Something
 * went wrong" can be found and fixed (24 Dec 2026: a crash on an iPhone left no trace anywhere). It goes
 * where delivery problems go (/api/chat/delivery-report): signed-in accounts, no address, no id. The
 * error's words travel without anything between quotes, which could be text of the person.
 */
let last = 0;
export function crashText(zone: string, error: unknown): string {
  const e = error as { name?: unknown; message?: unknown } | null | undefined;
  const words = String(e?.message ?? '').replace(/"[^"]*"|“[^”]*”|`[^`]*`/g, '"…"').replace(/'(?![\w$.]{1,40}')[^']*'/g, "'…'").replace(/https?:\/\/\S+/g, (u) => u.split('/').pop() || 'url');
  return `${zone}: ${String(e?.name ?? 'Error')}: ${words}`.slice(0, 160);
}
export function reportCrash(zone: string, error: unknown, now = Date.now()): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function' || (now >= last && now - last < 10_000)) return; // a clock set back does not silence it
  last = now;
  const ua = navigator.userAgent || '';
  const browser = /Edg\//.test(ua) ? 'edge' : /Firefox\//.test(ua) ? 'firefox' : /Chrome\//.test(ua) ? 'chrome' : /Safari\//.test(ua) ? 'safari' : 'other';
  try {
    void fetch('/api/chat/delivery-report', {
      method: 'POST', credentials: 'include', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'render_crash', error: crashText(zone, error), browser, mobile: /Mobi|iPhone|Android/.test(ua) }),
    }).catch(() => {});
  } catch { /* reporting never breaks anything */ }
}
