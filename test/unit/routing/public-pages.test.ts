import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isPublicContentPage } from '@/lib/routing/publicPages';

/** A page the server shows to anyone and the client then sends to /connect is a page nobody can read. */
describe('public pages stay public in the browser', () => {
  const gate = readFileSync('components/layout/TitaniumGate.tsx', 'utf8'), pages = gate.slice(gate.indexOf('const PUBLIC_PAGES'), gate.indexOf('];', gate.indexOf('const PUBLIC_PAGES')));
  const server = readFileSync('middleware.ts', 'utf8');
  for (const p of ['/child-safety', '/account/delete', '/docs', '/status', '/record', '/brief', '/play', '/lab', '/dashboard', '/beta', '/alpha', '/fees', '/protocol', '/u'])
    it(p, () => {
      expect(server).toContain(`'${p}'`);
      expect(pages).toContain(`'${p}'`);
      expect(isPublicContentPage(p)).toBe(true);
    });
});
