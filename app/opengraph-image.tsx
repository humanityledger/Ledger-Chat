import { readFile } from 'fs/promises';
import path from 'path';

/**
 * The Open Graph and X image of ledgerchat.org (3 Dec 2026). A drawn card, not a generated one: the
 * landing's headline and the hero conversation, with the brand (docs/design/BRAND.md), with the same payment as the two
 * people see it and as everyone else sees it. Source and how to redraw it: assets/og/README.md.
 * Every sentence on it comes from lib/landing/chapters.ts (HERO, HERO_THREAD).
 */
export const alt =
  'Ledger Chat: speak freely, pay privately. A private payment of 25 cUSDC as the two people see it, and as everyone else sees it: proof verified, amount and recipient hidden.';
export const size = { width: 2400, height: 1260 };
export const contentType = 'image/jpeg';

export default async function OpengraphImage() {
  const image = await readFile(path.join(process.cwd(), 'assets', 'og', 'ledgerchat-og.jpg'));
  return new Response(new Uint8Array(image), {
    headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
  });
}
