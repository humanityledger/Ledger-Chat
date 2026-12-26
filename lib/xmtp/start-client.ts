/**
 * lib/xmtp/start-client.ts: a start that fails leaves nothing running (C1-007, 26 Dec 2026).
 *
 * `Client.create` of SDK 5.2 starts a worker, the worker opens the message files, and only then is the person asked for the
 * signature. If they decline, or the network fails, it throws: the client was never handed over, so nobody can close it, and
 * its worker keeps the files until the browser collects it. Measured with the real SDK (scripts/xmtp/refused-start.mjs): the
 * next try found them taken and the screen said that another window was open.
 *
 * A start can also be stopped from outside: the person signed out, or another account starts in the same window. The files
 * are one set for the whole window, and two engines that find them free at the same time end with one of them in memory, as a
 * new and empty device.
 *
 * The SDK makes its worker before its first wait, so the workers made during that call are its own, and no others.
 */
export interface Start<T> {
  done: Promise<T>;
  /** Ends it now, with this error, and frees the files. Nothing happens if it had already ended. */
  stop(why: Error): void;
}

export function startClient<T>(create: () => Promise<T>): Start<T> {
  const scope = globalThis as { Worker?: typeof Worker };
  const Real = scope.Worker;
  const made: Worker[] = [];
  let running: Promise<T>;
  if (Real) scope.Worker = new Proxy(Real, {
    construct(target, args) {
      const w = Reflect.construct(target, args) as Worker;
      made.push(w);
      return w;
    },
  });
  try { running = create(); } catch (e) { running = Promise.reject(e); } finally { if (Real) scope.Worker = Real; }
  let stop: (why: Error) => void = () => {};
  // With its worker ended the SDK never answers, so the one who stops it answers for it.
  const stopped = new Promise<never>((_, no) => {
    stop = (why) => { no(why); void running.then((c) => (c as { close?: () => void } | null)?.close?.(), () => {}); };
  });
  const done = Promise.race([running, stopped]).catch((e) => {
    for (const w of made) w.terminate();
    throw e;
  });
  return { done, stop };
}
