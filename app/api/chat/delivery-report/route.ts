/**
 * POST /api/chat/delivery-report — a message-delivery problem seen in a browser, written to the
 * server log as one line so it can be read in Railway (18 November 2026: messages did not arrive
 * and no log anywhere showed it). The body holds the kind of event, the error text with ids
 * removed and the browser family. Nothing else is accepted or stored: no message, no address,
 * no inbox id. Signed-in accounts only, 20 reports a minute. Production reports are also counted
 * per kind and hour (lib/ops/counters.ts, package 6).
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireWallet } from '@/lib/security/requireWallet';
import { checkRateLimit } from '@/lib/security/rateLimiter';
import { redactXmtpError } from '@/lib/xmtp/syncErrors';
import { bumpCounter } from '@/lib/ops/counters';
import { readJson } from '@/lib/security/readJson';

export const dynamic = 'force-dynamic';

const KINDS = new Set(['installation_revoked', 'installation_reconnected', 'messaging_restarted', 'send_published', 'send_failed', 'publish_pending', 'publish_retrying', 'publish_gave_up', 'group_failed', 'client_failed', 'stream_restarted', 'stream_failed', 'receive_unresolved', 'receive_cleared', 'multi_tab', 'publish_debug',
  // 26 Nov 2026: a DM the other person is not a member of (epoch 0), its repair, a conversation a
  // newer XMTP version paused for this one, a live message hidden on arrival, no XMTP inbox.
  'dm_peer_missing', 'dm_healed', 'dm_unhealed', 'publish_paused', 'receive_suppressed', 'peer_not_registered',
  // 24 Dec 2026: another window held the message database (lib/xmtp/db-lock.ts); the engine runs without
  // files; a part of the screen failed while drawing (lib/errors/report-crash.ts).
  'db_busy', 'db_in_memory', 'render_crash',
  // 26 Dec 2026: a change of the message database cut half way, finished or undone on the next opening (lib/xmtp/db-lock.ts).
  'db_cut_change']);
const BROWSERS = new Set(['chrome', 'safari', 'firefox', 'edge', 'other']);

/** The start of a text without a word cut in half: half an id is not recognised as one, and would be written down. */
const whole = (text: string, max: number): string => (text.length <= max ? text : text.slice(0, max).replace(/\S+$/, ''));

export async function POST(req: NextRequest) {
  const auth = await requireWallet(req);
  if (auth.errorResponse) return new NextResponse(null, { status: 204 });
  const rl = await checkRateLimit(auth.walletAddress.toLowerCase(), { max: 20, windowSec: 60, prefix: 'rl:delivery-report' });
  if (!rl.allowed) return new NextResponse(null, { status: 204 });
  const { body, refused } = await readJson<any>(req, { allowEmpty: true });
  if (refused) return refused;
  const kind = KINDS.has(body?.kind) ? body.kind : 'other';
  const browser = BROWSERS.has(body?.browser) ? body.browser : 'other';
  const error = redactXmtpError(typeof body?.error === 'string' ? whole(body.error, 2_000) : 'unknown');
  const env = body?.env === 'dev' || body?.env === 'local' ? body.env : 'production';
  if (env === 'production' && kind !== 'other') await bumpCounter('delivery', kind);
  console.warn(`[delivery] kind=${kind} browser=${browser}${body?.mobile ? '/mobile' : ''} xmtp=${env} error="${error.replace(/"/g, "'")}"`);
  return new NextResponse(null, { status: 204 });
}
