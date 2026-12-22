import { readFile } from 'fs/promises';
import path from 'path';

/** The preview of ledgerchat.org/play on X and in messages: the characters of the game. Source: assets/og/source/overlap.ts. */
export const alt = 'Overlap, a game by Ledger Chat. How far can you take the conversation? A pile of chat bubbles with faces, from the typing dots to the Ledger Chat logo.';
export const size = { width: 2400, height: 1260 };
export const contentType = 'image/jpeg';

export default async function OpengraphImage() {
  const image = await readFile(path.join(process.cwd(), 'assets', 'og', 'overlap-og.jpg'));
  return new Response(new Uint8Array(image), {
    headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
  });
}
