#!/usr/bin/env node
/**
 * scripts/repro/write-release.mjs: run after `next build`. Writes public/.well-known/ledgerchat-release.json, the
 * list of what this build gives to a browser and what is needed to build it again (scripts/repro/release.mjs).
 *
 *   node scripts/repro/write-release.mjs            the commit is RAILWAY_GIT_COMMIT_SHA, GITHUB_SHA or git's
 *
 * It never fails a deploy: a build without its list still works, and check-site.mjs says that it is missing.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { COMMIT, publicVariables, RELEASE_PATH, releaseFiles, releaseRoot } from './release.mjs';

try {
  const files = releaseFiles();
  const texts = Object.keys(files).filter((at) => at.startsWith('/_next/static/') && at.endsWith('.js')).map((at) => readFileSync(join('.next', at.slice('/_next/'.length)), 'utf8'));
  // Written as the code has it: quotes and backslashes are escaped inside a script.
  const contains = (v) => { const inCode = JSON.stringify(v).slice(1, -1); return texts.some((t) => t.includes(v) || t.includes(inCode)); };
  // next.config.js takes the moment of the build once and hands it to the code (NEXT_PUBLIC_BUILD_EPOCH).
  const epoch = String(JSON.parse(readFileSync(join('.next', 'required-server-files.json'), 'utf8')).config?.env?.NEXT_PUBLIC_BUILD_EPOCH ?? '');
  let commit = (process.env.RAILWAY_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '').trim().toLowerCase();
  if (!COMMIT.test(commit)) try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { commit = ''; }
  const { values, hidden } = publicVariables(process.env, contains);
  const release = {
    v: 1,
    about: 'What this build gives to a browser, and how to build it again: docs/ops/reproducible-builds.md',
    commit: COMMIT.test(commit) ? commit : null,
    node: process.version,
    // Next.js numbers the modules of a page by their full path: another folder gives other files.
    folder: process.cwd(),
    epoch,
    buildId: readFileSync(join('.next', 'BUILD_ID'), 'utf8').trim(),
    variables: values,
    hidden,
    root: releaseRoot(files),
    files,
  };
  const out = join('public', RELEASE_PATH);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(release, null, 1) + '\n');
  console.log(`release ${release.root} of ${release.commit ?? 'an unknown commit'}: ${Object.keys(files).length} files, ${Object.keys(values).length} values${hidden.length ? `, not shown: ${hidden.join(', ')}` : ''}`);
} catch (e) {
  console.error(`release not written: ${e?.message ?? e}`);
}
