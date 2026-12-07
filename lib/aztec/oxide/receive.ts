/**
 * lib/aztec/oxide/receive.ts — receiving an Oxide token (prompt F2.2).
 *
 * Oxide notes are found by tagging: a recipient's wallet finds notes only from senders it has
 * registered (`registerSender`). Oxide's SDK supports the stock Schnorr account of Aztec 6.0.0 for
 * receivers, which is the account our private wallet creates (lib/aztec/wallet/client.ts).
 */
export type AccountKind = 'schnorr' | 'other';

/** Whether this account can receive Oxide tokens at all. */
export function canReceiveOxide(kind: AccountKind): boolean {
  return kind === 'schnorr';
}

/** Senders this wallet still has to register before their Oxide notes can be found. */
export function sendersToRegister(expected: readonly string[], registered: readonly string[]): string[] {
  const have = new Set(registered.map((a) => a.toLowerCase()));
  const out: string[] = [];
  for (const a of expected) {
    const k = a.toLowerCase();
    if (!/^0x[0-9a-f]{64}$/.test(k) || have.has(k) || out.includes(k)) continue;
    out.push(k);
  }
  return out;
}
