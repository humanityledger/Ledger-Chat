/**
 * lib/beta/pass-name.ts: the name printed on the /beta pass (2 Dec 2026).
 *
 * A made-up name, never the person's: the pass is shown on screen and in screenshots, and a real
 * name from a passport has no place there. The same wallet always gets the same name, so the card
 * feels like theirs; before sign-in a random one is shown. First and last names come from many
 * languages, so most people find the card familiar.
 */
const FIRST = [
  'Alex', 'Amara', 'Andrea', 'Ari', 'Aiko', 'Camila', 'Chen', 'Dara', 'Elena', 'Emre', 'Farah', 'Ines',
  'Jonas', 'Kai', 'Kofi', 'Lea', 'Leila', 'Luca', 'Maya', 'Mateo', 'Mei', 'Nadia', 'Nico', 'Noor',
  'Omar', 'Priya', 'Rafael', 'Rin', 'Sami', 'Sofia', 'Tariq', 'Yara', 'Yuki', 'Zara', 'Ivo', 'Lina',
] as const;
const LAST = [
  'Alvarez', 'Bauer', 'Costa', 'Delacroix', 'Eriksen', 'Fujita', 'García', 'Haddad', 'Ibrahim', 'Jansen',
  'Kowalski', 'Laurent', 'Moreau', 'Nakamura', 'Okafor', 'Petrov', 'Quinn', 'Rossi', 'Santos', 'Tanaka',
  'Ueda', 'Varga', 'Wójcik', 'Xu', 'Yilmaz', 'Zhang', 'Mendes', 'Novak', 'Osei', 'Park', 'Silva', 'Weber',
] as const;

/** FNV-1a, 32 bits: stable across devices and builds. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** The pass name for a wallet; any 0x address gives the same name every time. */
export function passName(wallet: string | null | undefined, random: () => number = Math.random): string {
  const w = (wallet ?? '').trim().toLowerCase();
  const n = /^0x[0-9a-f]{40}$/.test(w) ? hash(w) : Math.floor(random() * 0xffffffff) >>> 0;
  return `${FIRST[n % FIRST.length]} ${LAST[Math.floor(n / FIRST.length) % LAST.length]}`;
}

/** The pass number: the wallet in four groups, as on a card, middle hidden. */
export function passNumber(wallet: string | null | undefined): string {
  const w = (wallet ?? '').trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(w)) return '0x·· ···· ···· ····';
  return `${w.slice(0, 6).toUpperCase().replace('0X', '0x')} ···· ···· ${w.slice(-4).toUpperCase()}`;
}
