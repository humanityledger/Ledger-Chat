/** /agent/chat carries only its own texts: the list must hold every one of them, or a person would read English in the middle of a page. */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import AGENT_STRINGS from '@/lib/assistant/strings.json';
import { MODELS } from '@/lib/assistant/models';
import { loadMessages } from '@/lib/i18n/server';
import { pickMessages } from '@/lib/i18n/runtime';

describe('the texts of the agent', () => {
  it('the list is up to date', () => { expect(execFileSync('node', ['scripts/agent-strings.mjs', '--check'], { encoding: 'utf8' })).toContain('up to date'); });
  it('has every text the page asks for by name, in the four languages', async () => {
    const asked = readdirSync('components/assistant').filter((f) => !/AgentRow|AskSheet/.test(f) && f.endsWith('.tsx'))
      .flatMap((f) => [...readFileSync(`components/assistant/${f}`, 'utf8').matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1].replace(/\\(.)/g, '$1')));
    expect(asked.length).toBeGreaterThan(80);
    const list = new Set<string>(AGENT_STRINGS);
    expect([...new Set([...asked, ...MODELS.map((m) => m.label)])].filter((k) => !list.has(k))).toEqual([]);
    for (const l of ['es', 'de', 'ru', 'zh'] as const) {
      const all = await loadMessages(l); const few = pickMessages(all, AGENT_STRINGS);
      expect(Object.keys(few).length, l).toBe(AGENT_STRINGS.length);
      expect(JSON.stringify(few).length, l).toBeLessThan(JSON.stringify(all).length / 20);
    }
  });
});
