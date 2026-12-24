/**
 * The operations manuals are opened when something is broken, so what they name has to exist: 14 of them described Clerk, a staging
 * environment, health routes and scripts that never were (24 Dec 2026). Files, links and variables are looked up here; dates and
 * figures are not: each page says when it was checked.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIRS = ['docs/ops', 'docs/runbooks', 'docs/infra', 'docs/db', 'docs/postmortems'];
const PAGES = [...DIRS.flatMap(d => readdirSync(d).filter(f => f.endsWith('.md')).map(f => `${d}/${f}`)),
  'docs/DEPLOYMENT_TOPOLOGY.md', 'docs/DEPLOYMENT.md', 'docs/OBSERVABILITY.md', 'docs/JANUARY_SCALE_READINESS.md', 'docs/COMPATIBILIDAD.md', 'docs/INCIDENT_RESPONSE.md', 'docs/security/secrets-inventory.md'];
/** A page may say that something is gone, on the same line. */
const GONE = /nunca existi|no existe|sustituye a|se ha quitado|that do not exist/i;
const lines = (page: string) => readFileSync(page, 'utf8').split('\n').filter(l => !GONE.test(l));
const FILE = /(?<![\w./-])(?:scripts|docs|lib|app|components|infra|deployments|relay|prisma|test|\.github)\/[\w./[\]-]+\.(?:sh|mjs|cjs|js|tsx?|md|ya?ml|json|sql|csv|toml|prisma)\b/g;

describe('the operations manuals', () => {
  it('cite files that exist', () => {
    const missing = PAGES.flatMap(p => lines(p).flatMap(l => l.match(FILE) ?? []).filter(f => !existsSync(f)).map(f => `${p}: ${f}`));
    expect(missing).toEqual([]);
  });
  it('link to pages that exist, and name neighbours that exist', () => {
    const bad = PAGES.flatMap(p => lines(p).flatMap(l => [...l.matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g), ...l.matchAll(/`((?:runbooks|ops|infra|db)\/[\w-]+\.md|[\w-]+\.md)`/g)].map(m => m[1]!))
      .filter(f => ![join(dirname(p), f), join('docs', f), f].some(x => existsSync(normalize(x)))).map(f => `${p}: ${f}`));
    expect(bad).toEqual([]);
  });
  it('name variables that the code, a script or the platform reads', () => {
    const known = new Set(execFileSync('git', ['grep', '-ohE', '[A-Z][A-Z0-9]*(_[A-Z0-9]+)+', '--', '.env.example', 'start.sh', 'Dockerfile', '*.toml', 'lib', 'app', 'scripts', '.github', 'middleware.ts', 'instrumentation.ts', 'infra', 'prisma'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n'));
    const bad = PAGES.flatMap(p => lines(p).flatMap(l => [...l.matchAll(/`([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)(?:=[^`]*)?`/g)].map(m => m[1]!)).filter(v => !known.has(v)).map(v => `${p}: ${v}`));
    expect(bad).toEqual([]);
  });
  it('package.json runs only scripts that exist', () => {
    const all = Object.entries(JSON.parse(readFileSync('package.json', 'utf8')).scripts as Record<string, string>);
    expect(all.flatMap(([n, c]) => (c.match(/(?<![\w./-])scripts\/[\w./-]+\.\w+/g) ?? []).filter(f => !existsSync(f)).map(f => `${n}: ${f}`))).toEqual([]);
  });
});
