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
export { pilotAccounts } from '@/lib/access/pilot-accounts';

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
