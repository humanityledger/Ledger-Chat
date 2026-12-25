#!/usr/bin/env node
/**
 * scripts/ops/behind.mjs: does the site run what is on main? Public data only, nothing is written.
 *
 *   node scripts/ops/behind.mjs https://ledgerchat.org ledgerchatapp/Ledger-Chat
 *
 * On 25 December 2026 the GitHub organization changed its name and Railway stopped deploying. Five merges never reached the site and
 * nothing said so: every other check looks at a deployment, and there was none. Run by .github/workflows/site-follows-main.yml; when it
 * fails, the server tells the operator once (lib/ops/github.ts). What to do: docs/runbooks/rollback.md, «The site does not follow main».
 */
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** A build, its checks and the change of version take about a quarter of an hour. */
export const LATE_MS = 2 * 3_600_000;

/** The oldest change of main that is not published: from its last commit, back by first parents, to the one that the site runs. */
export function oldestMissing(commits, head) {
  const by = new Map(commits.map((c) => [c.sha, c]));
  let at = by.get(head), last = null;
  while (at) { last = at; at = by.get(at.parents?.[0]?.sha); }
  return last;
}

/** `compare`: what GitHub says of <served>...main. */
export function verdict({ served, compare, now = Date.now() }) {
  if (!served) return { ok: false, line: 'the site does not say which version it runs' };
  if (!compare || typeof compare.ahead_by !== 'number') return { ok: false, line: `the site runs ${served}, and GitHub does not know it` };
  if (compare.ahead_by === 0) return { ok: true, line: `the site runs main (${served})` };
  const commits = compare.commits ?? [], oldest = oldestMissing(commits, commits.at(-1)?.sha);
  const since = oldest ? Date.parse(oldest.commit.committer.date) : NaN;
  const waits = Number.isFinite(since) ? Math.round((now - since) / 60_000) : Infinity;
  const what = `the site runs ${served}, ${compare.ahead_by} commits behind main; the oldest one waits since ${Number.isFinite(since) ? `${new Date(since).toISOString().slice(0, 16)}Z` : 'an unknown time'}`;
  return { ok: waits * 60_000 < LATE_MS, line: what };
}

async function json(url, headers = {}) {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'ledgerchat-behind/1 (+https://ledgerchat.org)', ...headers }, signal: AbortSignal.timeout(20_000) });
      return r.status === 404 ? null : await r.json();
    } catch (e) { if (n >= 2) { console.log(`     ${new URL(url).hostname}: ${e?.name ?? e}`); return null; } await new Promise((ok) => setTimeout(ok, 5_000)); }
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [site = 'https://ledgerchat.org', repo = process.env.GITHUB_REPOSITORY ?? 'ledgerchatapp/Ledger-Chat'] = process.argv.slice(2);
  const served = (await json(`${new URL(site).origin}/api/health`))?.version?.commit ?? null;
  const token = process.env.GITHUB_TOKEN;
  // One page: 250 commits, the newest last. More than that is late whatever their dates are.
  const compare = /^[0-9a-f]{7,40}$/.test(served ?? '') ? await json(`https://api.github.com/repos/${repo}/compare/${served}...main`, { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) }) : null;
  const v = verdict({ served, compare });
  console.log(`${v.ok ? 'ok  ' : 'FAIL'} ${v.line}`);
  process.exit(v.ok ? 0 : 1);
}
