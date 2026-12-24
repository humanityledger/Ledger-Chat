/**
 * 4.19: a value-moving action runs at most once at a time. React state such
 * as `busy` updates after the next render, so a double tap (common on mobile)
 * or a key repeat can start a second payment or a second funded agreement
 * before the button disables. A synchronous guard drops the second call; it
 * does not queue it.
 */
let active = 0;

/** Value actions started through any singleFlight guard and not yet settled (local data wipe waits for 0). */
export function valueActionsRunning(): number {
  return active;
}

const others = new Set<() => boolean>();
/** The wallet says here whether it is proving or sending (lib/aztec/wallet/client.ts), without anybody having to load it. */
export function movesMoney(busy: () => boolean): void { others.add(busy); }

/** Whether a payment, a proof or a signature is in progress in this tab. */
export function moneyMoving(): boolean {
  if (active > 0) return true;
  for (const busy of others) { try { if (busy()) return true; } catch { /* one that cannot say does not stop the rest */ } }
  return false;
}

const LOOK_MS = 1_000; const LIMIT_MS = 30 * 60_000;
/**
 * Runs `then` when nothing is moving: at once, or when the payment in progress ends. A page that loads again by itself in the
 * middle of a proof loses it, and the person does not know whether they paid (24 Dec 2026: the end of a maintenance notice
 * did exactly that). After half an hour it runs anyway, so a wallet that stays busy for ever does not hold an old page.
 */
export function onceStill(then: () => void): void {
  if (!moneyMoving()) { then(); return; }
  const until = Date.now() + LIMIT_MS;
  const timer = setInterval(() => { if (moneyMoving() && Date.now() < until) return; clearInterval(timer); then(); }, LOOK_MS);
}
// The inline script of app/layout.tsx loads a page again when its code is old, and it cannot import.
if (typeof window !== 'undefined') (window as { __hlMoneyMoving?: () => boolean }).__hlMoneyMoving = moneyMoving;

export function singleFlight() {
  let running = false;
  return async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    if (running) return undefined;
    running = true;
    active++;
    try {
      return await fn();
    } finally {
      running = false;
      active--;
    }
  };
}
