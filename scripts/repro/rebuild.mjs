#!/usr/bin/env node
/**
 * scripts/repro/rebuild.mjs: builds a release again from its source and compares it with what the site gives.
 *
 *   git clone https://github.com/humanityledger/Ledger-Chat /app && cd /app      (the folder that check-site.mjs prints)
 *   git checkout <the commit that check-site.mjs prints> && npm ci --legacy-peer-deps
 *   node scripts/repro/rebuild.mjs https://ledgerchat.org        (or a file with the list)
 *
 * Only for comparing. The result carries the date and the name of the release, so it is never deployed.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { compare, readRelease, RELEASE_PATH, releaseFiles, releaseRoot } from './release.mjs';

const from = process.argv[2] ?? 'https://ledgerchat.org';
const text = /^https?:/.test(from) ? await (await fetch(new URL(RELEASE_PATH, from), { signal: AbortSignal.timeout(60_000) })).text() : readFileSync(from, 'utf8');
const release = readRelease(JSON.parse(text));

const here = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (release.commit && here !== release.commit) { console.error(`The release is of ${release.commit} and this is ${here}. First: git checkout ${release.commit}`); process.exit(2); }
if (execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8' }).trim()) { console.error('There are changes here that are not of the release.'); process.exit(2); }
if (release.folder && process.cwd() !== release.folder) { console.error(`The release was built in ${release.folder} and this is ${process.cwd()}. Next.js numbers modules by their path, so the repository has to be in that folder.`); process.exit(2); }
if (!release.folder) console.log('note  the list does not say in which folder it was built: in another one the pages differ');
if (process.version !== release.node) console.log(`note  built with Node.js ${release.node}, and this is ${process.version}`);
if (release.hidden.length) console.log(`note  the list does not show these values, so files that use them will differ: ${release.hidden.join(', ')}`);

// Nothing of this computer's own settings enters the build.
const env = Object.fromEntries(Object.entries(process.env).filter(([n]) => !n.startsWith('NEXT_PUBLIC_') && !n.startsWith('HL_')));
Object.assign(env, release.variables, { HL_BUILD_EPOCH: release.epoch, HL_BUILD_ID: release.buildId, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', NODE_OPTIONS: '--max-old-space-size=6144' });
const run = (cmd, args) => { const r = spawnSync(cmd, args, { stdio: 'inherit', env, shell: process.platform === 'win32' }); if (r.status !== 0) { console.error(`${cmd} ${args.join(' ')} failed`); process.exit(2); } };
// The steps of the Dockerfile, in its order.
run('npx', ['prisma', 'generate']);
run('node', ['scripts/oss-licenses.mjs']);
run('node', ['scripts/agent-installer.mjs']);
run('npx', ['next', 'build']);

const files = releaseFiles();
writeFileSync('.next/rebuilt.json', JSON.stringify({ root: releaseRoot(files), files }, null, 1));
const differences = compare(release.files, files);
for (const d of differences.slice(0, 40)) console.error(`FAIL  ${d}`);
console.log(`release  ${release.root}\nrebuilt  ${releaseRoot(files)}`);
if (differences.length) { console.error(`${differences.length} of ${Object.keys(release.files).length} files differ`); process.exit(1); }
console.log(`ok       ${Object.keys(files).length} files, the same byte for byte`);
