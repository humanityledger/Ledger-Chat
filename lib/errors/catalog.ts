/**
 * lib/errors/catalog.ts — E-1005: single plain-language error catalog and secret-free diagnostics.
 *
 * User-facing messages never expose protocol jargon or secrets (keys, amounts, full addresses).
 * Every entry maps to an E-xxx identifier from docs/plan/ERRORES_ENTRE_PERSONAS.md.
 */
export type ErrorSeverity = 'info' | 'warn' | 'error';

export interface ErrorCatalogEntry {
  id: string;
  match: RegExp;
  message: string;
  action: string;
  severity: ErrorSeverity;
  retry: boolean;
}

export const ERROR_CATALOG: readonly ErrorCatalogEntry[] = [
  {
    id: 'E-202',
    match: /insufficient fee|not enough fee juice|fee juice/i,
    message: 'Your account needs more Fee Juice to pay the network fee.',
    action: 'Add Fee Juice or ask a contact for a fee link.',
    severity: 'warn',
    retry: false,
  },
  {
    id: 'E-205',
    match: /insufficient balance|balance.*too low|not enough.*tokens/i,
    message: 'Your private balance is too low for this payment.',
    action: 'Lower the amount or move tokens into your private balance first.',
    severity: 'warn',
    retry: false,
  },
  {
    id: 'E-207',
    match: /exits[- ]only|payments? (are )?paused/i,
    message: 'New private payments are temporarily paused. Your funds stay yours to move out.',
    action: 'Wait for payments to reopen or withdraw your own balance.',
    severity: 'warn',
    retry: false,
  },
  {
    id: 'E-210',
    match: /another tab|opfs.*lock|database.*locked/i,
    message: 'Your private wallet is already open in another tab.',
    action: 'Close the other tab or switch the wallet to this tab.',
    severity: 'info',
    retry: true,
  },
  {
    id: 'E-213',
    match: /rollup.*changed|different rollup|rollup version/i,
    message: 'The network version changed. No transaction was sent.',
    action: 'Refresh the app to load the current network configuration.',
    severity: 'error',
    retry: false,
  },
  {
    id: 'E-301',
    match: /user rejected|user denied|cancelled|canceled/i,
    message: 'You cancelled the confirmation. Nothing was sent.',
    action: 'Review the details and try again when ready.',
    severity: 'info',
    retry: true,
  },
  {
    id: 'E-302',
    match: /out of memory|wasm.*memory|allocation failed|oom/i,
    message: 'This device ran low on memory while preparing the payment.',
    action: 'Close other tabs or continue on a desktop browser.',
    severity: 'error',
    retry: true,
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
    match: /failed to fetch|networkerror|enotfound|timeout|econnrefused/i,
    message: 'Could not reach the network. If you already sent a payment, check Activity before retrying.',
    action: 'Check your connection and retry.',
    severity: 'warn',
    retry: true,
  },
  {
    id: 'E-310',
    match: /duplicate nullifier|already exists|already spent/i,
    message: 'This payment may already have been processed.',
    action: 'Check your wallet activity before sending again.',
    severity: 'warn',
    retry: false,
  },
  {
    id: 'E-702',
    match: /prf.*not supported|no_prf/i,
    message: 'This browser does not support the passkey protection Ledger Chat requires.',
    action: 'Use a current Safari, Chrome, or Edge browser, or sign in with a wallet.',
    severity: 'warn',
    retry: false,
  },
];

export function classifyError(err: unknown): ErrorCatalogEntry | null {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return null;
  for (const entry of ERROR_CATALOG) {
    if (entry.match.test(raw)) return entry;
  }
  return null;
}

export interface DiagnosticInput {
  version: string;
  network: string;
  phase: string;
  recentErrorIds: readonly string[];
  now?: number;
}

/** Secret-free diagnostic snapshot: never includes keys, amounts, or full addresses. */
export function formatSafeDiagnostics(input: DiagnosticInput): string {
  const cleanIds = input.recentErrorIds.filter((id) => /^E-[0-9]{3,4}[a-z]?$/.test(id)).slice(-20);
  return JSON.stringify(
    {
      app: 'ledger-chat',
      version: input.version,
      network: input.network,
      phase: input.phase,
      recentErrorIds: cleanIds,
      generatedAt: new Date(input.now ?? Date.now()).toISOString(),
    },
    null,
    2,
  );
}
