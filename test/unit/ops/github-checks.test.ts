/** The checks GitHub runs by itself: the operator hears of one that fails, once, and of its end (lib/ops/github.ts). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failing, githubProblems, type Run } from '@/lib/ops/github';
import { decide, message } from '@/lib/ops/watch';

const run = (name: string, conclusion: string | null, created_at: string, status = 'completed'): Run => ({ name, conclusion, created_at, status });
const store = () => { const m = new Map<string, string>(); return { get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: string) => m.set(k, v), del: async (k: string) => m.delete(k) }; };
const answer = (runs: Run[], ok = true) => vi.fn(async () => ({ ok, status: ok ? 200 : 403, json: async () => ({ workflow_runs: runs }) })) as unknown as typeof fetch;
const T = Date.parse('2026-12-24T12:00:00Z'); const MIN = 60_000;
beforeEach(() => { process.env.RAILWAY_GIT_REPO_OWNER = 'o'; process.env.RAILWAY_GIT_REPO_NAME = 'r'; });
afterEach(() => { delete process.env.RAILWAY_GIT_REPO_OWNER; delete process.env.RAILWAY_GIT_REPO_NAME; });

describe('checks of GitHub', () => {
  it('counts the last run that said something: neither a cancelled one nor one that still runs', () => {
    expect(failing([
      run('A', 'failure', '2026-12-21T07:00:00Z'), run('A', 'success', '2026-12-22T07:00:00Z'),
      run('B', 'success', '2026-12-21T07:00:00Z'), run('B', 'failure', '2026-12-22T07:00:00Z'), run('B', 'cancelled', '2026-12-23T07:00:00Z'), run('B', 'skipped', '2026-12-23T08:00:00Z'), run('B', null, '2026-12-24T07:00:00Z', 'in_progress'),
      run('C', 'timed_out', '2026-12-20T07:00:00Z'),
    ])).toEqual([{ key: 'github:B', detail: 'falló el 22-12', once: true }, { key: 'github:C', detail: 'falló el 20-12', once: true }]);
  });
  it('asks every 20 minutes at most, and keeps what it knew when GitHub does not answer', async () => {
    const s = store(); const bad = answer([run('A', 'failure', '2026-12-24T07:00:00Z')]);
    expect(await githubProblems(s, T, bad)).toHaveLength(1); await githubProblems(s, T + 19 * MIN, bad); expect(bad).toHaveBeenCalledTimes(2);
    expect(await githubProblems(s, T + 21 * MIN, answer([], false))).toHaveLength(1);
    expect(await githubProblems(s, T + 42 * MIN, answer([run('A', 'success', '2026-12-24T12:30:00Z')]))).toEqual([]);
  });
  it('without the name of the repository nothing is asked', async () => { delete process.env.RAILWAY_GIT_REPO_NAME; const ask = answer([]); expect(await githubProblems(store(), T, ask)).toEqual([]); expect(ask).not.toHaveBeenCalled(); });
  it('is told once, not every six hours, and its end once', () => {
    const p = failing([run('Nightly', 'failure', '2026-12-24T07:00:00Z')]); let m = decide({}, p, T).memory; const first = decide(m, p, T + 5 * MIN); expect(first.told).toHaveLength(1);
    expect(message(first.told, [], first.memory, T + 5 * MIN)).toEqual({ title: 'Comprobación de GitHub «Nightly»', body: 'Comprobación de GitHub «Nightly»: falló el 24-12' });
    m = first.memory; for (let h = 1; h < 72; h++) { const d = decide(m, p, T + h * 60 * MIN); expect(d.told).toEqual([]); m = d.memory; }
    const end = decide(m, [], T + 80 * 60 * MIN); expect(end.ended).toEqual(['github:Nightly']); expect(message([], end.ended, m, T)!.body).toBe('Resuelto: Comprobación de GitHub «Nightly»');
  });
});
