// @vitest-environment jsdom
/**
 * A page has one <main>, and "Skip to main content" goes to it (26 Dec 2026). Before, the shell was a <main> around the <main> of
 * twenty-five pages, and the link pointed at an id that only /play and /lab had: with the keyboard it did nothing.
 */
import React from 'react';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

Object.assign(globalThis, { React });
const read = (f: string) => readFileSync(f, 'utf8');
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = path.join(dir, n); return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(n) ? [p] : []; });
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const MAIN = /<(?:main|Main)[\s>]/;

/** The files a page draws with, a few steps from it. */
function drawnBy(page: string, steps = 3): string[] {
  const seen = new Set<string>(); let edge = [page];
  for (let i = 0; i <= steps; i++) {
    const next: string[] = [];
    for (const f of edge) {
      if (seen.has(f)) continue;
      seen.add(f);
      for (const [, from] of code(f).matchAll(/(?:from\s+|import\()\s*['"]([^'"]+)['"]/g)) {
        const base = from.startsWith('@/') ? from.slice(2) : from.startsWith('.') ? path.join(path.dirname(f), from) : '';
        const hit = base && ['.tsx', '/index.tsx'].map((e) => base + e).find(existsSync);
        if (hit) next.push(hit);
      }
    }
    edge = next;
  }
  return [...seen];
}

describe('one <main> in a page', () => {
  const pages = files('app').filter((f) => f.endsWith('/page.tsx') && !/^\s*(?:return )?redirect\(/m.test(code(f)));
  it('every page brings one, except the chat, whose shell is it', () => {
    expect(pages.length).toBeGreaterThan(25);
    expect(pages.filter((p) => p !== 'app/chat/page.tsx' && !drawnBy(p).some((f) => MAIN.test(code(f))))).toEqual([]);
  });
  it('and each one is where the skip link goes', () => {
    expect(read('app/layout.tsx')).toContain('<a href="#main-content"');
    const without = [...files('app'), ...files('components')].filter((f) => f !== 'app/global-error.tsx') // it takes the place of the layout, link included
      .filter((f) => (code(f).match(/<(?:main|Main)[\s>][^\n]*(?:\n\s+(?:id|className|style)=[^\n]*)*/g) ?? []).some((tag) => !tag.includes('main-content')));
    expect(without).toEqual([]);
  });
  it('the shell is always the same element, so going to another page mounts nothing again, and it is the main of the chat only', () => {
    const shell = code('components/layout/ClientLayout.tsx');
    expect(shell).not.toMatch(MAIN);
    expect(shell).toContain("role={isChat ? 'main' : undefined}");
    expect(shell).toContain("id={isChat ? 'main-content' : undefined}");
    for (const dir of ['components/chat', 'components/terminal', 'components/communities', 'components/link', 'app/chat']) expect(files(dir).filter((f) => MAIN.test(code(f))), dir).toEqual([]);
    expect(read('components/system/DeviceChecks.tsx')).toMatch(/<LdSystemPage\s+inChat/);
  });
  it('the rules for the box that scrolls went with it', () => {
    expect(read('components/layout/ClientLayout.tsx')).toContain('`hl-shell-scroll relative');
    expect(read('app/globals.css')).toMatch(/div\.hl-shell-scroll > \* \{\s*min-height: 0;/);
  });
});

it('the sign-in with ZKPassport folded in it has one, and alone it has its own', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const { default: PersonhoodVerify } = await import('@/components/connect/PersonhoodVerify');
  const mains = (props: object) => (renderToString(React.createElement(PersonhoodVerify as React.FC, props)).match(/<main[\s>]/g) ?? []).length;
  expect(mains({ embedded: true })).toBe(0);
  expect(mains({})).toBe(1);
});
