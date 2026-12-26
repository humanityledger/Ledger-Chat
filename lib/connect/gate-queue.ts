/**
 * The human check when many people arrive at once (26 Dec 2026). The server answers 429 with the seconds to wait (app/api/g8/humangate);
 * the page waits them and goes on by itself, instead of saying that the connection is bad. It sits around `lib/g8/humanGateClient.ts`,
 * which takes the fetch it is given, and changes nothing of what is sent.
 */
import { submitAttempt, type Attempt } from '@/lib/g8/humanGateClient';
import { retryAfterMs, sleep } from '@/lib/net/retry';

/** 429: a crowd on this address. Nothing is wrong with the phone or with its connection. */
export class GateBusy extends Error {
  constructor(readonly waitMs: number) { super('rate'); this.name = 'GateBusy'; }
}
/** The server answered that it cannot do the check now. That is ours, and not the connection of the person. */
export class GateDown extends Error {
  constructor() { super('unavailable'); this.name = 'GateDown'; }
}

const LEAST_MS = 2_000, MOST_MS = 120_000, UNKNOWN_MS = 30_000;
/** What the server asked for, plus up to a quarter more, so that a crowd that was sent away together does not come back together. */
export function busyWait(header: string | null, random: () => number = Math.random): number {
  const asked = Math.min(MOST_MS, Math.max(LEAST_MS, retryAfterMs(header) ?? UNKNOWN_MS));
  return Math.round(asked * (1 + random() / 4));
}

/** `fetch` for the two routes of the check. A 400 on an attempt goes through: it is the server's «no», and the only one. Any other refusal
 *  did not look at the attempt. */
export const gateFetch: typeof fetch = async (input, init) => {
  const r = await fetch(input, init);
  if (r.status === 429) throw new GateBusy(busyWait(r.headers.get('retry-after')));
  if (!r.ok && !(r.status === 400 && init?.method === 'POST')) throw new GateDown();
  return r;
};

/** Waits, and then for the page to be in front: a page in a pocket does not ask again and again. */
export async function waitInFront(ms: number, signal?: AbortSignal): Promise<void> {
  await sleep(ms, signal);
  if (typeof document === 'undefined' || !document.hidden) return;
  await new Promise<void>((resolve, reject) => {
    const end = () => { document.removeEventListener('visibilitychange', seen); signal?.removeEventListener('abort', gone); };
    const seen = () => { if (!document.hidden) { end(); resolve(); } };
    const gone = () => { end(); reject(new Error('aborted')); };
    document.addEventListener('visibilitychange', seen);
    signal?.addEventListener('abort', gone, { once: true });
  });
}

/** Longer than this, following the light again takes less than waiting with the attempt already made. */
const WORTH_WAITING_MS = 15_000;

/**
 * Sends an attempt, and the same one again when a crowd holds it up: the person has already done their part. `onWait` says how long each
 * wait is. GateBusy goes out, with the time until a new check, when the attempt is no longer good (`askedAt`, by the clock of the device,
 * which goes on while it sleeps) or when it is held up again for long: the server counts one answer a minute for each challenge, and a
 * refused one counts (app/api/g8/humangate/verify), so after the second refusal a new challenge is the quick way in.
 */
export async function submitThroughCrowd(a: Attempt, o: { askedAt: number; signal?: AbortSignal; onWait?: (ms: number) => void; onGo?: () => void }): Promise<boolean> {
  const left = () => (a.challenge.ttlSec - 10) * 1000 - (Date.now() - o.askedAt);
  for (let refused = 0; ; refused++) {
    if (left() <= 0) throw new GateBusy(0); // the page was away longer than the challenge lives: the server would say no to a right answer
    try { return await submitAttempt(a, gateFetch); } catch (e) {
      if (!(e instanceof GateBusy) || o.signal?.aborted) throw e;
      if (refused > 0 && e.waitMs > WORTH_WAITING_MS) throw new GateBusy(LEAST_MS);
      o.onWait?.(e.waitMs);
      await waitInFront(e.waitMs, o.signal);
      o.onGo?.();
    }
  }
}
