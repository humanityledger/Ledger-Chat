'use client';
/**
 * Verified names in the browser (the gold tick, 29 Nov 2026).
 *
 * One cache for the whole app: addresses asked for in the same moment go to /api/personhood/names in
 * one request, answers are kept for five minutes, and every component that shows a name re-renders when
 * an answer arrives. `undefined` = not asked yet, `null` = not verified, string = verified ("" = verified,
 * name not kept yet).
 */
import { useEffect, useSyncExternalStore } from 'react';

const TTL_MS = 5 * 60 * 1000;
const ADDR = /^0x[0-9a-f]{40}$/;

const cache = new Map<string, { v: string | null; at: number }>();
const queue = new Set<string>();
const inflight = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  version++;
  listeners.forEach((l) => { try { l(); } catch { /* listener gone */ } });
}

async function flush() {
  timer = null;
  const waiting = Array.from(queue).filter((a) => !inflight.has(a));
  const batch = waiting.slice(0, 200);
  queue.clear();
  // 29 Nov 2026: a community with more than 200 members used to drop everyone past the first 200, who
  // then never showed the gold tick. The rest now go in the next request.
  for (const a of waiting.slice(200)) queue.add(a);
  if (queue.size && !timer) timer = setTimeout(() => { void flush(); }, 40);
  if (batch.length === 0) return;
  batch.forEach((a) => inflight.add(a));
  try {
    const r = await fetch(`/api/personhood/names?a=${batch.join(',')}`, { credentials: 'include' });
    if (!r.ok) {
      // Busy or briefly down: ask again in a few seconds. Signed out (401): nothing to ask.
      if (r.status === 429 || r.status >= 500) setTimeout(() => prefetchVerifiedNames(batch), 5000);
      return;
    }
    const { names = {} } = (await r.json()) as { names?: Record<string, string> };
    const now = Date.now();
    for (const a of batch) cache.set(a, { v: typeof names[a] === 'string' ? names[a] : null, at: now });
    emit();
  } catch {
    /* offline: asked again next time */
  } finally {
    batch.forEach((a) => inflight.delete(a));
  }
}

/** Ask for these addresses (batched); cheap to call often. */
export function prefetchVerifiedNames(addresses: Array<string | null | undefined>): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  for (const raw of addresses) {
    const a = String(raw || '').toLowerCase();
    if (!ADDR.test(a)) continue;
    const hit = cache.get(a);
    if (hit && now - hit.at < TTL_MS) continue;
    queue.add(a);
  }
  if (queue.size && !timer) timer = setTimeout(() => { void flush(); }, 40);
}

/** The cached answer for one address (see the header for the meaning of each value). */
export function verifiedNameOf(address: string | null | undefined): string | null | undefined {
  const a = String(address || '').toLowerCase();
  return ADDR.test(a) ? cache.get(a)?.v : undefined;
}

/** For tests and sign-out. */
export function clearVerifiedNames(): void {
  cache.clear();
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** Re-renders the caller whenever a verified name arrives; the value changes each time. */
export function useVerifiedNamesVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}

/** One address: { verified, name }. Asks for it on mount. */
export function useVerifiedName(address: string | null | undefined): { verified: boolean; name: string | null } {
  useVerifiedNamesVersion();
  useEffect(() => { prefetchVerifiedNames([address]); }, [address]);
  const v = verifiedNameOf(address);
  return { verified: typeof v === 'string', name: v ? v : null };
}
