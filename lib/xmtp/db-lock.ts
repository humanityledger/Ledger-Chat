/**
 * lib/xmtp/db-lock.ts — one window holds the message database, and nothing starts without it.
 *
 * What happened (proved on 24 Dec 2026 with the real engine: scripts/xmtp/two-windows.mjs). The XMTP
 * engine keeps the messages in files of the browser that only one window can open. When a second window
 * started while the first one was open, or a page was reloaded before the old one had let go, the engine
 * could not open them and, WITHOUT AN ERROR, went on with an empty database in memory. It then registered
 * itself as a new device: a linked computer asked the phone for its approval again, every chat was empty,
 * each start used up one of the ten devices of the account, and all of it was lost on closing.
 * The hand-over between windows (tab-presence.ts) came after the start, too late.
 *
 * Now, before the engine starts: this window takes a lock that the browser gives to one window at a time
 * and releases by itself when that window closes, and then waits until the files can really be opened (an
 * older version of the app, or a page that is still closing, holds them without the lock). If they are
 * not free in time it says so with XmtpDbBusyError, and nothing is registered.
 *
 * The lock belongs to the window, and a window can have more than one start on its hands: one account waits for its
 * signature while another starts, or the same one signs out and in again. Each start holds it on its own, from before it
 * asks until its client is closed, and the lock goes when the last one lets go (26 Dec 2026: a start that failed used to
 * drop it under another that was waiting, and a second window could then start empty, as a new device).
 */
import { diag } from './diag';

export const DB_LOCK_NAME = 'hl.xmtp.db';
/** The other window leaves when it hears this one (watchTabLease), in well under a second. */
export const DB_WAIT_MS = 20_000;
const PROBE_EVERY_MS = 250;
/** After a try that could not be finished: the device has no space, for one. No hurry. */
const MEND_EVERY_MS = 1_000;
/** Then it says so. The screen keeps the reason up and asks again in a while (LedgerChatV2). */
const MEND_WAIT_MS = 3_000;
/** For the worker to arrive, on a slow connection. If it never does, the engine starts without it, as before. */
export const LOAD_LIMIT_MS = 15_000;
/**
 * For its answer once it is here. Undoing a change (db-rollback.ts) takes milliseconds; a large one on a slow phone, more.
 * Below the 45 s after which the screen gives up on a start, so that the reason shown is the true one.
 */
export const ANSWER_LIMIT_MS = 30_000;

/** 'unfinished': a change was cut in half and could not be undone yet. Starting the engine now could lose messages. */
export type DbState = 'free' | 'busy' | 'unfinished' | 'unknown';

export class XmtpDbBusyError extends Error {
  /** unfinished: nobody else has it; this device could not put it in order yet (db-rollback.ts). */
  constructor(readonly unfinished = false) {
    super(unfinished ? 'XMTP_DB_UNFINISHED: a half-written change could not be undone yet.' : 'XMTP_DB_BUSY: another window of this browser holds the message database.');
    this.name = 'XmtpDbBusyError';
  }
}

interface LocksLike {
  request(name: string, opts: { mode: 'exclusive'; signal?: AbortSignal }, cb: () => Promise<void>): Promise<unknown>;
}
export interface DbLockDeps { locks?: LocksLike | null; probe?: () => Promise<DbState>; waitMs?: number }

/** 'unknown' where it cannot be asked (no worker, no private file system): the engine decides, as before. */
export function probeMessageDb(): Promise<DbState> {
  if (typeof Worker === 'undefined' || typeof navigator === 'undefined' || !(navigator as any).storage?.getDirectory) return Promise.resolve('unknown');
  return new Promise((resolve) => {
    let worker: Worker | null = null;
    let arrived = false;
    const done = (s: DbState) => { clearTimeout(limit); try { worker?.terminate(); } catch { /* gone */ } resolve(s); };
    let limit = setTimeout(() => done('unknown'), LOAD_LIMIT_MS);
    try {
      worker = new Worker(new URL('./db-probe.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<DbState | 'here' | 'undoing' | string[]>) => {
        // From here on silence is not a yes: it may be undoing a change that the last closing cut in half (db-rollback.ts),
        // and the engine would throw away what is left to undo. It is asked again instead, and starts over.
        if (e.data === 'here' || e.data === 'undoing') { arrived = true; clearTimeout(limit); limit = setTimeout(() => done('unfinished'), ANSWER_LIMIT_MS); return; }
        if (Array.isArray(e.data)) { for (const what of e.data) diag('db_cut_change', { what }); return; }
        done(e.data === 'free' || e.data === 'busy' || e.data === 'unfinished' ? e.data : 'unknown');
      };
      worker.onerror = () => done(arrived ? 'unfinished' : 'unknown');
    } catch { done('unknown'); }
  });
}

let release: (() => void) | null = null;
/** One question to the browser at a time: two starts of this window must not wait for each other. */
let asking: Promise<boolean> | null = null;
let holds = 0;
/** This page has seen a change that is not undone yet. Until it hears that all is well, not knowing is not enough. */
let owed = false;

/** One more start or client of this window that needs the database. What it returns lets go of it, once. */
function hold(): () => void {
  let held = true;
  holds++;
  return () => {
    if (!held) return;
    held = false;
    if (--holds > 0) return;
    const r = release;
    release = null;
    r?.();
  };
}
/** The person chose to start again and the files are gone: nothing is owed any more. */
export function messageDbWiped(): void { owed = false; }
export const holdsMessageDb = (): boolean => release !== null;

/**
 * Resolves once this window alone can open the database; rejects with XmtpDbBusyError if it cannot in time.
 * Call what it returns when the client is closed, or when it did not start.
 */
export async function takeMessageDb(deps: DbLockDeps = {}): Promise<() => void> {
  const letGo = hold();
  try { await untilFree(deps); return letGo; } catch (e) { letGo(); throw e; }
}

async function untilFree(deps: DbLockDeps): Promise<void> {
  const locks = deps.locks === undefined ? ((globalThis as any).navigator?.locks as LocksLike | undefined) ?? null : deps.locks;
  const probe = deps.probe ?? probeMessageDb;
  const waitMs = deps.waitMs ?? DB_WAIT_MS;
  const until = Date.now() + waitMs;
  if (!release && locks) {
    asking ??= askForLock(locks, waitMs).finally(() => { asking = null; });
    if (!(await asking)) throw new XmtpDbBusyError();
  }
  let since = 0;
  for (;;) {
    let state = await probe();
    if (owed && state !== 'free' && state !== 'busy') state = 'unfinished';
    if (state !== 'busy') owed = state === 'unfinished';
    if (state !== 'busy' && state !== 'unfinished') return;
    since = state === 'unfinished' ? since || Date.now() : 0;
    if (Date.now() >= until || (since && Date.now() - since >= MEND_WAIT_MS)) throw new XmtpDbBusyError(state === 'unfinished');
    await new Promise((r) => setTimeout(r, state === 'busy' ? PROBE_EVERY_MS : MEND_EVERY_MS));
  }
}

async function askForLock(locks: LocksLike, waitMs: number): Promise<boolean> {
  const stop = new AbortController();
  const limit = setTimeout(() => stop.abort(), waitMs);
  const got = await new Promise<boolean>((resolve) => {
    locks.request(DB_LOCK_NAME, { mode: 'exclusive', signal: stop.signal }, () => new Promise<void>((letGo) => { release = letGo; resolve(true); }))
      // Ended by our own time limit: another window holds it. Anything else (locks not allowed here): go on to the probe.
      .catch(() => resolve(!stop.signal.aborted));
  });
  clearTimeout(limit);
  return got;
}
