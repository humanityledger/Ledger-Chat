/**
 * lib/security/address-spellings.ts: the two ways an address was ever saved, small letters and with its checksum. Asking for both by
 * value uses the index; `mode: 'insensitive'` reads the whole table (0.9 s on a million contacts, 24 Dec 2026).
 */
import { getAddress } from 'viem';

export function addressSpellings(address: string): string[] {
  const low = address.toLowerCase();
  try { return [...new Set([low, getAddress(low), address])]; } catch { return [...new Set([low, address])]; }
}
