import { readFile } from 'fs/promises';
import path from 'path';

/**
 * The home screen icon on iPhone and iPad: the official Ledger Chat logo, "Dialogue" (3 Dec 2026),
 * light, opaque (iOS fills transparent pixels with black) and square (iOS draws the rounded corners).
 */
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default async function AppleIcon() {
  const image = await readFile(path.join(process.cwd(), 'public', 'apple-touch-icon.png'));
  return new Response(new Uint8Array(image), {
    headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
  });
}
