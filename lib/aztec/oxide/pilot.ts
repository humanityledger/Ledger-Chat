/**
 * lib/aztec/oxide/pilot.ts — who sees Oxide while NEXT_PUBLIC_OXIDE is "pilot".
 *
 * The list is OXIDE_PILOT_ACCOUNTS on the server (Ethereum addresses of accounts, separated by commas), so it is in no
 * public file or bundle. GET /api/oxide/pilot answers yes or no about the signed-in account only. No list, no session,
 * no answer, or an answer about another account: no.
 *
 * This decides what Ledger Chat shows. It guards no money: Oxide's contracts are open to anyone, and each account's
 * money moves only with its own keys.
 */
const ADDRESS = /^0x[0-9a-f]{40}$/;

/** Read strictly: one malformed entry empties the list, so a typo never opens it to someone else. */
export function pilotAccounts(raw: string | undefined): ReadonlySet<string> {
  const parts = String(raw ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  return new Set(parts.length <= 10 && parts.every((x) => ADDRESS.test(x)) ? parts : []);
}

export async function askOxidePilot(account: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await fetchImpl('/api/oxide/pilot', { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return false;
    const b = (await r.json()) as { allowed?: unknown; account?: unknown } | null;
    return b?.allowed === true && typeof b.account === 'string' && b.account.toLowerCase() === account.toLowerCase();
  } catch {
    return false;
  }
}
