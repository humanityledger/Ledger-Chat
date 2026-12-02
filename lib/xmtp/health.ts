/**
 * lib/xmtp/health.ts — "Is messaging working on this device?" (2 Dec 2026, launch support).
 *
 * Runs on the device, in Settings → Messaging status, and answers with facts it can check itself:
 *   1. encrypted messaging started here (an XMTP client exists), or the reason it failed;
 *   2. the messaging account of this device (a short code of the XMTP inbox), so the person can
 *      compare it on the phone and on the computer: two different codes mean two different
 *      messaging accounts, and nothing can sync between them;
 *   3. how many devices that account has, and whether this one is among them;
 *   4. whether the XMTP network answers (one sync, with its time);
 *   5. whether the live stream of new messages is open;
 *   6. how many of the person's contacts can receive messages on XMTP.
 *
 * Privacy: nothing is sent to our server. The report has no address, no full inbox or installation
 * id, no contact and no message: counts, times, booleans and an 8-character code that only means
 * something to the person comparing their own two screens.
 */

export type Verdict = 'ok' | 'warn' | 'fail';

export interface HealthCheck { key: string; verdict: Verdict; text: string; vars?: Record<string, string | number> }

export interface HealthReport {
  at: number;
  env: string;
  /** First 8 characters of the inbox id: the same on every device of one messaging account. */
  accountCode: string | null;
  checks: HealthCheck[];
  /** One line: the most important problem, or that everything checked works. */
  summary: HealthCheck;
}

export interface HealthDeps {
  client: any | null;
  env: string;
  lastClientError: string | null;
  stream: 'idle' | 'open' | 'closed' | 'failed';
  streamSince: number;
  lastStreamMessageAt: number;
  /** The person's contacts as wallet addresses (from /api/chat/contacts). */
  contacts: () => Promise<string[]>;
  /** XMTP Client.canMessage for a batch of addresses. */
  canMessage: (addresses: string[]) => Promise<Map<string, boolean>>;
  now?: () => number;
  timeoutMs?: number;
}

const short = (v: unknown) => (typeof v === 'string' && v.length >= 8 ? v.replace(/^0x/, '').slice(0, 8).toUpperCase() : null);

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

export async function runMessagingHealth(d: HealthDeps): Promise<HealthReport> {
  const now = d.now ?? Date.now;
  const ms = d.timeoutMs ?? 12_000;
  const checks: HealthCheck[] = [];
  const c = d.client;

  // 1. Started here?
  if (!c) {
    checks.push(d.lastClientError
      ? { key: 'client', verdict: 'fail', text: 'Encrypted messaging did not start on this device: {reason}', vars: { reason: d.lastClientError } }
      : { key: 'client', verdict: 'fail', text: 'Encrypted messaging has not started on this device yet. Open Chats and approve the signature your wallet asks for.' });
    return finish(checks, null, d.env, now());
  }
  checks.push({ key: 'client', verdict: 'ok', text: 'Encrypted messaging is running on this device.' });
  const accountCode = short(c.inboxId);

  // 2–3. The account and its devices.
  try {
    const state: any = await withTimeout(Promise.resolve(c.preferences?.inboxState?.(true)), ms);
    const ids: string[] = (state?.installations ?? []).map((i: any) => String(i?.id ?? i?.installationId ?? '').toLowerCase()).filter(Boolean);
    const mine = String(c.installationId ?? '').toLowerCase();
    const listed = !!mine && ids.some((x) => x === mine || x.replace(/^0x/, '') === mine.replace(/^0x/, ''));
    if (!listed) {
      checks.push({ key: 'devices', verdict: 'fail', text: 'Another of your devices signed this one out of your messaging account. What you send from here does not reach anyone. Tap Reconnect this device.' });
    } else if (ids.length <= 1) {
      checks.push({ key: 'devices', verdict: 'warn', text: 'Your messaging account has only this device. If you use Ledger Chat on another device, it is signed in with a different wallet: compare the account code on both screens.' });
    } else {
      checks.push({ key: 'devices', verdict: 'ok', text: 'Your messaging account has {count} devices, this one included.', vars: { count: ids.length } });
    }
  } catch {
    checks.push({ key: 'devices', verdict: 'warn', text: 'The list of your devices could not be read from the network.' });
  }

  // 4. The network answers?
  const t0 = now();
  try {
    await withTimeout(Promise.resolve(c.conversations?.sync?.()), ms);
    const took = now() - t0;
    checks.push(took > 5_000
      ? { key: 'network', verdict: 'warn', text: 'The XMTP network answers, slowly ({seconds} s).', vars: { seconds: Math.round(took / 1000) } }
      : { key: 'network', verdict: 'ok', text: 'The XMTP network answers ({ms} ms).', vars: { ms: took } });
  } catch {
    checks.push({ key: 'network', verdict: 'fail', text: 'The XMTP network did not answer within {seconds} s. Messages cannot go out or come in from this device now.', vars: { seconds: Math.round(ms / 1000) } });
  }

  // 5. Live stream.
  if (d.stream === 'open') {
    checks.push({ key: 'stream', verdict: 'ok', text: 'New messages arrive live on this device.' });
  } else if (d.stream === 'idle') {
    checks.push({ key: 'stream', verdict: 'warn', text: 'The live stream of new messages has not opened yet; messages arrive on the next periodic check.' });
  } else {
    checks.push({ key: 'stream', verdict: 'warn', text: 'The live stream of new messages is reconnecting; messages arrive on the next periodic check.' });
  }

  // 6. Contacts reachable on XMTP.
  try {
    const list = (await withTimeout(d.contacts(), ms)).filter((a) => /^0x[0-9a-fA-F]{40}$/.test(a)).slice(0, 200);
    if (list.length) {
      let reachable = 0;
      for (let i = 0; i < list.length; i += 50) {
        const r = await withTimeout(d.canMessage(list.slice(i, i + 50)), ms);
        for (const v of r.values()) if (v) reachable++;
      }
      checks.push(reachable === list.length
        ? { key: 'contacts', verdict: 'ok', text: 'All {total} of your contacts can receive messages.', vars: { total: list.length } }
        : { key: 'contacts', verdict: reachable === 0 ? 'fail' : 'warn', text: '{reachable} of your {total} contacts can receive messages. The others have not opened Ledger Chat with their wallet yet.', vars: { reachable, total: list.length } });
    }
  } catch {
    checks.push({ key: 'contacts', verdict: 'warn', text: 'Your contacts could not be checked right now.' });
  }

  return finish(checks, accountCode, d.env, now());
}

function finish(checks: HealthCheck[], accountCode: string | null, env: string, at: number): HealthReport {
  const worst = checks.find((x) => x.verdict === 'fail') ?? checks.find((x) => x.verdict === 'warn');
  const summary: HealthCheck = worst ?? { key: 'summary', verdict: 'ok', text: 'Everything checked works on this device.' };
  return { at, env, accountCode, checks, summary };
}

/** The text to copy and send to support: no addresses, ids, contacts or messages. */
export function reportText(r: HealthReport, t: (s: string, v?: Record<string, string | number>) => string): string {
  const mark = { ok: 'OK', warn: '!', fail: 'X' } as const;
  return [
    `Ledger Chat messaging status ${new Date(r.at).toISOString()}`,
    `network=${r.env} account=${r.accountCode ?? '-'}`,
    ...r.checks.map((c) => `[${mark[c.verdict]}] ${c.key}: ${t(c.text, c.vars)}`),
  ].join('\n');
}
