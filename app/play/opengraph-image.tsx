import { readFile } from 'fs/promises';
import path from 'path';

/** The preview of ledgerchat.org/play on X and in messages: a request nobody should approve. Source: assets/og/source/night-shift.html. */
export const alt = 'Night Shift, a game by Ledger Chat. Your AI agent wants to run rm -rf on your home folder. Approve or decline?';
export const size = { width: 2400, height: 1260 };
export const contentType = 'image/jpeg';

export default async function OpengraphImage() {
  const image = await readFile(path.join(process.cwd(), 'assets', 'og', 'night-shift-og.jpg'));
  return new Response(new Uint8Array(image), {
    headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
  });
}
