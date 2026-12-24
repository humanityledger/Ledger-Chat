import { readFile } from 'fs/promises';
import path from 'path';

/** The preview of ledgerchat.org/lab on X and in messages: what each server sends back, and what the phone is left with. Source: assets/og/source/lab.html. */
export const alt = 'Can a chat hide who talks to whom? Two drawings that look like nothing, one from each server; laid one over the other, they leave a heart. An open experiment of Ledger Chat.';
export const size = { width: 2400, height: 1260 };
export const contentType = 'image/jpeg';

export default async function OpengraphImage() {
  const image = await readFile(path.join(process.cwd(), 'assets', 'og', 'lab-og.jpg'));
  return new Response(new Uint8Array(image), {
    headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
  });
}
