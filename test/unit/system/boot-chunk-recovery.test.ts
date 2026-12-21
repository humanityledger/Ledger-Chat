/**
 * V01 (prompt «arranque y visibilidad», 18 Dec 2026): a chunk that keeps failing no longer puts the
 * page in a reload loop.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { CHUNK_RECOVERY_TEXTS, MAX_AUTO_RELOADS, MIN_RELOAD_GAP_MS, RELOAD_WINDOW_MS, decideChunkRecovery } from '@/lib/boot/chunk-recovery';

const run = (h: unknown, now: number) => decideChunkRecovery(h, now, MAX_AUTO_RELOADS, RELOAD_WINDOW_MS, MIN_RELOAD_GAP_MS);

describe('chunk recovery: two reloads, then a panel (V01)', () => {
  it('a chunk that fails on every load: two reloads, then stop', () => {
    let h: number[] = [];
    const t0 = 1_800_000_000_000;
    const actions: string[] = [];
    for (let i = 0; i < 6; i++) {
      const d = run(h, t0 + i * 15_000);
      actions.push(d.action);
      h = d.history;
    }
    expect(actions).toEqual(['reload', 'reload', 'stop', 'stop', 'stop', 'stop']);
  });

  it('a second error right after a reload waits instead of reloading again', () => {
    const t0 = 1_800_000_000_000;
    const first = run([], t0);
    expect(run(first.history, t0 + MIN_RELOAD_GAP_MS - 1).action).toBe('wait');
  });

  it('after the window, a new failure is allowed to reload again', () => {
    const t0 = 1_800_000_000_000;
    expect(run([t0, t0 + 15_000], t0 + RELOAD_WINDOW_MS + 15_001).action).toBe('reload');
  });

  it('a value left by the old script (a bare number) or garbage counts as no history', () => {
    expect(run(1_800_000_000_000, 1_800_000_100_000).action).toBe('reload');
    expect(run('x', 1_800_000_100_000).action).toBe('reload');
    expect(run([NaN, -1, 'a'], 1_800_000_100_000).action).toBe('reload');
  });

  it('the function survives serialisation into the inline script', () => {
    // eslint-disable-next-line no-new-func
    const fn = new Function(`return (${decideChunkRecovery.toString()})`)();
    expect(fn([], 10, 2, 100, 5).action).toBe('reload');
  });

  it('the layout uses it, shows the panel, and its texts are translated', () => {
    const layout = fs.readFileSync('app/layout.tsx', 'utf8');
    expect(layout).toMatch(/var decide = \$\{decideChunkRecovery\.toString\(\)\};/);
    // A repeat failure right after a reload ('wait') also shows the panel.
    expect(layout).toMatch(/if \(d\.action === 'wait' \|\| d\.action === 'stop'\) \{/);
    expect(layout).not.toMatch(/if \(now - lastReload < 10000\) \{ return; \}/);
    for (const l of ['es', 'ru', 'de', 'zh']) {
      const d = JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8'));
      for (const k of Object.values(CHUNK_RECOVERY_TEXTS)) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});
