/** scripts/brand/files.mjs: which files carry our colours, and which are drawings or somebody else's marks. */
import { execSync } from 'node:child_process';

/** Pictures with colours of their own, the marks of others, the QR and the card it is on (it must scan: dark on white) and the logos. */
export const NOT_OURS = [
  /^app\/globals-compiled\.css$/, /^lib\/i18n\//, /^lib\/games?\//, /^app\/play\//, /^components\/(games?|play|overlap)\//, /^components\/gifts\/three\//, /^lib\/gifts\/(catalogue|picture)\.ts$/,
  /[Bb]randedQr/, /HumanIdCard/, /ZkPassportQr/, /PhoneLinkQr/, /TokenLogo/, /UserAvatar/, /shared\/(HL|LedgerChat)Logo/, /^lib\/chat\/(themes|bubbleStyles|wallpapers)\.ts$/, /^app\/(icon|apple-icon)\.tsx$/, /^components\/zk\/wallet\/(WalletParticles|particles)/, /sticker-scenes/, /^lib\/chat\/stickers\.ts$/, /identicon/i, /avatarPattern|glyphAvatar/i, /WalletIcon|TokenIcon|tokenLogo|walletLogos/i, /ZkPassport(Logo|Mark)/i,
  /\/legal(Entity)?\.ts$/, /confetti/i, /^lib\/brand\/aztec\.ts$/, /^lib\/chat\/usernames\.ts$/, /^lib\/blockchain\/OmniChainConstants\.ts$/, /^lib\/docs\/pages\/brand\.ts$/, /^components\/brand\//,
];
export function ours(roots = ['app', 'components', 'lib', 'hooks', 'config', 'context', 'styles', 'middleware.ts']) {
  return execSync(`git ls-files -co --exclude-standard -- ${roots.join(' ')}`, { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter((f) => /\.(css|tsx?|mjs)$/.test(f) && !NOT_OURS.some((r) => r.test(f)));
}
/** Every colour written in a source: hex with 3, 6 or 8 digits, and rgb() or rgba(). */
export const HEX = /(?<![&\w/#])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g;
export const RGB = /(?<![a-zA-Z0-9])(rgba?)\(\s*(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(?=\s*[,)/])/g;
/** #643 is a pull request, not a colour. */
export const isColour = (digits, before) => digits.length !== 3 || (/[a-f]/i.test(digits) || /^(\d)\1\1$/.test(digits)) && /[:'"`(,\s[]/.test(before || ' ');
