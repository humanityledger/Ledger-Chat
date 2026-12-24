/**
 * lib/relay/relay-choice.ts
 *
 * Design 209 (wave 89, ficha docs/plan/fichas/209-relay-propio.md): the relays a person sees and
 * adds in Settings › Calls › Relay, on top of the Ledger Relay client that already exists
 * (lib/relay/relays.ts, lib/relay/client.ts; off unless NEXT_PUBLIC_LEDGER_RELAY=1).
 *
 * Nothing here changes which relay a call uses: iceFromRelays still takes the organisation's
 * relays and the ones added on this device (`hl.relays.user`), probes them and asks the first
 * healthy one for TURN, then falls back to /api/calls/ice. This file only answers, for one relay,
 * the question that decides whether iceFromRelays could use it, and keeps the device list.
 * No new route, setting or server data; the list is not synced to other devices.
 */
import type { Relay, RelayInfo } from './relays';
import { normaliseRelayUrl, saveUserRelays, userRelays } from './relays';
import { relayTurn } from './client';

/** The longest a check may take, both requests together. */
export const RELAY_CHECK_TIMEOUT_MS = 8000;

/** What a check found. Only 'ok' means the app's calls could use this relay. */
export type RelayCheck = 'ok' | 'invalid' | 'unreachable' | 'not-a-relay' | 'no-turn' | 'no-access';

type Storage2 = Pick<Storage, 'getItem' | 'setItem'>;

/** Why a typed address is refused, as a dictionary key; null when it is a usable https origin. */
export function relayUrlProblem(input: string): string | null {
  if (!input.trim()) return "Type the relay's address.";
  return normaliseRelayUrl(withScheme(input)) ? null : 'Use an https address with no path, like https://relay.example.org.';
}

/** "relay.example.org" is read as https://relay.example.org; any other scheme is kept, and refused. */
export function withScheme(input: string): string {
  const s = input.trim();
  return /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
}

/**
 * Asks the relay what iceFromRelays would ask: its /v0/info (protocol ledger-relay/0 with TURN)
 * and then /v0/turn without a token, as the app does. A relay that only serves its organisation's
 * tokens answers 'no-access'. Never throws.
 */
export async function checkRelay(input: string, fetchImpl: typeof fetch = fetch, timeoutMs = RELAY_CHECK_TIMEOUT_MS): Promise<RelayCheck> {
  const url = normaliseRelayUrl(withScheme(input));
  if (!url) return 'invalid';
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  const bounded: typeof fetch = (i, init) => fetchImpl(i, { ...init, ...(ctrl ? { signal: ctrl.signal } : {}) });
  try {
    let info: RelayInfo | null = null;
    try {
      const res = await bounded(`${url}/v0/info`, { cache: 'no-store', credentials: 'omit' });
      if (!res.ok) return 'unreachable';
      info = (await res.json().catch(() => null)) as RelayInfo | null;
    } catch {
      return 'unreachable';
    }
    if (!info || !String(info.protocol ?? '').startsWith('ledger-relay/0')) return 'not-a-relay';
    if (!info.capabilities?.turn) return 'no-turn';
    if (ctrl?.signal.aborted) return 'unreachable';
    const turn = await relayTurn({ url, source: 'user' }, bounded);
    if (turn) return 'ok';
    return ctrl?.signal.aborted ? 'unreachable' : 'no-access';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** The word a row shows for a check (dictionary key) and its LdStatus kind. */
export function relayCheckStatus(c: RelayCheck | 'checking'): { kind: 'ok' | 'warn' | 'danger' | 'muted'; label: string } {
  switch (c) {
    case 'checking': return { kind: 'muted', label: 'Checking' };
    case 'ok': return { kind: 'ok', label: 'Ready for calls' };
    case 'no-access': return { kind: 'warn', label: 'Only for its organisation' };
    case 'no-turn': return { kind: 'warn', label: 'No relay for calls' };
    case 'not-a-relay': return { kind: 'danger', label: 'Not a Ledger Relay' };
    case 'invalid': return { kind: 'danger', label: 'Not a valid address' };
    default: return { kind: 'danger', label: 'Not answering' };
  }
}

/** Why "Check and add" saved nothing (dictionary key). */
export function relayAddProblem(c: Exclude<RelayCheck, 'ok'> | 'duplicate'): string {
  switch (c) {
    case 'duplicate': return 'That relay is already on the list.';
    case 'invalid': return 'Use an https address with no path, like https://relay.example.org.';
    case 'not-a-relay': return 'That address is not a Ledger Relay.';
    case 'no-turn': return 'This relay does not offer a relay for calls.';
    case 'no-access': return 'This relay only lets its organisation in.';
    default: return 'It did not answer.';
  }
}

/** The rows of the sheet: the organisation's first, then the ones added here; pinning hides those. */
export function relayRows(opts: { organisation: Relay[]; user: Relay[]; pinned: boolean }): Relay[] {
  const seen = new Set<string>();
  const all = opts.pinned ? opts.organisation : [...opts.organisation, ...opts.user];
  return all.filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true)));
}

/** Adds a relay to this device's list. Idempotent: an address already listed is not added twice. */
export function addUserRelay(input: string, storage: Storage2 | null = typeof localStorage !== 'undefined' ? localStorage : null): string[] {
  const url = normaliseRelayUrl(withScheme(input));
  const now = userRelays(storage).map((r) => r.url);
  if (!url || now.includes(url)) return now;
  return saveUserRelays([...now, url], storage);
}

/** Removes a relay from this device's list. Removing one that is not there changes nothing. */
export function removeUserRelay(url: string, storage: Storage2 | null = typeof localStorage !== 'undefined' ? localStorage : null): string[] {
  const now = userRelays(storage).map((r) => r.url);
  if (!now.includes(url)) return now;
  return saveUserRelays(now.filter((u) => u !== url), storage);
}

/** The host part, for the row's title. */
export function relayHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
