/**
 * One place talks to the message network (phase F2, docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md). The compiler holds
 * lib/xmtp/contract.ts and the real SDK together where getXMTPClient gives a client; here, what the compiler cannot see.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { ESLint } from 'eslint';
import ts from 'typescript';
import { readMap } from '@/scripts/xmtp/sdk-surface.mjs';

const text = readFileSync('lib/xmtp/contract.ts', 'utf8');
const names = new Set<string>();
ts.createSourceFile('contract.ts', text, ts.ScriptTarget.Latest, true).forEachChild((n) => {
  if (ts.isInterfaceDeclaration(n)) for (const m of n.members) if (m.name && ts.isIdentifier(m.name)) names.add(m.name.text);
});
const code = ['app', 'components', 'hooks', 'lib'].flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));

describe('the contract with the message network', () => {
  it('has everything the app uses of the SDK of today', () => {
    const used = Object.keys(readMap() as Record<string, string>);
    expect(used.length).toBeGreaterThan(45);
    expect(used.filter((m) => !names.has(m))).toEqual([]);
  });

  it('names no SDK', () => {
    expect(text).not.toMatch(/from\s+['"]|import\s*\(/);
  });

  it('only the two adapters import one', () => {
    const importers = code.filter((f) => /(from|import)\s*\(?\s*['"]@xmtp\//.test(readFileSync(f, 'utf8')));
    expect(importers.filter((f) => !f.startsWith('lib/xmtp/v8/'))).toEqual(['lib/xmtp/client.ts']);
  });

  it('and the linter says so to whoever tries', async () => {
    const eslint = new ESLint();
    const [there] = await eslint.lintText("import type { Client } from '@xmtp/browser-sdk';\nexport type A = Client;\n", { filePath: 'lib/chat/new-file.ts' });
    expect(there.messages.map((m) => m.ruleId)).toContain('no-restricted-imports');
    const [adapter] = await eslint.lintText("import type { Client } from '@xmtp/browser-sdk';\nexport type A = Client;\n", { filePath: 'lib/xmtp/client.ts' });
    expect(adapter.messages.map((m) => m.ruleId)).not.toContain('no-restricted-imports');
  }, 30_000);
});
