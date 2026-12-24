/** What the Google Play edition can show: every file its pages load, stopping at the money screens it never draws. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../../..');
const EXT = ['', '.tsx', '.ts', '.js', '/index.tsx', '/index.ts'];
const read = (f: string) => readFileSync(path.join(ROOT, f), 'utf8');

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? spec.slice(2) : spec.startsWith('.') ? path.join(path.dirname(from), spec) : null;
  if (!base) return null;
  for (const e of EXT) {
    const f = path.normalize(base + e);
    const full = path.join(ROOT, f);
    if (existsSync(full) && statSync(full).isFile()) return /\.(tsx?|js)$/.test(f) ? f.replace(/\\/g, '/') : null;
  }
  return null;
}

export function reach(roots: readonly string[], stop: (file: string) => boolean): Map<string, string> {
  const seen = new Map<string, string>();
  const queue = roots.map((r) => [r, '(page)'] as const).slice();
  while (queue.length) {
    const [file, from] = queue.shift()!;
    if (seen.has(file) || stop(file)) continue;
    seen.set(file, from);
    const src = read(file).replace(/^\s*import\s+type\s[^;]*;/gm, '');
    for (const m of src.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) {
      const next = resolve(file, m[1]);
      if (next && !seen.has(next)) queue.push([next, file] as const);
    }
  }
  return seen;
}
