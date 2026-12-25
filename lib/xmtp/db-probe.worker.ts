/**
 * Is the message database free? Asked from a worker, because only a worker may open these handles.
 * It opens every file the XMTP engine keeps (.opfs-libxmtp-metadata/.opaque) the way the engine does,
 * and closes them at once. See db-lock.ts.
 *
 * With all of them open, nobody else can write. That is the moment to undo a change that was cut in half when the
 * app closed (db-rollback.ts): the engine cannot, and would call the database damaged. Without such a leftover it
 * writes nothing. It says 'here' as soon as it runs, 'undoing' before it writes, then what it did as a list, and
 * then the answer. 'unfinished' is an answer too: the old pages could not all be put back, and the engine must wait.
 */
import { hasCutChanges, undoCutChanges, type SyncHandle } from './db-rollback';

type Handle = SyncHandle & { close(): void };
const ctx = self as unknown as { postMessage(m: unknown): void };

async function probe(): Promise<'free' | 'busy' | 'unfinished' | 'unknown'> {
  const open: Handle[] = [];
  let undoing = false;
  try {
    const root: any = await (navigator as any).storage.getDirectory();
    let dir: any;
    try {
      dir = await (await root.getDirectoryHandle('.opfs-libxmtp-metadata')).getDirectoryHandle('.opaque');
    } catch (e) {
      return (e as Error)?.name === 'NotFoundError' ? 'free' : 'unknown'; // nothing kept here yet
    }
    for await (const [, h] of dir.entries()) if (h.kind === 'file') open.push(await h.createSyncAccessHandle());
    if (hasCutChanges(open)) {
      undoing = true;
      ctx.postMessage('undoing'); // it may take longer than a probe: do not cut it in half as well
      const done = undoCutChanges(open);
      ctx.postMessage(done);
      if (done.includes('failed')) return 'unfinished';
    }
    return 'free';
  } catch (e) {
    if (undoing) return 'unfinished';
    // Chrome and Firefox say NoModificationAllowedError; Safari has said InvalidStateError.
    return /NoModificationAllowed|InvalidState/.test((e as Error)?.name ?? '') ? 'busy' : 'unknown';
  } finally {
    for (const h of open) { try { h.close(); } catch { /* closed with the worker */ } }
  }
}
ctx.postMessage('here');
void probe().then((state) => ctx.postMessage(state));
export {};
