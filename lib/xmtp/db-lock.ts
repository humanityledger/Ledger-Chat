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
 */
import { diag } from './diag';

export const DB_LOCK_NAME = 'hl.xmtp.db';
/** The other window leaves when it hears this one (watchTabLease), in well under a second. */
export const DB_WAIT_MS = 20_000;
const PROBE_EVERY_MS = 250;
const PROBE_LIMIT_MS = 4_000;
/** Undoing a half-written change (db-rollback.ts) takes milliseconds; a very large one on a slow phone, more. */
const UNDO_LIMIT_MS = 60_000;

export type DbState = 'free' | 'busy' | 'unknown';

export class XmtpDbBusyError extends Error {
  constructor() {
    super('XMTP_DB_BUSY: another window of this browser holds the message database.');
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
    const done = (s: DbState) => { clearTimeout(limit); try { worker?.terminate(); } catch { /* gone */ } resolve(s); };
    let limit = setTimeout(() => done('unknown'), PROBE_LIMIT_MS);
    try {
      worker = new Worker(new URL('./db-probe.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<DbState | 'undoing' | string[]>) => {
        // A change that the last closing cut in half, and what was done about it (db-rollback.ts).
        if (e.data === 'undoing') { clearTimeout(limit); limit = setTimeout(() => done('unknown'), UNDO_LIMIT_MS); return; }
        if (Array.isArray(e.data)) { for (const what of e.data) diag('db_cut_change', { what }); return; }
        done(e.data === 'free' || e.data === 'busy' ? e.data : 'unknown');
      };
      worker.onerror = () => done('unknown');
    } catch { done('unknown'); }
  });
}

let release: (() => void) | null = null;

/** Lets go of the database: the client of this window was closed, or never started. */
export function releaseMessageDb(): void {
  const r = release;
  release = null;
  r?.();
}
export const holdsMessageDb = (): boolean => release !== null;

/** Resolves once this window alone can open the database; rejects with XmtpDbBusyError if it cannot in time. */
export async function takeMessageDb(deps: DbLockDeps = {}): Promise<void> {
  const locks = deps.locks === undefined ? ((globalThis as any).navigator?.locks as LocksLike | undefined) ?? null : deps.locks;
  const probe = deps.probe ?? probeMessageDb;
  const waitMs = deps.waitMs ?? DB_WAIT_MS;
  const until = Date.now() + waitMs;
  if (!release && locks) {
    const stop = new AbortController();
    const limit = setTimeout(() => stop.abort(), waitMs);
    const got = await new Promise<boolean>((resolve) => {
      locks.request(DB_LOCK_NAME, { mode: 'exclusive', signal: stop.signal }, () => new Promise<void>((letGo) => { release = letGo; resolve(true); }))
        // Ended by our own time limit: another window holds it. Anything else (locks not allowed here): go on to the probe.
        .catch(() => resolve(!stop.signal.aborted));
    });
    clearTimeout(limit);
    if (!got) throw new XmtpDbBusyError();
  }
  while ((await probe()) === 'busy') {
    if (Date.now() >= until) { releaseMessageDb(); throw new XmtpDbBusyError(); }
    await new Promise((r) => setTimeout(r, PROBE_EVERY_MS));
  }
}
