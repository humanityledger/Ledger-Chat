/**
 * Articles in a chat (lib/chat/article.ts, components/chat/article/*), 29 Nov 2026.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ARTICLE_PREFIX, encodeArticle, newBlock, parseArticle, parseInline, readingMinutes, safeHref, stripInline, wordCount, type Article,
} from '@/lib/chat/article';

const sample = (): Article => ({
  v: 1,
  title: 'Notes on **rollups**',
  subtitle: 'A short read',
  blocks: [
    { id: 'p1', type: 'paragraph', text: 'Fees fall when $n$ grows. See [the docs](https://docs.aztec.network).' },
    { id: 'h1', type: 'heading', level: 2, text: 'Costs' },
    { id: 't1', type: 'table', header: true, rows: [['Item', 'Cost'], ['Proof', '0.2']] },
    { id: 'm1', type: 'math', tex: '\\frac{a}{b}' },
    { id: 'c1', type: 'columns', cols: ['Left', 'Right'] },
    newBlock('paragraph'),
  ],
});

describe('article messages', () => {
  it('round-trips through one message and drops empty blocks', () => {
    const msg = encodeArticle(sample());
    expect(msg.startsWith(ARTICLE_PREFIX)).toBe(true);
    const back = parseArticle(msg)!;
    expect(back.title).toBe('Notes on **rollups**');
    expect(back.blocks.map((b) => b.type)).toEqual(['paragraph', 'heading', 'table', 'math', 'columns']);
  });

  it('refuses what it cannot trust: unknown blocks, other versions, broken JSON', () => {
    const msg = ARTICLE_PREFIX + JSON.stringify({ v: 1, title: 'x', blocks: [{ type: 'script', text: 'alert(1)' }, { type: 'paragraph', text: 'ok' }] });
    expect(parseArticle(msg)!.blocks.map((b) => b.type)).toEqual(['paragraph']);
    expect(parseArticle(ARTICLE_PREFIX + '{"v":2,"title":"x","blocks":[]}')).toBeNull();
    expect(parseArticle(ARTICLE_PREFIX + '{nope')).toBeNull();
  });

  it('pads ragged tables so every row has the same width', () => {
    const msg = ARTICLE_PREFIX + JSON.stringify({ v: 1, title: 't', blocks: [{ type: 'table', rows: [['a', 'b', 'c'], ['1']] }] });
    const t = parseArticle(msg)!.blocks[0];
    expect(t.type === 'table' && t.rows[1]).toEqual(['1', '', '']);
  });

  it('keeps only https, http and mailto links', () => {
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('data:text/html,hi')).toBeNull();
    expect(safeHref('https://ledgerchat.org')).toBe('https://ledgerchat.org/');
    expect(safeHref('mailto:hi@ledgerchat.org')).toBe('mailto:hi@ledgerchat.org');
    const nodes = parseInline('[bad](javascript:alert(1))');
    expect(nodes.every((n) => n.k === 'text')).toBe(true);
  });

  it('parses the inline marks and leaves snake_case alone', () => {
    const kinds = parseInline('**b** *i* ++u++ ~~s~~ ==m== `c` ^2^ $x$').filter((n) => n.k !== 'text').map((n) => n.k);
    expect(kinds).toEqual(['b', 'i', 'u', 's', 'mark', 'code', 'sup', 'math']);
    expect(stripInline('my_var_name')).toBe('my_var_name');
  });

  it('counts words and reading time', () => {
    expect(wordCount(sample())).toBeGreaterThan(10);
    expect(readingMinutes(sample())).toBe(1);
  });

  it('is wired into chats, communities and the chat list', () => {
    const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toContain("{ id: 'article', group: 'Share'");
    // Articles open from the attach menu; "/article" left the short "/" list on 2 Dec 2026 (lib/chat/composerCommands.ts).
    expect(chat).toContain("content.includes('__ARTICLE__::')");
    expect(readFileSync('components/chat/MessageBubble.tsx', 'utf8')).toContain('<ArticleBubble content={content} isMe={isMe} />');
    // `c as unknown`: the guard's false branch would otherwise narrow c to never (PR #354).
    expect(readFileSync('components/communities/PostBody.tsx', 'utf8')).toContain('isArticleMessage(c as unknown)');
    expect(readFileSync('components/communities/CommunityReader.tsx', 'utf8')).toContain('setArticleOpen(true)');
    // KaTeX runs with trust off, so a formula can never make a link or add classes.
    expect(readFileSync('components/chat/article/ArticleView.tsx', 'utf8')).toContain('trust: false');
  });
});
