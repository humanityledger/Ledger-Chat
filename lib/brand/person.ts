/**
 * lib/brand/person.ts: the two tones of a person, or of a group, with no photo (docs/design/BRAND.md).
 *
 * They come from the address, so the same person always looks the same, on every device. Until 23 December 2026 the address
 * gave any hue of the wheel; now it gives one of nine pairs of the brand. What tells two people apart is the mosaic of
 * WalletGlyph, which has 50 free squares; the pair helps the eye to find it again. Each pair reads at 4.5:1 or more.
 */
export interface Tone { ground: string; ink: string }
export const TONES_OF_PEOPLE: readonly Tone[] = [
  { ground: '#141900', ink: '#c8fa00' },
  { ground: '#ecffa8', ink: '#141900' },
  { ground: '#e8e8e6', ink: '#141900' },
  { ground: '#3d6b00', ink: '#ecffa8' },
  { ground: '#f2ede4', ink: '#3d6b00' },
  { ground: '#626554', ink: '#fff9f2' },
  { ground: '#faffe6', ink: '#4b4f3b' },
  { ground: '#d3d4ce', ink: '#292e17' },
  { ground: '#292e17', ink: '#e8e8e6' },
];

export function personTone(seed?: string | null): Tone {
  const s = (seed || '').trim().toLowerCase().replace(/^0x/, '');
  if (!s) return TONES_OF_PEOPLE[2];
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return TONES_OF_PEOPLE[((h ^ (h >>> 15)) >>> 0) % TONES_OF_PEOPLE.length];
}
