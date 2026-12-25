/**
 * The help as production builds it (NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on). Until 25 Dec 2026 docs-coverage.test.ts read the
 * pages with the switch off only, so nobody saw that the quick start still asked for a passport that the sign-in page has not
 * asked for since 18 December, nor would have seen a text of that build without its translation.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';

let texts: Record<string, string[]> = {};
beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT', 'on'); vi.stubEnv('NEXT_PUBLIC_HUMAN_GATE', '1');
  vi.resetModules();
  const { NAV } = await import('@/lib/docs/registry');
  const { docTexts } = await import('@/lib/docs/i18n');
  for (const g of NAV) for (const p of g.pages) texts[p.slug] = docTexts(p, g.title).filter((s) => s && /\p{L}/u.test(s)).map((s) => s.trim());
});
afterAll(() => { vi.unstubAllEnvs(); vi.resetModules(); texts = {}; });

describe('the documentation while people chat without a document', () => {
  it.each(['es', 'ru', 'de', 'zh'])('%s: every text has a translation', (l) => {
    const dict: Record<string, string> = JSON.parse(fs.readFileSync(`lib/i18n/docs/${l}.json`, 'utf8'));
    const missing = [...new Set(Object.values(texts).flat())].filter((k) => !(k in dict));
    expect(missing, missing.slice(0, 15).join('\n')).toEqual([]);
  });
  it('the quick start and the guide open an account without asking for a document', () => {
    const quick = texts.quickstart.join('\n'), guide = texts.guide.join('\n');
    expect(quick).toContain('No identity document.');
    expect(quick).not.toMatch(/shows a code for ZKPassport|verify with ZKPassport on it|with your passport, national ID card or residence permit added/);
    expect(guide).not.toMatch(/Scan the code on the page with the ZKPassport app/);
  });
  it('no page says that every account is verified, or that the chat waits for a document', () => {
    // The changelog and dated notes tell what was true on their day; the legal pages are changed only with counsel.
    const now = Object.entries(texts).filter(([slug]) => !['changelog', 'privacy', 'terms', 'legal-notice'].includes(slug));
    const wrong = now.flatMap(([slug, t]) => t.filter((s) => /every account (passes|belongs)|each account belongs to one|sent to verification before any page|Only an account verified with ZKPassport can link|and still verify with ZKPassport|account belongs to one verified person|held by one verified person|together with ZKPassport is what admits/i.test(s)).map((s) => `${slug}: ${s.slice(0, 90)}`));
    expect(wrong).toEqual([]);
  });
});
