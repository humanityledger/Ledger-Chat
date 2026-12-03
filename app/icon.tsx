import { readFile } from 'fs/promises';
import path from 'path';

/**
 * The favicon of ledgerchat.org: the official Ledger Chat logo, "Dialogue" (3 Dec 2026), in its
 * small-size drawing (heavier outline, flat gold). Rendered from public/brand/ledger-chat/logo/
 * ledger-chat-icon-small.svg; see docs/BRAND_ICON.md to redraw every size.
 */
export const size = { width: 32, height: 32 };
export const contentType = 'image/png';

export default async function Icon() {
  const image = await readFile(path.join(process.cwd(), 'public', 'favicon-32x32.png'));
  return new Response(new Uint8Array(image), {
    headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
  });
}
