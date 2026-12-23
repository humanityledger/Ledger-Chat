#!/usr/bin/env node
/**
 * Open source licences (design 224, 23 Dec 2026; ficha docs/plan/fichas/224-licencias.md).
 *
 * Reads package-lock.json and writes public/oss-licenses.json: every package the app installs that
 * is not only for development, with its version and the licence it declares. Run in the build
 * (Dockerfile before `npx next build`, and `prebuild` for `npm run build`), so the list is the one
 * of the lock that build installed from. The output is in .gitignore: it never goes stale in git.
 *
 *   node scripts/oss-licenses.mjs            writes public/oss-licenses.json
 *   node scripts/oss-licenses.mjs --stdout   prints it instead
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const OSS_LICENSES_FILE = 'public/oss-licenses.json';

/** The package name of a lockfile key: the part after the last `node_modules/`. */
export function nameFromKey(key) {
  const i = key.lastIndexOf('node_modules/');
  return i < 0 ? '' : key.slice(i + 'node_modules/'.length);
}

/**
 * [name, version, licence | null] for each package of a lockfile (v2 or v3) that is not only for
 * development, sorted by name then version, without duplicates. The root and local links are out.
 */
export function licensesFromLock(lock) {
  const pkgs = lock && typeof lock === 'object' && lock.packages && typeof lock.packages === 'object' ? lock.packages : {};
  const seen = new Map();
  for (const [key, v] of Object.entries(pkgs)) {
    if (!key || !v || typeof v !== 'object') continue;
    if (v.dev === true || v.devOptional === true || v.link === true) continue;
    const name = typeof v.name === 'string' && v.name ? v.name : nameFromKey(key);
    const version = typeof v.version === 'string' ? v.version : '';
    if (!name || !version) continue;
    const license = typeof v.license === 'string' && v.license.trim() ? v.license.trim() : null;
    const id = `${name}@${version}`;
    if (!seen.has(id)) seen.set(id, [name, version, license]);
    else if (!seen.get(id)[2] && license) seen.get(id)[2] = license;
  }
  return [...seen.values()].sort((a, b) => {
    const n = a[0].toLowerCase().localeCompare(b[0].toLowerCase(), 'en');
    return n !== 0 ? n : a[1].localeCompare(b[1], 'en', { numeric: true });
  });
}

export function licensesDocument(lock) {
  const packages = licensesFromLock(lock);
  return { source: 'package-lock.json', count: packages.length, packages };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = process.cwd();
  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const out = JSON.stringify(licensesDocument(lock));
  if (process.argv.includes('--stdout')) {
    process.stdout.write(out + '\n');
  } else {
    fs.mkdirSync(path.join(root, 'public'), { recursive: true });
    fs.writeFileSync(path.join(root, OSS_LICENSES_FILE), out);
    console.log(`oss-licenses: ${JSON.parse(out).count} packages -> ${OSS_LICENSES_FILE}`);
  }
}
