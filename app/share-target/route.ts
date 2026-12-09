import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * /share-target: where the system share sheet posts what another app shares (manifest share_target).
 *
 * The service worker answers this POST on the device (public/sw.js, lib/chat/share-target.ts), so the
 * shared words never reach us. This handler only runs when no worker is active: it does not read the
 * body and sends the person to the chat, which then shows nothing shared.
 */
function toChat(req: Request) {
  return NextResponse.redirect(new URL('/chat', req.url), 303);
}

export function POST(req: Request) {
  return toChat(req);
}

export function GET(req: Request) {
  return toChat(req);
}
