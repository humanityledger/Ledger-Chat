/**
 * Is the message database free? Asked from a worker, because only a worker may open these handles.
 * It opens every file the XMTP engine keeps (.opfs-libxmtp-metadata/.opaque) the way the engine does,
 * and closes them at once. It reads and writes nothing. See db-lock.ts.
 */
type Handle = { close(): void };
const ctx = self as unknown as { postMessage(m: unknown): void };

async function probe(): Promise<'free' | 'busy' | 'unknown'> {
  const open: Handle[] = [];
  try {
    const root: any = await (navigator as any).storage.getDirectory();
    let dir: any;
    try {
      dir = await (await root.getDirectoryHandle('.opfs-libxmtp-metadata')).getDirectoryHandle('.opaque');
    } catch (e) {
      return (e as Error)?.name === 'NotFoundError' ? 'free' : 'unknown'; // nothing kept here yet
    }
    for await (const [, h] of dir.entries()) if (h.kind === 'file') open.push(await h.createSyncAccessHandle());
    return 'free';
  } catch (e) {
    // Chrome and Firefox say NoModificationAllowedError; Safari has said InvalidStateError.
    return /NoModificationAllowed|InvalidState/.test((e as Error)?.name ?? '') ? 'busy' : 'unknown';
  } finally {
    for (const h of open) { try { h.close(); } catch { /* closed with the worker */ } }
  }
}
void probe().then((state) => ctx.postMessage(state));
export {};
