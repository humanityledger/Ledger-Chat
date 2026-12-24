/**
 * lib/document/config.ts (server only): whether documents may be checked by us, and what is enough. Read on every
 * request, so a change in Railway applies on the next one. Anything that is not one of the words below is off.
 *
 *   PERSONHOOD_CHIP
 *     off       the routes answer 404 and nothing changes (default)
 *     shadow    a signed-in person's document is checked and the answer counted; nothing is granted
 *     recheck   an account that is already verified can have its document checked by us as well
 *     on        a new account can be opened too. No face is compared (decision D2): whoever holds your document
 *               could open one with it, and then you could not. Not to be used before that decision.
 *   PERSONHOOD_CHIP_LEGACY     "on" also takes RSA-2048 and 256-bit curves (decision D3)
 *   PERSONHOOD_ZKPASSPORT_NEW  "off" closes ZKPassport to people who are not verified yet (decision D6). While both ways
 *                              are open, the account of a new person is worth what the weaker one is (T6)
 *
 * A chip that cannot prove it is here, and not a copy of its data, is refused in every mode; there is no switch for it.
 */
export type ChipMode = 'off' | 'shadow' | 'recheck' | 'on';

const word = (v: string | undefined) => String(v ?? '').trim().toLowerCase();

export function chipMode(v: string | undefined = process.env.PERSONHOOD_CHIP): ChipMode {
  const s = word(v);
  return s === 'shadow' || s === 'recheck' || s === 'on' ? s : 'off';
}
export const chipAcceptsLegacy = (v: string | undefined = process.env.PERSONHOOD_CHIP_LEGACY): boolean => word(v) === 'on';
export const zkpassportOpenToNew = (v: string | undefined = process.env.PERSONHOOD_ZKPASSPORT_NEW): boolean => !['off', '0', 'false'].includes(word(v));
