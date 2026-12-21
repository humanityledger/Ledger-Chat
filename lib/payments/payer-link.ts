/**
 * lib/payments/payer-link.ts — E-401b: out-of-chat payer discovery link.
 *
 * When someone pays via QR or a pasted Aztec address (outside a DM), the recipient's wallet only
 * sees incoming notes once it knows the sender's Aztec address. This link carries ONLY the payer's
 * public Aztec address (`?payer=0x...`): no amount, no token, no personal data, and it never pays.
 */
const AZTEC_ADDR = /^0x[0-9a-fA-F]{64}$/;

export function isValidPayerAddress(value: string | undefined | null): value is string {
  return typeof value === 'string' && AZTEC_ADDR.test(value.trim());
}

export function buildPayerShareLink(payerAztecAddress: string, origin = 'https://ledgerchat.org'): string | null {
  const addr = payerAztecAddress.trim().toLowerCase();
  if (!isValidPayerAddress(addr)) return null;
  try {
    const u = new URL('/wallet', origin);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    u.searchParams.set('payer', addr);
    return u.toString();
  } catch {
    return null;
  }
}

export function readPayerParam(search: string, selfAztecAddress?: string | null): string | null {
  const raw = new URLSearchParams(search).get('payer')?.trim().toLowerCase() ?? '';
  if (!isValidPayerAddress(raw)) return null;
  if (selfAztecAddress && raw === selfAztecAddress.trim().toLowerCase()) return null;
  return raw;
}
