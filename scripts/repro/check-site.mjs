#!/usr/bin/env node
/**
 * scripts/repro/check-site.mjs: does a site serve the release it says? Reads public addresses only, signs in
 * nobody and sends no data. Run it from anywhere, with Node.js 22 and nothing else.
 *
 *   node scripts/repro/check-site.mjs https://ledgerchat.org [expected root]
 *
 * It downloads every file of the list and compares it; then it opens the public pages and looks for a script
 * that is not in the list. The root it prints is the number to compare with the one of an independent build
 * (rebuild.mjs, or the workflow «Same build again»): equal roots, equal files.
 */
import { compare, readRelease, RELEASE_PATH, sha256 } from './release.mjs';

const [base = 'https://ledgerchat.org', expected] = process.argv.slice(2);
const origin = new URL(base).origin;
const get = async (at) => {
  for (let n = 0; ; n++) {
    try { return await fetch(new URL(at, origin), { headers: { 'user-agent': 'ledgerchat-release-check/1 (+https://ledgerchat.org)' }, redirect: 'manual', signal: AbortSignal.timeout(60_000) }); }
    catch (e) { if (n >= 2) throw e; await new Promise((r) => setTimeout(r, 2_000 * (n + 1))); }
  }
};
const problems = [];

const answer = await get(RELEASE_PATH);
if (answer.status !== 200) { console.error(`FAIL  ${origin} publishes no list of its release (${answer.status})`); process.exit(2); }
let release;
try { release = readRelease(await answer.json()); } catch (e) { console.error(`FAIL  ${e.message}`); process.exit(2); }
console.log(`release ${release.root}\ncommit  ${release.commit ?? 'unknown'}\nbuilt   ${new Date(Number(release.epoch)).toISOString()} with Node.js ${release.node}${release.folder ? ` in ${release.folder}` : ''}`);
if (expected && expected !== release.root) problems.push(`the root is not the expected one (${expected})`);
if (release.hidden.length) console.log(`note    values that the list does not show: ${release.hidden.join(', ')}`);

const found = {};
const closed = [];
const queue = Object.keys(release.files);
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let at = queue.shift(); at; at = queue.shift()) {
    const r = await get(at);
    if (r.status === 200) found[at] = sha256(Buffer.from(await r.arrayBuffer()));
    // A script of public/ may be only for people who are signed in. The build itself (/_next/) is open to everybody.
    else if ([303, 401].includes(r.status) && !at.startsWith('/_next/')) closed.push(at);
  }
}));
const open = Object.fromEntries(Object.entries(release.files).filter(([at]) => !closed.includes(at)));
problems.push(...compare(open, found));
if (closed.length) console.log(`note    only for people who are signed in, not looked at: ${closed.sort().join(', ')}`);

for (const page of ['/', '/connect', '/docs/bn254']) {
  const r = await get(page);
  const html = await r.text();
  if (r.status === 451 || r.status === 403) { console.log(`note    ${page} is closed in this country: its scripts were not looked at`); continue; }
  if (r.status !== 200) { problems.push(`${page} answered ${r.status}`); continue; }
  for (const [, src] of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) {
    const url = new URL(src.replaceAll('&amp;', '&'), origin + page);
    // The texts of a language have the hash of their content in their name (app/i18n).
    if (url.origin === origin && /^\/i18n\/[a-z]{2}\.[0-9a-f]{16}\.js$/.test(url.pathname)) continue;
    if (url.origin !== origin || !(decodeURIComponent(url.pathname) in release.files)) problems.push(`${page} loads a script that is not in the list: ${url.href}`);
  }
}

if (problems.length) {
  for (const p of [...new Set(problems)].slice(0, 40)) console.error(`FAIL  ${p}`);
  console.error(`${new Set(problems).size} differences`);
  process.exit(1);
}
console.log(`ok      ${Object.keys(open).length} files are the ones of the list`);
