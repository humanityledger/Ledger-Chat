/**
 * Design 048 (22 Dec 2026): What's new inside the app, Settings › About › What's new
 * (ficha docs/plan/fichas/048-novedades.md). The newest releases of the public changelog, the
 * kind of each change as an icon and a word, a link to the whole changelog.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { KIND_LABEL, RELEASES, releaseBlocks, type Release } from '@/lib/docs/pages/changelog';
import { changeLine, parseWhatsNew, safeHref, segments, splitChangeLine, whatsNew, WHATS_NEW_RELEASES } from '@/lib/docs/whats-new';
import { translatorFrom } from '@/lib/docs/i18n';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const panel = read('components/chat/settings/WhatsNewPanel.tsx');
const about = read('components/chat/settings/AboutPanel.tsx');
const route = read('app/api/docs/whats-new/route.ts');
const dict = (l: string) => JSON.parse(read(`lib/i18n/docs/${l}.json`)) as Record<string, string>;

describe('What\'s new (048): the data', () => {
  it('takes the newest releases of the changelog, in its order', () => {
    const list = whatsNew();
    expect(list).toHaveLength(Math.min(WHATS_NEW_RELEASES, RELEASES.length));
    expect(list.map((r) => r.id)).toEqual(RELEASES.filter((r) => r.changes.length).slice(0, WHATS_NEW_RELEASES).map((r) => r.id));
    expect(list[0].changes[0]).toEqual({ kind: RELEASES[0].changes[0].kind, label: KIND_LABEL[RELEASES[0].changes[0].kind], text: RELEASES[0].changes[0].text });
  });

  it('composes exactly the lines /docs/changelog shows, so the dictionaries find them', () => {
    const blocks = releaseBlocks(RELEASES.slice(0, WHATS_NEW_RELEASES));
    const items = blocks.flatMap((b) => (b.t === 'ul' ? b.items : []));
    const mine = RELEASES.slice(0, WHATS_NEW_RELEASES).flatMap((r) => r.changes.map((c) => changeLine(c.kind, c.text)));
    expect(mine).toEqual(items);
  });

  it('comes out in each language with the real documentation dictionaries', () => {
    for (const l of ['es', 'ru', 'de', 'zh']) {
      const tr = translatorFrom(dict(l));
      const list = whatsNew(tr);
      for (const [i, r] of list.entries()) {
        const src = RELEASES.filter((x) => x.changes.length)[i];
        expect(r.title, `${l} ${r.id} title`).not.toBe(src.title);
        for (const [j, c] of r.changes.entries()) {
          expect(c.text, `${l} ${r.id} #${j}`).not.toBe(src.changes[j].text);
          expect(c.label, `${l} ${r.id} #${j} label`).not.toMatch(/\*/);
        }
      }
    }
    expect(whatsNew(translatorFrom(dict('es'))).flatMap((r) => r.changes.map((c) => c.label))).toContain('Nuevo');
  });

  it('keeps the English kind word when a line has no translation or no bold prefix', () => {
    expect(splitChangeLine('**新增。** 文本', 'new')).toEqual({ label: '新增', text: '文本' });
    expect(splitChangeLine('**Corregido.** Algo', 'fixed')).toEqual({ label: 'Corregido', text: 'Algo' });
    expect(splitChangeLine('Sin prefijo', 'security')).toEqual({ label: 'Security', text: 'Sin prefijo' });
    const unknown = whatsNew((s) => (s.startsWith('**') ? 'Texto suelto' : s));
    expect(unknown[0].changes[0].label).toBe(KIND_LABEL[RELEASES[0].changes[0].kind]);
  });

  it('leaves out a release with no change and never shows more than asked', () => {
    const rel: Release[] = [
      { id: 'a', title: 'A', changes: [] },
      { id: 'b', title: 'B', note: 'N', changes: [{ kind: 'fixed', text: 'x' }] },
      { id: 'c', title: 'C', changes: [{ kind: 'new', text: 'y' }] },
    ];
    expect(whatsNew(undefined, rel, 1)).toEqual([{ id: 'b', title: 'B', note: 'N', changes: [{ kind: 'fixed', label: 'Fixed', text: 'x' }] }]);
    expect(whatsNew(undefined, rel, 0)).toEqual([]);
    expect(whatsNew(undefined, rel, -1)).toEqual([]);
  });
});

describe('What\'s new (048): links inside a change', () => {
  it('links only paths of this site and https', () => {
    expect(segments('A game at [ledgerchat.org/play](/play): your agent.')).toEqual([
      { text: 'A game at ' }, { text: 'ledgerchat.org/play', href: '/play' }, { text: ': your agent.' },
    ]);
    expect(safeHref('https://github.com/humanityledger/Ledger-Chat')).toBe('https://github.com/humanityledger/Ledger-Chat');
    for (const bad of ['javascript:alert(1)', 'http://example.com', '//evil.example', 'data:text/html,x', 'mailto:a@b.c']) expect(safeHref(bad)).toBeNull();
    expect(segments('[x](javascript:alert(1))')[0]).toEqual({ text: 'x' });
    expect(segments('plain')).toEqual([{ text: 'plain' }]);
  });
});

describe('What\'s new (048): what the panel accepts from the server', () => {
  const ok = { releases: [{ id: '2026-12-22', title: '22 de diciembre de 2026', changes: [{ kind: 'new', label: 'Nuevo', text: 'Algo' }] }] };
  it('takes a well-formed answer', () => {
    expect(parseWhatsNew(ok)).toEqual(ok.releases);
  });
  it('drops anything else, so the panel shows English', () => {
    expect(parseWhatsNew(null)).toBeNull();
    expect(parseWhatsNew({})).toBeNull();
    expect(parseWhatsNew({ releases: 'x' })).toBeNull();
    expect(parseWhatsNew({ releases: [{ ...ok.releases[0], changes: [{ kind: 'promo', label: 'x', text: 'y' }] }] })).toBeNull();
    expect(parseWhatsNew({ releases: [{ ...ok.releases[0], changes: [{ kind: 'new', label: 'x', text: 'y'.repeat(2001) }] }] })).toBeNull();
    expect(parseWhatsNew({ releases: [{ ...ok.releases[0], note: 5 }] })).toBeNull();
    expect(parseWhatsNew({ releases: Array.from({ length: 21 }, () => ok.releases[0]) })).toBeNull();
  });
});

describe('What\'s new (048): the route', () => {
  it('needs a session, limits by wallet and IP, and trusts no address header', () => {
    expect(route).toContain('await requireWallet(req)');
    expect(route).toContain('getClientIP(req)');
    expect(route).toContain("checkRateLimit(`${auth.walletAddress}:${getClientIP(req)}`, { max: 30, windowSec: 60, prefix: 'rl:whats-new' })");
    expect(route).not.toMatch(/x-forwarded-for|x-wallet-address|x-web3-address/i);
  });
  it('accepts only a supported language and stores nothing', () => {
    expect(route).toContain("normalizeLocale(req.nextUrl.searchParams.get('locale')) ?? 'en'");
    expect(route).toContain('docsTranslatorFor(locale)');
    expect(route).not.toMatch(/prisma|redis\.set|cookies\(\)\.set/);
    expect(route).toContain("'Cache-Control': 'private, max-age=300'");
  });
});

describe('What\'s new (048): the screen', () => {
  it('is a row of About that opens in the same panel', () => {
    expect(about).toContain("title={t(\"What's new\")}");
    expect(about).toContain('onClick={() => setWhatsNew(true)}');
    expect(about).toContain('<WhatsNewPanel onBack={() => setWhatsNew(false)} />');
  });
  it('loads the changelog only when opened, and asks the server only for another language', () => {
    expect(panel).toContain("await import('@/lib/docs/whats-new')");
    expect(panel).toContain("if (locale === 'en')");
    expect(panel).toContain('/api/docs/whats-new?locale=');
    expect(panel).toContain('mod.parseWhatsNew(');
  });
  it('resolves loading, error, empty and the English fallback, all through t()', () => {
    expect(panel).toContain("<Skeleton label={t('Loading…')} />");
    expect(panel).toContain(`t("What's new could not be loaded. The whole changelog is on the website.")`);
    expect(panel).toContain("t('Nothing new yet.')");
    expect(panel).toContain("t('Shown in English: the translation could not be loaded.')");
    expect(panel).toContain("t('See the whole changelog')");
    expect(panel).toContain("t('Back to About Ledger Chat')");
  });
  it('shows each kind as an icon and a word, and nothing moves on its own or hides behind hover', () => {
    expect(panel).toMatch(/const Icon = KIND_ICON\[c\.kind\]/);
    expect(panel).toContain('{c.label}');
    expect(panel).not.toMatch(/animate-|animation|onMouseEnter|group-hover|hover:|#25D366|#2754D6/);
    expect(panel).toMatch(/className="ld-icon-btn"/);
    expect(panel).toMatch(/minHeight: 44/);
  });
  it('opens the whole changelog on the site', () => {
    expect(panel).toContain("WHATS_NEW_HREF = '/docs/changelog'");
    expect(panel).toContain('href={WHATS_NEW_HREF}');
  });
});
