/**
 * Design 288 (23 Dec 2026): help articles inside the app, Settings › Help articles
 * (ficha docs/plan/fichas/288-articulos-de-ayuda.md). Each step names only what the app has, by
 * the name it shows; the answer to «Was this helpful?» is neither sent nor kept.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HELP_ARTICLES, SUPPORT_HREF, helpArticle, helpArticleStrings } from '@/lib/help/articles';
import { HelpArticleView, HelpArticlesView } from '@/components/chat/settings/HelpArticlesPanel';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const panel = read('components/chat/settings/HelpArticlesPanel.tsx');
const settings = read('components/chat/LedgerSettingsFull.tsx');
const dict = (l: string) => JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>;

describe('Help articles (288): the data', () => {
  it('ids are unique and each article has 3 to 6 short steps', () => {
    const ids = HELP_ARTICLES.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(HELP_ARTICLES.length).toBeGreaterThanOrEqual(2);
    for (const a of HELP_ARTICLES) {
      expect(a.steps.length).toBeGreaterThanOrEqual(3);
      expect(a.steps.length).toBeLessThanOrEqual(6);
      for (const s of a.steps) expect(s.length).toBeLessThanOrEqual(240);
    }
  });

  it('the last step of every article leads to Support and reports, which is /support', () => {
    for (const a of HELP_ARTICLES) expect(a.steps[a.steps.length - 1]).toMatch(/Support and reports/);
    expect(SUPPORT_HREF).toBe('/support');
    expect(fs.existsSync('app/support/page.tsx')).toBe(true);
  });

  it('helpArticle finds by id and refuses anything else', () => {
    expect(helpArticle('messages-not-arriving')?.title).toBe('Messages from someone do not arrive');
    expect(helpArticle('nope')).toBeNull();
    expect(helpArticle('')).toBeNull();
    expect(helpArticle(null)).toBeNull();
    expect(helpArticle(undefined)).toBeNull();
  });

  it('no step promises the diagnostics of 282, which is not built', () => {
    for (const s of helpArticleStrings()) expect(s).not.toMatch(/diagnos/i);
  });

  it('every name a step uses is the name the app shows', () => {
    const v2 = read('components/terminal/LedgerChatV2.tsx');
    const requests = read('components/chat/ContactRequestsPanel.tsx');
    const contact = read('components/chat/ContactInfoPanel.tsx');
    const push = read('lib/push/pushStatus.ts');
    // The offline bar.
    expect(v2).toContain('{tr("You are offline. Messages will be sent when you reconnect.")}');
    // Blocked messages are dropped; a muted chat only loses its alert.
    expect(v2).toMatch(/blockedPeersRef\.current\.has\(bgPeerLower\)\)\s*\{\s*continue;/);
    expect(settings).toContain('label={tr("Blocked addresses")}');
    expect(settings).toContain("activeTab === 'privacy'");
    // The privacy shield's tab of contact requests.
    expect(requests).toContain("t('Filtered')");
    expect(read('components/chat/list/ChatListHeader.tsx')).toContain('tr("Contact requests")');
    // The safety number, from the contact's info.
    expect(contact).toContain('label={tr("Verify encryption")}');
    // Notifications.
    for (const label of ['Message notifications', 'Do not disturb', 'Muted chats']) expect(settings).toContain(`label={tr("${label}")}`);
    expect(settings).toContain('{tr("This device")}');
    expect(push).toContain("word: 'Receives alerts'");
    expect(push).toContain("word: 'Blocked'");
    expect(settings).toContain('tr("On iPhone and iPad, alerts arrive with Ledger Chat closed only after you add it to the Home Screen.")');
    // Support and reports.
    expect(settings).toContain("label: 'Support and reports'");
  });

  it('every title, step and panel text is in es, de, ru and zh', () => {
    const panelKeys = [...panel.matchAll(/\bt\('([^']+)'\)/g)].map((m) => m[1]);
    const keys = [...helpArticleStrings(), ...panelKeys, 'Help articles', 'What to do when messages or alerts do not arrive'];
    expect(panelKeys.length).toBeGreaterThanOrEqual(8);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = dict(l);
      const missing = keys.filter((k) => typeof d[k] !== 'string' || !d[k].trim());
      expect(missing, l).toEqual([]);
    }
  });
});

describe('Help articles (288): the screen', () => {
  const article = HELP_ARTICLES[0];

  it('an article: one h2, numbered steps, Yes and No, the note that nothing is sent', () => {
    const html = renderToStaticMarkup(React.createElement(HelpArticleView, { article, onBack: () => undefined }));
    expect(html.match(/<h2/g)).toHaveLength(1);
    expect(html).toContain('<ol');
    expect(html.match(/<li/g)).toHaveLength(article.steps.length);
    expect(html).toContain('Was this helpful?');
    expect(html).toMatch(/aria-pressed="false"[^>]*>.*?Yes/);
    expect(html).toContain('Your answer is not sent anywhere.');
    expect(html).not.toContain('data-testid="help-article-support"');
  });

  it('No opens the way to Support and reports; Yes says thanks and nothing else', () => {
    const no = renderToStaticMarkup(React.createElement(HelpArticleView, { article, onBack: () => undefined, initialAnswer: 'no' }));
    expect(no).toContain(`href="${SUPPORT_HREF}"`);
    expect(no).toContain('Write to us from Support and reports and tell us what you tried.');
    const yes = renderToStaticMarkup(React.createElement(HelpArticleView, { article, onBack: () => undefined, initialAnswer: 'yes' }));
    expect(yes).toContain('Glad it helped.');
    expect(yes).not.toContain(`href="${SUPPORT_HREF}"`);
  });

  it('the list: one row per article, and the empty state', () => {
    const list = renderToStaticMarkup(React.createElement(HelpArticlesView, { onOpen: () => undefined }));
    for (const a of HELP_ARTICLES) expect(list).toContain(`data-help-article="${a.id}"`);
    const empty = renderToStaticMarkup(React.createElement(HelpArticlesView, { articles: [], onOpen: () => undefined }));
    expect(empty).toContain('No articles yet.');
  });

  it('nothing is requested or kept, nothing depends on hover, nothing loops', () => {
    expect(panel).not.toMatch(/\bfetch\(|localStorage|sessionStorage|navigator\.sendBeacon/);
    expect(panel).not.toMatch(/group-hover|onMouseEnter|:hover|animate-|repeat:\s*Infinity/);
    expect(panel).not.toMatch(/#25D366|#2754D6/i);
    expect(panel).toMatch(/minHeight: 44/);
    expect(read('lib/help/articles.ts')).not.toMatch(/\bfetch\(/);
  });

  it('Settings has the row (a section, not a link) and draws the panel', () => {
    expect(settings).toMatch(/\{ id: 'guides', label: 'Help articles', sublabel: 'What to do when messages or alerts do not arrive', glyph: 'guides' as SettingsGlyphName \}/);
    expect(settings).toContain("{activeTab === 'guides' && <HelpArticlesPanel />}");
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toContain("'guides'");
    expect(shots).toContain('harness-settings-help-article-390x844.png');
    // Every section that opens inside Settings has its picture, and nothing that is only a link is looked for: "help" became one, and
    // the run waited for it for ten seconds and took no picture, for days (25 Dec 2026).
    const list = settings.slice(settings.indexOf('const SETTINGS_SECTIONS'), settings.indexOf('/** The sections this edition has'));
    const inside = [...list.matchAll(/\{ id: '([a-z]+)'[^\n]*/g)].filter((m) => !m[0].includes('href:')).map((m) => m[1]).sort();
    const taken = [...shots.match(/const SETTINGS_SECTIONS = \[([^\]]*)\]/)![1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]).sort();
    expect(inside.length).toBeGreaterThan(9); expect(taken).toEqual(inside);
  });
});
