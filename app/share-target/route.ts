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
  const chat = new URL('/chat', req.url);
  // The Android app says which edition it is in ?source= (lib/edition/play.ts): the chat has to hear it too.
  const source = new URL(req.url).searchParams.get('source') ?? '';
  if (/^twa[a-z0-9-]{0,24}$/.test(source)) chat.searchParams.set('source', source);
  return NextResponse.redirect(chat, 303);
}

export function POST(req: Request) {
  return toChat(req);
}

export function GET(req: Request) {
  return toChat(req);
}
