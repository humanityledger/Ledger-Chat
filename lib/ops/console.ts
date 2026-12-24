/**
 * lib/ops/console.ts (server only): everything the server writes passes lib/ops/scrub.ts, whoever writes it.
 *
 * 24 Dec 2026: about 640 lines of our code write with console.error or console.warn, and Next.js prints every uncaught error
 * itself, with whatever its message carries. In a test, one left a whole session cookie in the log. Cleaning each line at its
 * place would leave out the next one and the ones that are not ours, so the console of the process is cleaned once, when it
 * starts (instrumentation.ts).
 */
import { scrub, scrubText } from './scrub';

const LONG = 16_000;
const METHODS = ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const;

export function cleanArg(a: unknown): unknown {
  if (typeof a === 'string') return scrubText(a, LONG);
  // An error keeps where it happened: its first frames, cleaned like the rest.
  if (a instanceof Error) {
    const code = (a as { code?: unknown }).code;
    const frames = String(a.stack ?? '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 8).map((l) => l.trim()).join(' < ');
    return scrubText(`${a.name}: ${a.message}${code !== undefined ? ` (${String(code)})` : ''}${a.cause ? ` | cause: ${a.cause instanceof Error ? `${a.cause.name}: ${a.cause.message}` : JSON.stringify(scrub(a.cause))}` : ''}${frames ? ` | ${frames}` : ''}`, LONG);
  }
  return scrub(a);
}

let done = false;
export function cleanConsole(target: Console = console): void {
  if (target === console) { if (done) return; done = true; }
  for (const m of METHODS) {
    const raw = target[m].bind(target);
    target[m] = (...args: unknown[]) => { let clean: unknown[]; try { clean = args.map(cleanArg); } catch { clean = ['[a line that could not be cleaned]']; } raw(...clean); };
  }
}
