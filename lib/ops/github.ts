/**
 * lib/ops/github.ts (server only): the checks that GitHub runs by itself, and fail with nobody looking.
 *
 * Three of them failed six times out of six and nobody knew. A first version opened an issue, and the repository has issues turned off
 * (24 Dec 2026), so the watch reads the public list of runs and tells the operator like anything else: once when a check starts
 * failing and once when it works again. Railway gives the name of the repository; without it nothing is asked.
 */
import type { Store } from './jobs';
import type { Problem } from './watch';

const KEY = 'ops:github'; const EVERY_MS = 20 * 60_000; const KEPT_S = 2 * 86_400;
export interface Run { name: string; status: string; conclusion: string | null; created_at: string }
interface Seen { at: number; problems: Problem[] }

/** The last run of each check that said something: one that was skipped or cancelled did not. */
export function failing(runs: readonly Run[]): Problem[] {
  const last = new Map<string, Run>();
  for (const r of runs) {
    if (r.status !== 'completed' || !['success', 'failure', 'timed_out', 'startup_failure'].includes(r.conclusion ?? '')) continue;
    const was = last.get(r.name); if (!was || r.created_at > was.created_at) last.set(r.name, r);
  }
  return [...last.values()].filter((r) => r.conclusion !== 'success').sort((a, b) => a.name.localeCompare(b.name))
    .map((r) => ({ key: `github:${r.name}`, detail: `falló el ${r.created_at.slice(8, 10)}-${r.created_at.slice(5, 7)}`, once: true }));
}

export async function githubProblems(store: Store, now: number, ask: typeof fetch = fetch): Promise<Problem[]> {
  const { RAILWAY_GIT_REPO_OWNER: owner, RAILWAY_GIT_REPO_NAME: name } = process.env;
  if (!owner || !name) return [];
  let seen: Seen | null = null; try { seen = JSON.parse((await store.get(KEY)) ?? 'null') as Seen | null; } catch { seen = null; }
  if (seen && now >= seen.at && now - seen.at < EVERY_MS) return seen.problems;
  let problems = seen?.problems ?? [];
  try {
    const lists = await Promise.all(['schedule', 'deployment_status'].map(async (event) => {
      const r = await ask(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/actions/runs?event=${event}&per_page=100`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'ledgerchat-watch' }, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      return ((await r.json()) as { workflow_runs?: Run[] }).workflow_runs ?? [];
    }));
    problems = failing(lists.flat());
  } catch (error) {
    // Not an answer: what was known stays, so that a bad moment of GitHub does not say "it works again".
    const { logger } = await import('@/lib/logger'); logger.warn('github checks not read', { reason: (error as Error).message });
  }
  await store.set(KEY, JSON.stringify({ at: now, problems } satisfies Seen), 'EX', KEPT_S);
  return problems;
}
