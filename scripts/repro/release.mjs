/**
 * scripts/repro/release.mjs: what a release of the web is, so that somebody else can check it
 * (docs/ops/reproducible-builds.md). Shared by the three programs next to it. No dependency.
 *
 * The files: every file the browser is given to run or draw from the build (.next/static), and the scripts of
 * public/. The inputs: the commit, the version of Node.js, the folder, and the values that a build reads from outside.
 * With the same inputs, anybody gets the same files.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** Open in every country and to everybody, as security.txt (lib/security/geoPolicy.ts). */
export const RELEASE_PATH = '/.well-known/ledgerchat-release.json';
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function* walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}

/** { '/_next/static/chunks/main-….js': sha256, … }, by address and in order. */
export function releaseFiles(root = '.') {
  const files = {};
  const add = (dir, prefix, wanted) => {
    if (!existsSync(dir)) return;
    for (const f of walk(dir)) {
      const at = prefix + relative(dir, f).split(sep).join('/');
      if (wanted(at)) files[at] = sha256(readFileSync(f));
    }
  };
  add(join(root, '.next', 'static'), '/_next/static/', () => true);
  add(join(root, 'public'), '/', (at) => /\.(?:m?js|wasm)$/.test(at));
  return Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** One number for all of them: the SHA-256 of "hash  address" lines. The same as `sha256sum | sha256sum`. */
export const releaseRoot = (files) => sha256(Object.entries(files).map(([at, h]) => `${h}  ${at}\n`).join(''));

/** Short words that switch something on or off. They decide the build and are not a secret. */
const SWITCH = /^(?:[a-z]{1,12}|[01])$/;

/**
 * The NEXT_PUBLIC_ values of this build. One is written only when the browser already gets it (it is in a file)
 * or it is a switch; of any other, only its name: a value that is set by mistake is not published by us.
 */
export function publicVariables(env, contains) {
  const values = {};
  const hidden = [];
  for (const name of Object.keys(env).filter((n) => /^NEXT_PUBLIC_[A-Z0-9_]+$/.test(n)).sort()) {
    const v = env[name];
    if (v === undefined || v === '') continue;
    if (SWITCH.test(v) || contains(v)) values[name] = v;
    else hidden.push(name);
  }
  return { values, hidden };
}

export const COMMIT = /^[0-9a-f]{40}$/;
export function readRelease(value) {
  const r = value;
  const ok = r && r.v === 1 && (r.commit === null || COMMIT.test(r.commit)) && /^\d{13}$/.test(r.epoch) && /^[A-Za-z0-9_-]{8,64}$/.test(r.buildId)
    && (r.folder === undefined || (typeof r.folder === 'string' && /^\/[A-Za-z0-9._/-]*$/.test(r.folder)))
    && typeof r.node === 'string' && r.variables && typeof r.variables === 'object' && Array.isArray(r.hidden) && r.files && typeof r.files === 'object'
    && Object.entries(r.files).every(([at, h]) => /^\/(?!\/)[^\s?#]+$/.test(at) && !at.split('/').includes('..') && /^[0-9a-f]{64}$/.test(h))
    && Object.entries(r.variables).every(([n, v]) => /^NEXT_PUBLIC_[A-Z0-9_]+$/.test(n) && typeof v === 'string');
  if (!ok) throw new Error('This is not a release of Ledger Chat.');
  if (releaseRoot(r.files) !== r.root) throw new Error('The list of files does not match its own root.');
  return r;
}

/** What differs between two lists of files. */
export function compare(expected, found) {
  const out = [];
  for (const at of new Set([...Object.keys(expected), ...Object.keys(found)])) {
    if (!(at in found)) out.push(`missing    ${at}`);
    else if (!(at in expected)) out.push(`extra      ${at}`);
    else if (expected[at] !== found[at]) out.push(`different  ${at}`);
  }
  return out.sort();
}
