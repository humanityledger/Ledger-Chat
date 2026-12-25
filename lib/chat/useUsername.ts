'use client';

/**
 * lib/chat/useUsername.ts — the signed-in account's username and profile link, from
 * /api/chat/username. One shared copy per page: every screen that shows the username (settings,
 * profile, the QR sheet) sees the same value right after a change.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { askAbout } from '@/lib/transparency/device';
import { canonicalUsername, LINK_TOKEN_RE, profileLink } from './usernames';

export interface UsernameState {
  loaded: boolean;
  username: string | null;
  linkToken: string | null;
  /** Why the last load failed (shown with a Try again button), or null. */
  error: string | null;
}

let state: UsernameState = { loaded: false, username: null, linkToken: null, error: null };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const set = (next: UsernameState) => {
  state = next;
  listeners.forEach((l) => l());
};

export class UsernameError extends Error {
  constructor(message: string, readonly problem?: string, readonly suggestions: string[] = []) {
    super(message);
    this.name = 'UsernameError';
  }
}

async function call(method: 'GET' | 'PUT' | 'POST' | 'DELETE', body?: unknown) {
  const res = await fetch('/api/chat/username', {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new UsernameError(data.error || (method === 'GET' ? 'Could not load your username. Check your connection and try again.' : 'Could not save. Try again.'), data.problem, Array.isArray(data.suggestions) ? data.suggestions : []);
  return { username: (data.username as string | null) ?? null, linkToken: (data.linkToken as string | null) ?? null };
}

function load(force = false) {
  if (loading && !force) return loading;
  loading = call('GET')
    .then((d) => set({ loaded: true, error: null, ...d }))
    .catch((e) => set({ ...state, loaded: true, error: e instanceof Error ? e.message : 'Could not load your username. Try again.' }))
    .finally(() => {
      loading = null;
    });
  return loading;
}

export function useUsername(enabled = true) {
  const snap = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
  useEffect(() => {
    if (!enabled) return;
    if (!state.loaded) void load();
    let lastRefresh = 0;
    const refreshIfStale = () => {
      const now = Date.now();
      if (now - lastRefresh < 5_000) return;
      lastRefresh = now;
      void load(true);
    };
    const onVis = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') refreshIfStale();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', refreshIfStale);
      window.addEventListener('hl:device-sync', refreshIfStale);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', refreshIfStale);
        window.removeEventListener('hl:device-sync', refreshIfStale);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [enabled]);

  const save = useCallback(async (name: string) => set({ loaded: true, error: null, ...(await call('PUT', { username: canonicalUsername(name) })) }), []);
  const resetLink = useCallback(async () => set({ loaded: true, error: null, ...(await call('POST', { action: 'reset-link' })) }), []);
  const remove = useCallback(async () => set({ loaded: true, error: null, ...(await call('DELETE')) }), []);

  const link = snap.linkToken && LINK_TOKEN_RE.test(snap.linkToken) && typeof window !== 'undefined' ? profileLink(window.location.origin, snap.linkToken) : null;
  return { ...snap, link, save, resetLink, remove, reload: () => load(true) };
}

/** Is this username free right now? null while unknown (offline, rate limited). */
export async function usernameAvailable(name: string, mine: string | null): Promise<boolean | null> {
  const u = canonicalUsername(name);
  if (mine && u === mine) return true;
  try {
    const res = await fetch(`/api/chat/username/lookup?u=${encodeURIComponent(u)}`, { cache: 'no-store' });
    if (res.status === 404) return true;
    if (res.ok) return false;
    // 503: the store is down, so availability is unknown (Save will say why).
    return null;
  } catch {
    return null;
  }
}

/** `moved`: this device knew the name as another person's (lib/transparency; false while the log of names is off). */
export interface FoundByName { address: string; username: string; moved: boolean }

/**
 * The account behind an exact username, or null. With the log of names on, an answer without a valid proof
 * throws and opens nothing. That nobody has a name is not checked: that lie opens no chat with anybody.
 */
export async function lookupUsername(name: string): Promise<(FoundByName & { name: string | null }) | null> {
  const username = canonicalUsername(name);
  const ask = askAbout(username);
  const res = await fetch(`/api/chat/username/lookup?u=${encodeURIComponent(username)}${ask?.from ? `&from=${ask.from}` : ''}${ask?.since ? `&since=${ask.since}` : ''}`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(res.status === 429 ? 'Too many searches. Wait a minute.' : 'Search is unavailable right now.');
  const d = await res.json();
  if (!d?.found) return null;
  const address = String(d.address).toLowerCase();
  const moved = ask ? (await ask.confirm({ address, proof: d.proof })).moved : false;
  return { address, username, name: d.name ?? null, moved };
}

/** The account behind a profile link token, or null when the link was reset or never existed. */
export async function openProfileLink(token: string): Promise<FoundByName | null> {
  const open = async (from: number | null) => {
    const res = await fetch('/api/chat/username/link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, ...(from && { from }) }), cache: 'no-store' });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(res.status === 429 ? 'Too many requests. Wait a minute.' : 'This link could not be opened right now.');
    const d = await res.json();
    return d?.found ? { address: String(d.address).toLowerCase(), username: canonicalUsername(String(d.username)), proof: d.proof as unknown } : null;
  };
  // What this device saw of the log is the same for every name, and the link does not say its name yet.
  const hit = await open(askAbout('')?.from ?? null);
  if (!hit) return null;
  const ask = askAbout(hit.username);
  const moved = ask ? (await ask.confirm(hit)).moved : false;
  return { address: hit.address, username: hit.username, moved };
}

/**
 * Did my own username point to somebody else since this device last looked? The number of times, 0 when it did
 * not, or null when there is nothing to say (no username, names not checked, no connection).
 */
export async function strangersOnMyName(me: string): Promise<{ username: string; times: number } | null> {
  try {
    const { username } = await call('GET');
    const ask = username ? askAbout(username) : null;
    if (!username || !ask) return null;
    const res = await fetch(`/api/chat/username/lookup?u=${encodeURIComponent(username)}${ask.from ? `&from=${ask.from}` : ''}${ask.since ? `&since=${ask.since}` : ''}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const d = await res.json();
    return { username, times: (await ask.confirm({ address: d?.address ?? null, proof: d?.proof }, me)).strangers };
  } catch {
    // A proof that fails stops every search by name already (lookupUsername); here it is not a stranger.
    return null;
  }
}
