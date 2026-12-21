/**
 * lib/errors/catalog.ts — E-1005: single plain-language error catalog and secret-free diagnostics.
 *
 * User-facing messages never expose protocol jargon or secrets (keys, amounts, full addresses).
 * Every entry maps to an E-xxx identifier from docs/plan/ERRORES_ENTRE_PERSONAS.md.
 *
 * Hardening (21 Dec 2026), before humanError uses it as a last resort:
 *  - the cause chain and AggregateError.errors are walked (depth at most 5, cycles ignored);
 *  - each text is cut to MAX_CLASSIFY_INPUT characters before any pattern runs;
 *  - no pattern uses an unbounded `.*` or `.+` (bounded gaps only), so every match is linear;
 *  - two passes: every entry's specific `match` first, then the broad words (`broad`), so "fee juice", "timeout" or
 *    "cancelled" never win over a more precise reason found anywhere in the chain.
 */
export type ErrorSeverity = 'info' | 'warn' | 'error';

export interface ErrorCatalogEntry {
  id: string;
  /** Specific wording: checked for every entry before any broad pattern. */
  match: RegExp;
  /** Broad wording, checked only when no specific pattern matched. */
  broad?: RegExp;
  message: string;
  action: string;
  severity: ErrorSeverity;
  retry: boolean;
}

export const MAX_CLASSIFY_INPUT = 2048;
const MAX_DEPTH = 5;
const GAP = '[^\\n]{0,80}';
const re = (src: string) => new RegExp(src.replace(/~/g, GAP), 'i');

export const ERROR_CATALOG: readonly ErrorCatalogEntry[] = [
  {
    id: 'E-301',
    match: re('user rejected|user denied|rejected the request|denied message signature'),
    broad: /\bcancel(?:l)?ed\b/i,
    message: 'You cancelled the confirmation. Nothing was sent.',
    action: 'Review the details and try again when ready.',
    severity: 'info',
    retry: true,
  },
  {
    id: 'E-213',
    match: re('rollup~changed|different rollup|rollup version'),
    message: 'The network version changed. No transaction was sent.',
    action: 'Refresh the app to load the current network configuration.',
    severity: 'error',
    retry: false,
  },
  {
    id: 'E-207',
    match: /exits[- ]only|payments? (?:are )?paused/i,
    message: 'New private payments are temporarily paused. Your funds stay yours to move out.',
    action: 'Wait for payments to reopen or withdraw your own balance.',
    severity: 'warn',
    retry: false,
  },
  {
    id: 'E-210',
    match: re('another tab|opfs~lock|database~locked'),
    message: 'Your private wallet is already open in another tab.',
    action: 'Close the other tab or switch the wallet to this tab.',
    severity: 'info',
    retry: true,
  },
  {
    id: 'E-302',
    match: re('out of memory|wasm~memory|allocation failed|\\boom\\b'),
    message: 'This device ran low on memory while preparing the payment.',
    action: 'Close other tabs or continue on a desktop browser.',
    severity: 'error',
    retry: true,
  },
  {
    id: 'E-702',
    match: re('prf~not supported|no_prf'),
    message: 'This browser does not support the passkey protection Ledger Chat requires.',
    action: 'Use a current Safari, Chrome, or Edge browser, or sign in with a wallet.',
    severity: 'warn',
    retry: false,
  },
  {
    id: 'E-310',
    // Not "already exists": the SDK says that of accounts and contracts too, which are not payments.
    match: /duplicate nullifier|already spent/i,
    message: 'This payment may already have been processed.',
    action: 'Check your wallet activity before sending again.',
    severity: 'warn',
    retry: false,
  },
  {
    id: 'E-205',
    match: re('insufficient balance|balance~too low|not enough~tokens'),
    message: 'Your private balance is too low for this payment.',
    action: 'Lower the amount or move tokens into your private balance first.',
    severity: 'warn',
    retry: false,
  },
  {
    id: 'E-202',
    match: /insufficient fee|not enough fee juice/i,
    broad: /fee juice/i,
    message: 'Your account needs more Fee Juice to pay the network fee.',
    action: 'Add Fee Juice or ask a contact for a fee link.',
    severity: 'warn',
    retry: false,
  },
  {
    id: 'E-306',
    match: /\b429\b|rate limit|too many requests/i,
    message: 'The network node is busy right now.',
    action: 'Wait a moment and try again.',
    severity: 'warn',
    retry: true,
  },
  {
    id: 'E-307',
    match: /failed to fetch|networkerror|enotfound|econnrefused/i,
    broad: /timeout|timed out/i,
    message: 'Could not reach the network. If you already sent a payment, check Activity before retrying.',
    action: 'Check your connection and retry.',
    severity: 'warn',
    retry: true,
  },
];

/** The texts of an error and of its causes, outermost first, each capped. */
function texts(err: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<unknown>();
  const walk = (e: unknown, depth: number) => {
    if (e === null || e === undefined || depth > MAX_DEPTH || seen.has(e)) return;
    seen.add(e);
    const raw = typeof e === 'string' ? e : e instanceof Error ? e.message : typeof (e as { message?: unknown }).message === 'string' ? (e as { message: string }).message : '';
    if (raw) out.push(raw.slice(0, MAX_CLASSIFY_INPUT));
    if (typeof e !== 'object') return;
    const errors = (e as { errors?: unknown }).errors;
    if (Array.isArray(errors)) for (const x of errors.slice(0, 16)) walk(x, depth + 1);
    walk((e as { cause?: unknown }).cause, depth + 1);
  };
  walk(err, 1);
  return out;
}

export function classifyError(err: unknown): ErrorCatalogEntry | null {
  const all = texts(err);
  if (!all.length) return null;
  for (const entry of ERROR_CATALOG) if (all.some((t) => entry.match.test(t))) return entry;
  for (const entry of ERROR_CATALOG) if (entry.broad && all.some((t) => entry.broad!.test(t))) return entry;
  return null;
}

/* ------------------------------------------------------------------ diagnostics */

const RING_MAX = 20;
let ring: string[] = [];
const ERROR_ID = /^E-[0-9]{3,4}[a-z]?$/;

/** Remembers an error id for "Copy diagnostics" (memory only, last 20, ids only). */
export function recordErrorId(id: string): void {
  if (!ERROR_ID.test(id)) return;
  ring = [...ring, id].slice(-RING_MAX);
}

export function recentErrorIds(): readonly string[] {
  return ring;
}

/** Test helper. */
export function __resetErrorRing(): void {
  ring = [];
}

const NETWORKS = new Set(['mainnet', 'testnet', 'sandbox']);
const PHASES = new Set(['idle', 'signing', 'starting', 'needs-fee-juice', 'deploying', 'ready', 'error']);
const VERSION = /^[0-9A-Za-z.+-]{1,40}$/;
/** A build version: allowlisted characters, and never shaped like an amount ("123.45") or a hex value ("0x…"). */
const safeVersion = (v: string) => VERSION.test(v) && !/^[0-9]+\.[0-9]+$/.test(v) && !/^0x/i.test(v);

export interface DiagnosticInput {
  version: string;
  network: string;
  phase: string;
  /** Defaults to the in-memory ring (recordErrorId). */
  recentErrorIds?: readonly string[];
  now?: number;
}

/** Secret-free diagnostic snapshot: every field is allowlisted; anything else is "redacted". */
export function formatSafeDiagnostics(input: DiagnosticInput): string {
  const ids = (input.recentErrorIds ?? ring).filter((id) => typeof id === 'string' && ERROR_ID.test(id)).slice(-RING_MAX);
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  return JSON.stringify(
    {
      app: 'ledger-chat',
      version: safeVersion(s(input.version)) ? s(input.version) : 'redacted',
      network: NETWORKS.has(s(input.network)) ? s(input.network) : 'redacted',
      phase: PHASES.has(s(input.phase)) ? s(input.phase) : 'redacted',
      recentErrorIds: ids,
      generatedAt: new Date(input.now ?? Date.now()).toISOString(),
    },
    null,
    2,
  );
}
