/**
 * lib/events/client.ts (browser) — the tab's end of the server event channel (phase 3, 2 Dec 2026).
 *
 * One EventSource per tab to /api/chat/events, only when NEXT_PUBLIC_EVENTS_SSE includes the account
 * ("1" = all, "N%" = gradual, lib/flags/rollout.ts). While it is
 * live, the chat's background polls run rarely (LIVE_FALLBACK_MS) and an event makes the right one
 * run at once. Anything else falls back to the normal polling budget (docs/SCALABILITY_PLAN.md §6):
 *
 *   off        — flag off, no EventSource, or signed out          → normal polling
 *   connecting — first connection                                 → normal polling
 *   live       — hello received, the server's subscriber is up   → slow polling + events
 *   degraded   — connected, but events may not cross instances   → normal polling
 *   down       — error, 503, or nothing heard for 70 s           → normal polling, reconnect with backoff
 *
 * After a drop, the first hello fires every kind once, so whatever was missed is fetched.
 * A server rotation (`bye`) reconnects at once and stays live. Logs: `[hl-sync] events-*`.
 */

import { USER_EVENT_KINDS, normAccount, type UserEventKind } from '@/lib/events/kinds';
import { LIVE_FALLBACK_MS, RECONNECT_MS, STALE_AFTER_MS } from '@/lib/events/config';
import { inRollout, ROLLOUT_SALT } from '@/lib/flags/rollout';

export type EventsState = 'off' | 'connecting' | 'live' | 'degraded' | 'down';
type Fn = () => void;

function log(event: string, data: Record<string, unknown> = {}) {
  try { console.info('[hl-sync]', event, data); } catch { /* no console */ }
}

function report(code: 'events_live' | 'events_fallback') {
  // Lazy: pages without the chat do not load the sync service for this.
  void import('@/lib/sync/device-sync-service').then((m) => m.reportSyncCode(code)).catch(() => null);
}

/** NEXT_PUBLIC_EVENTS_SSE: "1" = everyone, "N%" = a stable N % of accounts (lib/flags/rollout.ts). */
export function eventsEnabled(account?: string): boolean {
  return typeof window !== 'undefined' && typeof (window as any).EventSource === 'function'
    && inRollout(process.env.NEXT_PUBLIC_EVENTS_SSE, account ?? '', ROLLOUT_SALT.eventsSse);
}

export class UserEventsClient {
  private es: EventSource | null = null;
  private account: string | null = null;
  private st: EventsState = 'off';
  private lastHeard = 0;
  private failures = 0;
  private missed = false;
  private rotating = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private staleTimer: ReturnType<typeof setInterval> | null = null;
  private readonly listeners = new Map<UserEventKind, Set<Fn>>();
  private readonly stateListeners = new Set<(s: EventsState) => void>();
  private wired = false;

  constructor(private readonly make: (url: string) => EventSource = (url) => new EventSource(url, { withCredentials: true }), private readonly enabled: (account: string) => boolean = eventsEnabled) {}

  get state(): EventsState { return this.st; }
  isLive(): boolean { return this.st === 'live'; }

  on(kind: UserEventKind, fn: Fn): () => void {
    let set = this.listeners.get(kind);
    if (!set) { set = new Set(); this.listeners.set(kind, set); }
    set.add(fn);
    return () => { set!.delete(fn); };
  }

  onState(fn: (s: EventsState) => void): () => void {
    this.stateListeners.add(fn);
    return () => { this.stateListeners.delete(fn); };
  }

  start(account: string | null | undefined): void {
    const a = normAccount(account);
    if (!a || !this.enabled(a)) return;
    if (this.account === a && (this.es || this.reconnectTimer)) return;
    this.stop();
    this.account = a;
    this.wire();
    this.connect();
  }

  stop(): void {
    this.account = null;
    this.closeStream();
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.staleTimer) { clearInterval(this.staleTimer); this.staleTimer = null; }
    this.failures = 0;
    this.missed = false;
    this.setState('off');
  }

  private wire() {
    if (this.wired || typeof window === 'undefined') return;
    this.wired = true;
    const wake = () => {
      if (!this.account || this.es) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
      this.connect();
    };
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', wake);
  }

  private setState(s: EventsState) {
    if (this.st === s) return;
    const was = this.st;
    this.st = s;
    if (s === 'live') { report('events_live'); log('events-live', { from: was }); }
    if (s === 'down' && (was === 'live' || was === 'degraded')) { report('events_fallback'); log('events-fallback', { from: was }); }
    for (const fn of [...this.stateListeners]) { try { fn(s); } catch { /* listener gone */ } }
  }

  private fire(kind: UserEventKind) {
    for (const fn of [...(this.listeners.get(kind) ?? [])]) { try { fn(); } catch { /* one listener does not stop the rest */ } }
  }

  private fireAll() {
    for (const k of USER_EVENT_KINDS) this.fire(k);
  }

  private closeStream() {
    if (this.es) { try { this.es.close(); } catch { /* closed */ } }
    this.es = null;
  }

  private connect() {
    if (!this.account) return;
    this.closeStream();
    if (!this.rotating) this.setState(this.st === 'off' ? 'connecting' : this.st === 'live' || this.st === 'degraded' ? 'down' : this.st);
    let es: EventSource;
    try { es = this.make('/api/chat/events'); } catch { this.fail(); return; }
    this.es = es;
    this.lastHeard = Date.now();
    const heard = () => { this.lastHeard = Date.now(); };
    const modeOf = (e: Event) => { try { return JSON.parse((e as MessageEvent).data || '{}')?.mode === 'live' ? 'live' : 'degraded'; } catch { return 'degraded'; } };

    es.addEventListener('hello', (e) => {
      heard();
      this.failures = 0;
      const catchUp = this.missed;
      this.missed = false;
      this.rotating = false;
      const m = modeOf(e);
      this.setState(m);
      if (catchUp) this.fireAll();
    });
    es.addEventListener('mode', (e) => {
      heard();
      const m = modeOf(e);
      const back = m === 'live' && this.st !== 'live';
      this.setState(m);
      if (back) this.fireAll(); // events may have been lost while degraded
    });
    for (const k of USER_EVENT_KINDS) es.addEventListener(k, () => { heard(); this.fire(k); });
    es.addEventListener('ping', heard);
    es.addEventListener('bye', () => {
      heard();
      this.rotating = true;
      this.connect();
    });
    es.onerror = () => {
      if (this.es !== es) return;
      // CLOSED: the server answered with an error (401, 503...). CONNECTING: the browser retries by itself.
      if ((es as any).readyState === 2) this.fail();
      else { this.rotating = false; this.missed = true; this.setState('down'); }
    };

    if (!this.staleTimer) {
      this.staleTimer = setInterval(() => {
        if (this.es && Date.now() - this.lastHeard > STALE_AFTER_MS) { log('events-stale'); this.fail(); }
      }, 15_000);
    }
  }

  private fail() {
    this.closeStream();
    this.rotating = false;
    this.missed = true;
    this.setState(this.account ? 'down' : 'off');
    if (!this.account) return;
    const delay = RECONNECT_MS[Math.min(this.failures, RECONNECT_MS.length - 1)];
    this.failures += 1;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => { this.reconnectTimer = null; this.connect(); }, delay);
  }
}

const g = (typeof globalThis !== 'undefined' ? globalThis : {}) as { __hlUserEvents?: UserEventsClient };
/** The tab's single client. */
export const userEvents: UserEventsClient = g.__hlUserEvents ?? (g.__hlUserEvents = new UserEventsClient());

/**
 * A poll that steps aside while the stream is live. `poll` is for timers (skipped while live unless
 * the fallback period has passed); `now` is for events and coming back to the tab (always runs).
 */
export function pacedWhileLive(fn: Fn, kind: keyof typeof LIVE_FALLBACK_MS, client: UserEventsClient = userEvents, clock: () => number = Date.now) {
  let last = 0;
  return {
    poll() {
      if (client.isLive() && clock() - last < LIVE_FALLBACK_MS[kind]) return;
      last = clock();
      fn();
    },
    now() {
      last = clock();
      fn();
    },
  };
}
