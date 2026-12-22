/** lib/gifts/names.ts (browser): how this person knows an address: its verified name, their contact, or its profile. */
import { getPeerProfile } from '@/lib/chat/peerProfiles';
import { verifiedNameOf } from '@/lib/personhood/verified-names';
import { getLocalContacts } from '@/lib/wallet/localAddressBook';

export function nameOf(address: string | null | undefined, me: string | null): string | null {
  if (!address) return null; const a = address.toLowerCase(), verified = verifiedNameOf(a); if (verified) return verified;
  try { const c = me ? getLocalContacts(me).find((x) => x.peerAddress.toLowerCase() === a) : undefined; if (c?.name && !c.name.startsWith('0x') && !c.name.includes('…')) return c.name; } catch { /* no address book here */ }
  const p = getPeerProfile(a)?.displayName; return p && !p.startsWith('0x') ? p : null;
}
