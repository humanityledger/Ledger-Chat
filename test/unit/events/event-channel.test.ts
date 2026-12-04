/**
 * Phase 3 (2 Dec 2026): the server event channel and its graceful fallback to polling.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';

const h = vi.hoisted(() => ({ caller: '0x1111111111111111111111111111111111111111' }));
vi.mock('@/lib/security/requireWallet', () => ({ requireWallet: async () => ({ walletAddress: h.caller }) }));
// Single instance, no Redis: CI may have a real Redis whose subscriber is still connecting when the
// stream opens ("degraded"). The cross-instance path is the hub's job; here the stream itself is tested.
vi.mock('@/lib/redis/client', () => ({ createSubClient: () => ({ on() {} }), redisClient: {} }));

import { GET } from '@/app/api/chat/events/route';
import { publishUserEvent } from '@/lib/events/publish';
import { userEventHub } from '@/lib/events/hub';
import { UserEventsClient, pacedWhileLive } from '@/lib/events/client';
import { LIVE_FALLBACK_MS, RECONNECT_MS } from '@/lib/events/config';
import { isUserEventKind, normAccount } from '@/lib/events/kinds';

async function readUntil(reader: ReadableStreamDefaultReader<Uint8Array>, needle: string, max = 20): Promise<string> {
  const dec = new TextDecoder();
  let out = '';
  for (let i = 0; i < max && !out.includes(needle); i++) {
    const { value, done } = await reader.read();
    if (done) break;
    out += dec.decode(value);
  }
  return out;
}

describe('GET /api/chat/events', () => {
  it('says hello, forwards an event for this account only, and cleans up on abort', async () => {
    const ac = new AbortController();
    const res = await GET(new Request('http://x/api/chat/events', { signal: ac.signal }) as any);
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    const reader = res.body!.getReader();
    expect(await readUntil(reader, 'event: hello')).toMatch(/retry: 5000[\s\S]*event: hello\ndata: \{"mode":"live"\}/);
    expect(userEventHub.stats().accounts).toBe(1);

    await publishUserEvent('0x2222222222222222222222222222222222222222', 'inbox'); // someone else
    await publishUserEvent(h.caller.toUpperCase(), 'devkey');
    const chunk = await readUntil(reader, 'event: devkey');
    expect(chunk).toContain('event: devkey\ndata: {}');
    expect(chunk).not.toContain('event: inbox');

    ac.abort();
    await new Promise((r) => setTimeout(r, 0));
    expect(userEventHub.stats().accounts).toBe(0);
  });

  it('can be switched off from the server; the body carries no ids or content', async () => {
    process.env.EVENTS_SSE_DISABLED = '1';
    const res = await GET(new Request('http://x/api/chat/events') as any);
    delete process.env.EVENTS_SSE_DISABLED;
    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('300');
    const src = fs.readFileSync('app/api/chat/events/route.ts', 'utf8');
    expect(src).toContain('requireWallet(req)');
    expect(src).not.toMatch(/x-forwarded-for|x-wallet-address|x-web3-address/);
    expect(src).toMatch(/write\(kind\)/); // events carry only their kind
  });
});

describe('vocabulary', () => {
  it('only six kinds, accounts normalised', () => {
    for (const k of ['devkey', 'contacts', 'inbox', 'settings', 'welcome', 'devices']) expect(isUserEventKind(k)).toBe(true);
    expect(isUserEventKind('message')).toBe(false);
    expect(normAccount(' 0xABC123 ')).toBe('0xabc123');
    expect(normAccount('a b')).toBeNull();
    expect(normAccount('email_x@y.z')).toBeNull();
  });
});

class FakeES {
  static last: FakeES | null = null;
  readyState = 0;
  onerror: (() => void) | null = null;
  closed = false;
  private handlers = new Map<string, Array<(e: any) => void>>();
  constructor(public url: string) { FakeES.last = this; }
  addEventListener(t: string, fn: (e: any) => void) { this.handlers.set(t, [...(this.handlers.get(t) ?? []), fn]); }
  emit(t: string, data: unknown = {}) { for (const fn of this.handlers.get(t) ?? []) fn({ data: JSON.stringify(data) }); }
  close() { this.closed = true; this.readyState = 2; }
}

describe('browser client', () => {
  beforeEach(() => { vi.useFakeTimers(); FakeES.last = null; });
  afterEach(() => { vi.useRealTimers(); });

  const make = () => new UserEventsClient((url) => new FakeES(url) as any, () => true);

  it('live after hello; events reach listeners; degraded and errors fall back to polling', () => {
    const c = make();
    const got: string[] = [];
    c.on('inbox', () => got.push('inbox'));
    c.start('0xAA11');
    expect(c.state).toBe('connecting');
    FakeES.last!.emit('hello', { mode: 'live' });
    expect(c.isLive()).toBe(true);
    FakeES.last!.emit('inbox');
    expect(got).toEqual(['inbox']);
    FakeES.last!.emit('mode', { mode: 'degraded' });
    expect(c.isLive()).toBe(false);
    FakeES.last!.emit('mode', { mode: 'live' });
    expect(got).toEqual(['inbox', 'inbox']); // back to live: catch up once
    const es = FakeES.last!;
    es.readyState = 2;
    es.onerror!();
    expect(c.state).toBe('down');
    vi.advanceTimersByTime(RECONNECT_MS[0]);
    expect(FakeES.last).not.toBe(es);
    FakeES.last!.emit('hello', { mode: 'live' });
    expect(c.isLive()).toBe(true);
    expect(got.length).toBe(3); // missed while down: every kind fired once on return
    c.stop();
    expect(c.state).toBe('off');
  });

  it('a server rotation reconnects at once and stays live; silence for 70 s counts as down', () => {
    const c = make();
    c.start('0xbb22');
    FakeES.last!.emit('hello', { mode: 'live' });
    const first = FakeES.last!;
    first.emit('bye');
    expect(FakeES.last).not.toBe(first);
    expect(first.closed).toBe(true);
    expect(c.isLive()).toBe(true);
    FakeES.last!.emit('hello', { mode: 'live' });
    vi.advanceTimersByTime(90_000);
    expect(c.state).toBe('down');
    c.stop();
  });

  it('flag off: never connects', () => {
    const c = new UserEventsClient((url) => new FakeES(url) as any, () => false);
    c.start('0xcc33');
    expect(FakeES.last).toBeNull();
    expect(c.state).toBe('off');
  });

  it('pacedWhileLive: timers step aside while live, events always run', () => {
    let t = 0;
    const c = make();
    let runs = 0;
    const p = pacedWhileLive(() => { runs++; }, 'inbox', c, () => t);
    p.poll(); p.poll();
    expect(runs).toBe(2); // not live: every poll runs
    c.start('0xdd44');
    FakeES.last!.emit('hello', { mode: 'live' });
    p.poll();
    expect(runs).toBe(2);
    p.now();
    expect(runs).toBe(3);
    t += LIVE_FALLBACK_MS.inbox;
    p.poll();
    expect(runs).toBe(4);
    c.stop();
  });
});

describe('producers', () => {
  it('each changed thing tells its account', () => {
    const read = (f: string) => fs.readFileSync(f, 'utf8');
    expect(read('lib/auth/deviceKeyRelay.ts')).toContain("await publishUserEvent(r.wallet, 'devkey');");
    expect(read('app/api/chat/contacts/request/route.ts')).toContain("await publishUserEvent([to, caller], 'contacts');");
    expect(read('app/api/chat/contacts/request/[action]/route.ts')).toContain("await publishUserEvent(caller, 'contacts');");
    expect(read('app/api/chat/settings/route.ts')).toContain("await publishUserEvent(auth.walletAddress, 'settings');");
    // The waiting account hears it too: its own other devices are the ones most likely to add it (2 Dec 2026).
    expect(read('app/api/chat/communities/welcome-queue/route.ts')).toContain("publishUserEvent([caller, ...who], 'welcome')");
    expect(read('app/api/chat/devices/announce/route.ts')).toContain("await publishUserEvent(me, 'devices');");
    // a rejection stays silent for the requester
    expect(read('app/api/chat/contacts/request/[action]/route.ts')).not.toMatch(/REJECTED[\s\S]{0,200}request\.fromAddress\], 'contacts'/);
  });
});
