/**
 * lib/web-crypto.ts: the PIN of the linking code. The key agreement that lived here (ECDH on P-256
 * alone) was replaced on 24 Dec 2026 by lib/link/pairing.ts and removed, so nothing can call it again.
 */
/**
 * Generate a cryptographically secure Visual PIN.
 * Returns a 4-digit string (0000-9999), zero-padded.
 * Uses crypto.getRandomValues for uniform distribution.
 */
export function generateVisualPin(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  // Map to [0, 9999] range, zero-padded to 4 digits
  const pin = buf[0] % 10000;
  return pin.toString().padStart(4, '0');
}
