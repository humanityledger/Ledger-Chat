#!/usr/bin/env node
/**
 * scripts/perf/deps-audit.mjs — phase 4 candidates: which `dependencies` are never imported by the
 * app's code, and whether a config, script, workflow or Dockerfile names them. Classifies each one:
 *
 *   keep        imported by app/ components/ lib/ hooks/ (or a subpath of it is)
 *   config      not imported, but named by a config, a package.json script, a workflow or the Dockerfile
 *   dev         only used by scripts/, test/, contracts or hardhat: move to devDependencies
 *   candidate   named nowhere: remove, in small batches, with npm ci, build, tests and e2e after each
 *
 * Writes perf/deps-candidates.json. A list to review, never a list to delete blindly.
 */
import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const deps = Object.keys(pkg.dependencies || {});

function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.next' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, exts, out);
    else if (exts.test(e.name)) out.push(p);
  }
  return out;
}
const read = (files) => files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
const CODE = /\.(tsx?|jsx?|mjs|cjs)$/;
const appSrc = read(['app', 'components', 'lib', 'hooks', 'contexts', 'store', 'providers', 'utils', 'types', 'middleware.ts', 'instrumentation.ts'].flatMap((d) => (fs.existsSync(d) && fs.statSync(d).isFile() ? [d] : walk(d, CODE))));
const devSrc = read(['scripts', 'test', 'tests', 'e2e', 'contracts', 'hardhat', 'circuits'].flatMap((d) => walk(d, CODE)));
const configFiles = fs.readdirSync('.').filter((f) => /^(next|tailwind|postcss|vitest|playwright|hardhat|jest|babel|eslint|\.eslintrc|sentry|tsconfig|vercel|railway|nixpacks).*\.(js|cjs|mjs|ts|json)$/.test(f) || f === 'Dockerfile' || f === '.eslintrc.json' || f === '.babelrc');
const configSrc = read(configFiles.filter((f) => fs.statSync(f).isFile()))
  + JSON.stringify(pkg.scripts || {}) + JSON.stringify(pkg.overrides || {}) + JSON.stringify(pkg.resolutions || {})
  + read(walk('.github', /\.(ya?ml)$/)) + read(walk('infra', /\.(ya?ml|json|sh|tf|js)$/));

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const imported = (src, name) => new RegExp(`(?:from\\s*|import\\s*\\(\\s*|require(?:\\.resolve)?\\s*\\(\\s*)['"]${esc(name)}(?:/[^'"]*)?['"]`).test(src) || new RegExp(`import\\s+['"]${esc(name)}(?:/[^'"]*)?['"]`).test(src);
const named = (src, name) => new RegExp(`['"\`\\s({]${esc(name)}(?:/[^'"\`\\s)]*)?['"\`\\s):,]`).test(src);
const TOOLING = /^(eslint|eslint-config-|hardhat|@nomicfoundation\/|@typechain\/|typechain$|@openzeppelin\/|solidity-coverage|autoprefixer$|case-sensitive-paths-webpack-plugin|copy-webpack-plugin)/;

const out = deps.map((d) => {
  if (imported(appSrc, d)) return { name: d, class: 'keep', why: 'imported by the app' };
  if (named(configSrc, d)) return { name: d, class: 'config', why: 'named by a config, script, workflow or Dockerfile' };
  if (imported(devSrc, d)) return { name: d, class: 'dev', why: 'only scripts/, tests or contracts import it' };
  if (d.startsWith('@types/')) return { name: d, class: 'dev', why: 'type package' };
  if (TOOLING.test(d)) return { name: d, class: 'dev', why: 'build, lint or contracts tooling: devDependencies, never removed' };
  return { name: d, class: 'candidate', why: 'named nowhere in the repository' };
});

const by = (c) => out.filter((x) => x.class === c).map((x) => x.name);
const summary = { dependencies: deps.length, keep: by('keep').length, config: by('config').length, dev: by('dev').length, candidate: by('candidate').length };
fs.mkdirSync('perf', { recursive: true });
fs.writeFileSync('perf/deps-candidates.json', JSON.stringify({ summary, candidates: by('candidate'), dev: by('dev'), config: by('config') }, null, 2) + '\n');
console.log(JSON.stringify(summary));
