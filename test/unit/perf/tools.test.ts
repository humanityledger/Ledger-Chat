/** Phase 0 tools: budget arithmetic, the static inventory, the render probe gate. */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { overBudget } from '../../../scripts/perf/bundle-budget.mjs';
import { inventory } from '../../../scripts/perf/inventory.mjs';

describe('perf tools', () => {
  it('a route fails its budget only past 2 % or 5 KB (brotli), whichever is larger', () => {
    const budgets = { routes: { '/chat': { brotli: 400_000 }, '/': { brotli: 100_000 } } };
    expect(overBudget({ routes: { '/chat': { brotli: 407_999 }, '/': { brotli: 105_120 } } }, budgets)).toEqual([]);
    expect(overBudget({ routes: { '/chat': { brotli: 408_001 }, '/': { brotli: 105_121 } } }, budgets).map((b) => b.route)).toEqual(['/chat', '/']);
  });

  it('the inventory counts the chat component', () => {
    const inv = inventory(['components/terminal']);
    const c = inv.files['components/terminal/LedgerChatV2.tsx'];
    expect(c.useState).toBeGreaterThan(50);
    expect(c.addEventListener).toBeGreaterThan(0);
  });

  it('the render probe is off unless NEXT_PUBLIC_PERF_PROBE is 1, and the chat counts its renders', () => {
    expect(fs.readFileSync('lib/perf/render-count.ts', 'utf8')).toContain("process.env.NEXT_PUBLIC_PERF_PROBE === '1'");
    expect(fs.readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8')).toContain("countRender('LedgerChatV2');");
  });

  it('the payments e2e counts the visible notice, not the screen-reader announcement', () => {
    const e2e = fs.readFileSync('scripts/ui/payments-e2e.mjs', 'utf8');
    expect(e2e).toContain("check('Alice gets one notice with the amount', noticeCounts.visible === 1");
    expect(e2e).toContain("el.closest('[aria-live]')");
    // one surface: the harness does not mount a second toaster next to the island
    expect(fs.readFileSync('components/chat/e2e/PaymentsHarness.tsx', 'utf8')).not.toMatch(/<Toaster\b/);
  });
});
