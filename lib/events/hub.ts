/**
 * lib/events/hub.ts (server only) — one Redis subscriber per app instance, fanned out to every open
 * event stream of that instance (phase 3, 2 Dec 2026). An account's channel is subscribed while at
 * least one of its tabs is connected here, and unsubscribed when the last one leaves.
 *
 * Without a real Redis (tests, local) the hub is local only, which is complete on a single instance.
 * With Redis configured but its subscriber down, healthy() is false: the stream tells its tabs to
 * keep polling at the normal cadence ("degraded") until it is back.
 */

import { createSubClient } from '@/lib/redis/client';
import { USER_EVENT_PREFIX, isUserEventKind, userEventChannel, type UserEventKind } from '@/lib/events/kinds';

type Listener = (kind: UserEventKind) => void;
type HealthListener = (healthy: boolean) => void;

class UserEventHub {
  private readonly listeners = new Map<string, Set<Listener>>();
  private readonly health = new Set<HealthListener>();
  private sub: any = null;
  private tried = false;
  private real = false;
  private ready = false;

  private subscriber(): any {
    if (this.tried) return this.sub;
    this.tried = true;
    try {
      const s: any = createSubClient('user-events');
      if (s && typeof s.subscribe === 'function' && typeof s.unsubscribe === 'function' && typeof s.on === 'function') {
        this.sub = s;
        this.real = true;
        this.ready = s.status === 'ready';
        s.on('message', (channel: string, message: string) => this.onMessage(channel, message));
        s.on('ready', () => { this.setReady(true); this.resubscribeAll(); });
        s.on('end', () => this.setReady(false));
        s.on('close', () => this.setReady(false));
        s.on('error', () => { /* logged by the factory */ });
      }
    } catch {
      this.sub = null;
      this.real = false;
    }
    return this.sub;
  }

  private setReady(v: boolean) {
    if (this.ready === v) return;
    this.ready = v;
    for (const h of this.health) { try { h(this.healthy()); } catch { /* listener gone */ } }
  }

  private resubscribeAll() {
    const channels = [...this.listeners.keys()].map(userEventChannel);
    if (channels.length && this.sub) void Promise.resolve(this.sub.subscribe(...channels)).catch(() => null);
  }

  private onMessage(channel: string, message: string) {
    if (!channel.startsWith(USER_EVENT_PREFIX) || !isUserEventKind(message)) return;
    this.deliver(channel.slice(USER_EVENT_PREFIX.length), message);
  }

  private deliver(account: string, kind: UserEventKind) {
    const set = this.listeners.get(account);
    if (!set) return;
    for (const fn of [...set]) { try { fn(kind); } catch { /* one bad listener does not stop the rest */ } }
  }

  /** True when events published on any instance reach this one. */
  healthy(): boolean {
    this.subscriber();
    return !this.real || this.ready;
  }

  /** Whether a real Redis carries events between instances. */
  crossInstance(): boolean {
    this.subscriber();
    return this.real;
  }

  onHealth(fn: HealthListener): () => void {
    this.health.add(fn);
    return () => { this.health.delete(fn); };
  }

  on(account: string, fn: Listener): () => void {
    const s = this.subscriber();
    let set = this.listeners.get(account);
    if (!set) {
      set = new Set();
      this.listeners.set(account, set);
      if (s && this.ready) void Promise.resolve(s.subscribe(userEventChannel(account))).catch(() => null);
    }
    set.add(fn);
    return () => {
      const cur = this.listeners.get(account);
      if (!cur) return;
      cur.delete(fn);
      if (cur.size === 0) {
        this.listeners.delete(account);
        if (s && this.ready) void Promise.resolve(s.unsubscribe(userEventChannel(account))).catch(() => null);
      }
    };
  }

  /** Same-instance delivery: used when no real Redis is configured or a publish failed. */
  emitLocal(account: string, kind: UserEventKind) {
    this.deliver(account, kind);
  }

  stats() {
    let tabs = 0;
    for (const s of this.listeners.values()) tabs += s.size;
    return { accounts: this.listeners.size, tabs, crossInstance: this.real, healthy: !this.real || this.ready };
  }
}

const g = globalThis as unknown as { __hlUserEventHub?: UserEventHub };
export const userEventHub: UserEventHub = g.__hlUserEventHub ?? (g.__hlUserEventHub = new UserEventHub());
