/** lib/access/pilot-accounts.ts: reads a list of pilot accounts from a server variable. Used by Oxide and by Ledger Chat Agent. */
const ADDRESS = /^0x[0-9a-f]{40}$/;

/** Read strictly: one malformed entry empties the list, so a typo never opens it to someone else. At most 10. */
export function pilotAccounts(raw: string | undefined): ReadonlySet<string> {
  const parts = String(raw ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  return new Set(parts.length <= 10 && parts.every((x) => ADDRESS.test(x)) ? parts : []);
}
