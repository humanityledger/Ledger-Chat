/**
 * Deep pass 21 Dec 2026, Stage 4: the footer surfaces the evidence pages (BN254 and Oxide, post-quantum plan,
 * ZKPassport) in the Trust column, keeps five columns, and every internal link resolves to a docs page or an app route.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { findDocBySlug } from '@/lib/docs/registry';

const src = fs.readFileSync('components/landing/site/Chrome.tsx', 'utf8');
const block = (name: string) => src.slice(src.indexOf(name), src.indexOf('];', src.indexOf(name)));
const hrefs = (s: string) => [...s.matchAll(/href: '([^']+)'/g)].map((m) => m[1]);

describe('footer', () => {
  it('Trust lists the evidence pages, in order', () => {
    const trust = block("title: 'Trust'");
    expect(hrefs(trust.slice(0, trust.indexOf(']')))).toEqual(['/security', '/trust', '/docs/audits', '/docs/bn254', '/docs/post-quantum', '/docs/zkpassport', '/docs/bug-bounty']);
  });
  it('risk disclosure and content policy sit in the legal row', () => {
    expect(hrefs(block('const LEGAL'))).toEqual(['/docs/legal-notice', '/docs/privacy', '/docs/terms', '/docs/cookies', '/docs/disclaimer', '/docs/content-policy']);
  });
  it('five columns, no sixth', () => {
    expect(block('const COLUMNS').match(/\{ title: '/g)).toHaveLength(5);
  });
  it('every /docs link is a real docs page', () => {
    for (const h of hrefs(src).filter((x) => x.startsWith('/docs/'))) expect(findDocBySlug(h.slice('/docs/'.length)), h).toBeTruthy();
  });
});
