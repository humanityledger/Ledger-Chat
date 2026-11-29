/**
 * lib/personhood/verifyQueue.ts (server only): how many ZKPassport proofs this process checks at once.
 *
 * 29 Nov 2026: each local check (Barretenberg, @aztec/bb.js) takes about two seconds of several CPU
 * cores. With no limit, a launch with many people verifying at the same moment would run them all
 * together, every check would slow down past the request timeout and the chat on the same server would
 * stall. Now at most PERSONHOOD_VERIFY_CONCURRENCY checks run (default 4); the rest wait their turn, in
 * order, for up to 40 seconds, and are told to retry (503 BUSY) if the queue is longer than that. The
 * route waits for a slot before it burns the request's nonce, so a person told to retry loses nothing.
 */
const MAX_WAIT_MS = 40_000;

function limit(v: string | undefined = process.env.PERSONHOOD_VERIFY_CONCURRENCY): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 64 ? n : 4;
}

let running = 0;
const waiting: Array<() => void> = [];

/** A slot to check one proof, or null after MAX_WAIT_MS. Call the returned release exactly once. */
export async function acquireVerifySlot(maxWaitMs = MAX_WAIT_MS): Promise<(() => void) | null> {
  const release = () => {
    const next = waiting.shift();
    if (next) next(); else running = Math.max(0, running - 1);
  };
  if (running < limit()) { running++; return once(release); }
  return new Promise((resolve) => {
    let done = false;
    const go = () => { if (done) { release(); return; } done = true; clearTimeout(timer); resolve(once(release)); };
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      const i = waiting.indexOf(go);
      if (i >= 0) waiting.splice(i, 1);
      resolve(null);
    }, maxWaitMs);
    waiting.push(go);
  });
}

function once(f: () => void): () => void {
  let used = false;
  return () => { if (!used) { used = true; f(); } };
}

/** For tests. */
export function verifyQueueState(): { running: number; waiting: number } {
  return { running, waiting: waiting.length };
}
