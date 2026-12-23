/**
 * lib/brand/aztec.ts: Aztec's wordmark, the one place that names its files (docs/design/BRAND.md, section 7).
 *
 * On since 23 December 2026, by the operator's decision. The rules are the ones Aztec publishes at https://aztec.network/media:
 * the file as it is, ink on light and paper on dark, 60 px wide or more, room around it, and never joined to another mark.
 * components/brand/AztecWordmark.tsx keeps them; the source and the conditions are in public/brand/README.md. To turn it off,
 * set both to null: the name comes back in text everywhere.
 */
export const AZTEC_WORDMARK: { onPaper: string | null; onInk: string | null } = {
  onPaper: '/brand/aztec/aztec-wordmark-ink.svg',
  onInk: '/brand/aztec/aztec-wordmark-paper.svg',
};
/** Width over height of the file. */
export const AZTEC_WORDMARK_RATIO = 619.137 / 142.58;
/** The smallest width they publish for a screen, in px. */
export const AZTEC_WORDMARK_MIN = 60;
