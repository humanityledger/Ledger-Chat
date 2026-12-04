/**
 * lib/perf/render-count.ts — counts renders of a component, only in builds with
 * NEXT_PUBLIC_PERF_PROBE=1 (the perf baseline workflow). Production builds compile it to nothing.
 * The baseline reads window.__hlRenders before and after an interaction (scripts/perf/baseline.mjs).
 */
const ON = process.env.NEXT_PUBLIC_PERF_PROBE === '1';

export function countRender(name: string): void {
  if (!ON || typeof window === 'undefined') return;
  const w = window as unknown as { __hlRenders?: Record<string, number> };
  const m = (w.__hlRenders ??= {});
  m[name] = (m[name] ?? 0) + 1;
}
