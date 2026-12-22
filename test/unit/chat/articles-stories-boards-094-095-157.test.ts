/**
 * Designs 094 (article editor), 095 (reading an article) and 157 (stories on a computer), wave 39.
 * Only what the code does: the editor says who can read the article and drops "encrypted" for a channel
 * that still posts through our server; "Save draft" writes the draft at once; the reader has one h1 with
 * the reading time under it; a story on a computer sits in a 420 px frame with visible previous/next buttons.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArticleBody, TeX } from '@/components/chat/article/ArticleView';
import type { Article } from '@/lib/chat/article';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}|\/\/.*$/gm, '');
const dicts = ['es', 'de', 'ru', 'zh'].map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>] as const);

const editor = code('components/chat/article/ArticleEditor.tsx');
const reader = code('components/chat/article/ArticleReader.tsx');
const css = read('components/chat/status/StoryViewer.module.css');
const viewer = code('components/chat/status/StoryViewer.tsx');

const NOTE = 'The article is end-to-end encrypted, like a message. Only the members of the chat or community where you publish it can read it.';
const PUBLIC = 'People in this community can read what you write here. It is not a private conversation.';

describe('article editor (094)', () => {
  it('has the screen title as its only h1; the preview shows the article title as h2', () => {
    expect((editor.match(/<h1\b/g) || []).length).toBe(1);
    expect(editor).toContain("<h1 className=\"ld-title truncate\">{t('Write an article')}</h1>");
    expect(editor).toContain('<h2 className="ld-display">{doc.title}</h2>');
  });

  it('says who can read it, and never says "encrypted" for a channel that posts through our server', () => {
    expect(editor).toContain('data-testid="article-privacy-note"');
    expect(editor).toMatch(new RegExp(`encrypted\\s*\\?\\s*t\\('${NOTE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'\\)\\s*:\\s*whoReads \\?\\? t\\('${PUBLIC.replace(/[.]/g, '\\.')}'\\)`));
    expect(editor).toMatch(/encrypted\s*\?\s*t\('\{w\} words · \{n\} min read · encrypted end to end'[\s\S]{0,80}?\}\)\s*:\s*t\('\{w\} words · \{n\} min read'/);
    // A chat is always an encrypted message; a community channel only when it is an MLS group.
    expect(editor).toMatch(/encrypted = true/);
    expect(read('components/communities/CommunityReader.tsx')).toContain('encrypted={!!mlsGroup}');
    const chatMount = read('components/terminal/LedgerChatV2.tsx').split('<ArticleEditor')[1]?.split('/>')[0] ?? '';
    expect(chatMount).not.toContain('encrypted=');
  });

  it('"Save draft" and the cross write the draft now, not after the pause, then close', () => {
    expect(editor).toMatch(/const saveDraft = useCallback\(\(\) => \{[\s\S]{0,200}localStorage\.setItem\(DRAFT\(draftKey\), JSON\.stringify\(doc\)\)/);
    expect(editor).toMatch(/const discard = useCallback\(\(\) => \{\s*saveDraft\(\);\s*onClose\(\);/);
    expect(editor).toMatch(/onClick=\{discard\} disabled=\{empty\} aria-label=\{t\('Save draft'\)\}/);
    // Sending still clears the draft only after the message went out.
    expect(editor).toMatch(/if \(ok === false\) \{[^}]*return; \}\s*try \{ localStorage\.removeItem\(DRAFT\(draftKey\)\)/);
  });

  it('nothing appears only under the mouse: block tools and the add button are always there', () => {
    expect(editor).not.toMatch(/sm:opacity-0|group-hover:opacity-100/);
  });

  it('states and errors carry an icon and a word, with the norm\'s pieces', () => {
    expect(editor).toMatch(/<AlertTriangle size=\{14\} aria-hidden="true" \/>\{t\('Too long to send in one message: shorten it'\)\}/);
    expect(editor).toMatch(/role="alert"[\s\S]{0,300}<AlertTriangle size=\{16\}[\s\S]{0,80}\{error\}/);
    expect(editor).toContain('className="ld-icon-btn"');
    expect(editor).toContain('className="ld-btn ld-btn--primary"');
    expect(editor).toContain('className="ld-note mx-auto max-w-[720px] mt-3"');
  });
});

describe('reading an article (095)', () => {
  it('one h1, then the reading time as the meta line, within 720 px', () => {
    expect((reader.match(/<h1\b/g) || []).length).toBe(1);
    expect(reader).toContain('<h1 className="ld-display">');
    expect(reader).toMatch(/<div className="mx-auto max-w-\[720px\]">\s*\{article\.title \? <h1/);
    expect(reader).toMatch(/data-testid="article-meta"[\s\S]{0,300}\{t\('\{n\} min read · \{w\} words'/);
    expect(reader).not.toMatch(/font-bold/);
  });

  it('body text is 17 px in the reader and stays 16.5 px in the editor preview', () => {
    const a: Article = { v: 1, title: 'T', subtitle: '', blocks: [{ id: 'p', type: 'paragraph', text: 'Hola' }] };
    expect(renderToStaticMarkup(React.createElement(ArticleBody, { article: a, reading: true }))).toContain('text-[17px]');
    expect(renderToStaticMarkup(React.createElement(ArticleBody, { article: a }))).toContain('text-[16.5px]');
  });

  it('a formula with an error says so through t(), for the eye and the screen reader', () => {
    const html = renderToStaticMarkup(React.createElement(TeX, { tex: '\\frac{' }));
    expect(html).toContain('title="Formula with an error"');
    expect(html).toContain('aria-label="Formula with an error: \\frac{"');
  });

  it('does not offer what the reader cannot do (comment in the topic, share from here)', () => {
    expect(reader).not.toMatch(/t\('(Comment|Share)/);
  });
});

describe('stories on a computer (157)', () => {
  // Read from the source: rendering StoryViewer pulls in avatar glyphs that the repo's JSX setup
  // (classic runtime in CI) cannot render without a React import of their own.
  it('has a title for screen readers and the previous/next buttons, the first one off on the first story', () => {
    expect((viewer.match(/<h1\b/g) || []).length).toBe(1);
    expect(viewer).toContain("<h1 className={s.srOnly}>{t('Status from {name}', { name: authorName })}</h1>");
    expect(viewer).toMatch(/className=\{`\$\{s\.deskNav\} \$\{s\.deskPrev\}`\} onClick=\{prev\} disabled=\{index === 0\}[^>]*data-testid="story-desk-prev"/);
    expect(viewer).toMatch(/className=\{`\$\{s\.deskNav\} \$\{s\.deskNext\}`\} onClick=\{next\} aria-label=\{t\('Next status'\)\} data-testid="story-desk-next"/);
    // Everything the phone had stays inside the frame: bars, header, stage, reply and the viewers sheet.
    const frame = viewer.slice(viewer.indexOf('<div className={s.frame}>'));
    for (const piece of ['className={s.bars}', 'className={s.head}', 'className={s.stage}', 'className={s.foot}', 'className={s.viewers}']) expect(frame).toContain(piece);
    // The reply still goes to the private chat (147); replying to the story itself is 151, a new function.
    expect(viewer).toContain("t('Reply in chat')");
  });

  it('the frame is 420 px on a computer and the buttons show only there', () => {
    expect(css).toMatch(/\.deskNav \{ display: none; \}/);
    const desk = css.slice(css.indexOf('@media (min-width: 1024px)'));
    expect(desk).toMatch(/\.frame \{[^}]*width: 420px;[^}]*height: min\(760px, calc\(100dvh - 48px\)\);/);
    expect(desk).toMatch(/\.deskNav \{[^}]*width: 44px;[^}]*height: 44px;/);
    expect(desk).toMatch(/\.deskPrev \{ left: 32px; \}/);
  });

  it('no gradient, no blue accent and nothing that moves in the new rules', () => {
    expect(css).not.toMatch(/radial-gradient|linear-gradient|#2754d6/i);
    expect(css.slice(css.indexOf('Design 157'))).not.toMatch(/animation|transition|@keyframes/);
    expect(css).not.toMatch(/font-weight: 6[1-9]0/);
    expect(viewer).toContain("onClick={prev} disabled={index === 0} aria-label={t('Previous status')}");
  });
});

describe('texts (094, 095, 157)', () => {
  it('every new sentence is in es, de, ru and zh', () => {
    for (const [l, d] of dicts) {
      for (const k of ['Save draft', 'Formula with an error', '{w} words · {n} min read', NOTE, PUBLIC, 'Status from {name}', 'Previous status', 'Next status']) {
        expect(d[k], `${l}: ${k}`).toBeTruthy();
      }
    }
  });
});
