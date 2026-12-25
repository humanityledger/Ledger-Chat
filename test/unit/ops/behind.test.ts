/** The site that stops following main (scripts/ops/behind.mjs, 25 Dec 2026). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LATE_MS, oldestMissing, verdict } from '../../../scripts/ops/behind.mjs';

const T = Date.parse('2026-12-25T09:15:00Z');
const c = (sha: string, date: string, ...parents: string[]) => ({ sha, parents: parents.map((p) => ({ sha: p })), commit: { committer: { date } } });
/** What that morning looked like: served A; two merges after it, of branches whose own commits are older. */
const commits = [
  c('b1', '2026-12-20T10:00:00Z', 'x'), c('M1', '2026-12-25T07:28:00Z', 'A', 'b1'),
  c('b2', '2026-12-25T09:00:00Z', 'M1'), c('M2', '2026-12-25T09:10:00Z', 'M1', 'b2'),
];
describe('the site and main', () => {
  it('counts from the merge, not from the commits of its branch, and a merge of a minute ago does not hide the oldest', () => {
    expect(oldestMissing(commits, 'M2')?.sha).toBe('M1');
    const now = verdict({ served: 'A', compare: { ahead_by: 4, commits }, now: T });
    expect(now).toEqual({ ok: true, line: 'the site runs A, 4 commits behind main; the oldest one waits since 2026-12-25T07:28Z' });
    expect(verdict({ served: 'A', compare: { ahead_by: 4, commits }, now: Date.parse('2026-12-25T07:28:00Z') + LATE_MS }).ok).toBe(false);
  });
  it('is well when it runs main, and is not when it cannot be told', () => {
    expect(verdict({ served: 'A', compare: { ahead_by: 0, commits: [] }, now: T }).ok).toBe(true);
    for (const x of [{ served: null, compare: null }, { served: 'A', compare: null }, { served: 'A', compare: { message: 'Not Found' } }, { served: 'A', compare: { ahead_by: 900, commits: [] } }]) expect(verdict({ ...x, now: T } as never).ok).toBe(false);
  });
  it('runs by itself, so that the server hears of it', () => {
    const y = readFileSync('.github/workflows/site-follows-main.yml', 'utf8');
    expect(y).toMatch(/schedule:\s*\n\s*- cron: '53 \*\/2 \* \* \*'/); expect(y).toContain('scripts/ops/behind.mjs');
    // Without a notice of Railway nobody looks at the pages after a deploy (post-deploy.yml), so this does.
    expect(y).toMatch(/if: always\(\)[\s\S]*scripts\/ops\/smoke\.mjs/);
    expect(readFileSync('docs/runbooks/rollback.md', 'utf8')).toContain('The site does not follow main');
  });
});
