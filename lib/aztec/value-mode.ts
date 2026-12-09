/**
 * Exits-only mode: the incident lever between "everything on" and "wallet off".
 *
 *   open        new payments, shielding and new agreements allowed (subject to every other gate)
 *   exits-only  nothing new goes in; claim, refund, cancel, withdraw, accepting an invitation already
 *               received and moving your own private balance to your own public balance still work
 *
 * Two sources, the stricter wins:
 *   - NEXT_PUBLIC_AZTEC_VALUE_MODE, inlined at build time (a build can only ever be stricter)
 *   - AZTEC_VALUE_MODE on the server, read at every new value action through GET /api/aztec/value-mode,
 *     so the operator can stop new value without a code change and tabs already open obey it.
 * The server can only restrict, never authorise: it is not a new trust point for funds.
 * Fail-closed: an unknown value, an unreachable server or a malformed answer means exits-only.
 *
 * Build floor (9 Dec 2026). A tab can stay open for days on the build it loaded. When a fix to the
 * value path ships, the tabs still running the old code would keep moving money with it. The server
 * now also answers `minBuild`: the oldest build (NEXT_PUBLIC_BUILD_EPOCH, set once per `next build`
 * in next.config.js) that may still start new value. An older tab is exits-only until it reloads,
 * so it can still claim, refund, cancel and withdraw: a reload is never needed to get money out.
 * Set with AZTEC_MIN_CLIENT_BUILD on the server: empty (no floor), "current" (the build the server
 * runs) or a UTC time such as 2026-12-10T12:00:00Z. Anything else pauses new value (parseMinBuild).
 */
export type ValueMode = 'open' | 'exits-only';

export const EXITS_ONLY_MESSAGE =
  'New private payments and agreements are paused. You can still claim, refund, cancel or withdraw open agreements.';
export const VALUE_MODE_UNCONFIRMED_MESSAGE =
  'Could not confirm that new private payments are allowed right now, so nothing was sent. Check your connection and try again.';
export const STALE_BUILD_MESSAGE =
  'This page runs an older version of Ledger Chat, so nothing was sent. Reload the page to make new payments. Claims, refunds and withdrawals still work.';

/** Unset or "open" is open; "exits-only" is exits-only; anything else is exits-only. */
export function parseValueMode(raw: unknown): ValueMode {
  if (raw === undefined || raw === null || raw === '' || raw === 'open') return 'open';
  return 'exits-only';
}

const BUILD_MODE: ValueMode = parseValueMode(process.env.NEXT_PUBLIC_AZTEC_VALUE_MODE);

/** When this bundle was built, in ms since the epoch (next.config.js). NaN when unknown, which no floor accepts. */
export function buildEpochOf(raw: unknown): number {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return /^\d{10,16}$/.test(s) ? Number(s) : Number.NaN;
}
export const CLIENT_BUILD_EPOCH: number = buildEpochOf(process.env.NEXT_PUBLIC_BUILD_EPOCH);

/**
 * next.config.js sets the epoch once and hands it to its build workers through the environment, so
 * client and server bundles of one build carry the same value. This margin only absorbs a worker that
 * evaluated the config on its own; two real builds are always minutes apart.
 */
export const BUILD_FLOOR_TOLERANCE_MS = 60_000;

export type MinBuild = { minBuild: number | null } | { invalid: true };

/**
 * AZTEC_MIN_CLIENT_BUILD on the server:
 *   empty            no floor
 *   "current"        the build this server runs (every older tab must reload before new value)
 *   UTC time         2026-12-10T12:00Z, 2026-12-10T12:00:00Z or 2026-12-10T12:00:00.000Z
 *   epoch in ms      13 digits
 * Anything else is invalid, and the route answers exits-only: a typo pauses, it never opens.
 */
export function parseMinBuild(raw: unknown, serverBuild: number): MinBuild {
  const s = typeof raw === 'string' ? raw.trim() : raw === undefined || raw === null ? '' : String(raw);
  if (s === '') return { minBuild: null };
  if (s === 'current') return Number.isFinite(serverBuild) ? { minBuild: serverBuild } : { invalid: true };
  if (/^\d{13}$/.test(s)) return { minBuild: Number(s) };
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(s)) {
    const t = Date.parse(s);
    return Number.isFinite(t) ? { minBuild: t } : { invalid: true };
  }
  return { invalid: true };
}

/** True when a client built at `clientBuild` is below the floor. Unknown build: below any floor. */
export function belowFloor(clientBuild: number, minBuild: number): boolean {
  if (!Number.isFinite(clientBuild)) return true;
  return clientBuild + BUILD_FLOOR_TOLERANCE_MS < minBuild;
}

export interface ValueModeResult {
  mode: ValueMode;
  /** Set when the server's answer could not be obtained (and the mode is exits-only because of it). */
  unconfirmed?: boolean;
  /** Set when this tab's build is older than the server's floor: exits-only until the page reloads. */
  stale?: boolean;
}

export async function currentValueMode(
  fetchImpl: typeof fetch = globalThis.fetch,
  buildMode: ValueMode = BUILD_MODE,
  timeoutMs = 5000,
  clientBuild: number = CLIENT_BUILD_EPOCH,
): Promise<ValueModeResult> {
  if (buildMode !== 'open') return { mode: 'exits-only' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : undefined;
  try {
    const res = await fetchImpl('/api/aztec/value-mode', { cache: 'no-store', signal: ctrl?.signal });
    if (!res.ok) return { mode: 'exits-only', unconfirmed: true };
    const body: unknown = await res.json();
    if (!body || typeof body !== 'object') return { mode: 'exits-only', unconfirmed: true };
    const { mode, minBuild } = body as { mode?: unknown; minBuild?: unknown };
    if (mode !== 'open' && mode !== 'exits-only') return { mode: 'exits-only', unconfirmed: true };
    if (mode === 'exits-only') return { mode };
    // An answer without the field comes from a server that predates the floor: no floor.
    if (minBuild === undefined || minBuild === null) return { mode };
    if (typeof minBuild !== 'number' || !Number.isFinite(minBuild)) return { mode: 'exits-only', unconfirmed: true };
    return belowFloor(clientBuild, minBuild) ? { mode: 'exits-only', stale: true } : { mode };
  } catch {
    return { mode: 'exits-only', unconfirmed: true };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** The sentence to show for a result, or null when new value may enter. */
export function pausedMessage(r: ValueModeResult | null | undefined): string | null {
  if (!r || r.mode === 'open') return null;
  if (r.stale) return STALE_BUILD_MESSAGE;
  return r.unconfirmed ? VALUE_MODE_UNCONFIRMED_MESSAGE : EXITS_ONLY_MESSAGE;
}

/** Throws unless new value may enter right now. Call immediately before the action, never cache the answer. */
export async function assertNewValueAllowed(fetchImpl?: typeof fetch, buildMode?: ValueMode, clientBuild?: number): Promise<void> {
  const r = await currentValueMode(fetchImpl, buildMode, undefined, clientBuild);
  const message = pausedMessage(r);
  if (message === null) return;
  throw new ValuePausedError(message);
}

export class ValuePausedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValuePausedError';
  }
}
