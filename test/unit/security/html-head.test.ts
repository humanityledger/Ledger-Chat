/** The head of somebody else's page (lib/security/htmlHead.ts): what a preview needs, in a time that only grows with its length. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readHtmlHead } from '@/lib/security/htmlHead';

const metas = (html: string) => Object.fromEntries(readHtmlHead(html).meta);

describe('what a preview needs', () => {
  it('reads the tags as pages write them', () => {
    const h = readHtmlHead(`<!doctype html><html><head><title data-x="1">A page
      with a title</title>
      <meta charset=utf-8><meta property="og:title" content="It's a title">
      <META CONTENT='The "best" one' NAME='description'/>
      <meta content=plain name=twitter:site>
      <meta property="og:image" content="/a.png?x=1&amp;y=>2" />
      <link rel="stylesheet" href="/s.css"><link href='/f.ico' rel="shortcut icon"></head>`);
    expect(h.title).toBe('A page\n      with a title');
    expect(Object.fromEntries(h.meta)).toEqual({ 'og:title': "It's a title", description: 'The "best" one', 'twitter:site': 'plain', 'og:image': '/a.png?x=1&amp;y=>2' });
    expect(h.icon).toBe('/f.ico');
  });
  it('the first of each name counts, and a tag without a name or a value is nothing', () => {
    expect(metas('<meta name=a content=1><meta name=a content=2><meta content=3><meta name=b><metal name=c content=4>')).toEqual({ a: '1' });
  });
  it('a tag that never ends hides nothing of ours and is not read', () => {
    expect(metas(`<meta name="a" content="${'x'.repeat(20_000)}<meta name=b content=1>`)).toEqual({ b: '1' });
    expect(metas('<meta name="a" content="1')).toEqual({});
    expect(readHtmlHead('<title>no end').title).toBeUndefined();
  });
  it.each([
    ['a loose quote inside', '<meta name="description" content="Monitor 27" curved">'], ['an apostrophe inside', "<meta name=\"x\" content='Don't miss it'>"],
    ['two quotes at the end', '<link rel=stylesheet href="/a.css"">'], ['a script that names a tag', '<script>if (a.indexOf("<meta") > 0) b = "x"</script>'],
    ['many links before', '<link rel="alternate" href="/x">'.repeat(900)], ['a long description', `<meta name="description" content="${'word '.repeat(2_000)}">`],
  ])('%s does not hide what comes after', (_n, before) => {
    expect(metas(`${before}<meta property="og:title" content="T"><meta property="og:image" content="/i.png">${before}`)).toMatchObject({ 'og:title': 'T', 'og:image': '/i.png' });
  });
  it('a value that is not closed takes the next tag with it, as in a browser, and no more', () => {
    expect(metas('<meta name="x" content="abc><meta name="a" content="1"><meta name="b" content="2">')).toMatchObject({ b: '2' });
  });
  it('a tag with both a property and a name counts for both', () => {
    expect(metas('<meta property="article:section" name="description" content="D"><meta property="" name="author" content="A">')).toEqual({ 'article:section': 'D', description: 'D', author: 'A' });
  });
  it('never throws, whatever the text', () => {
    const piece = fc.oneof(fc.constantFrom('<meta ', '<link ', '<title', '>', '"', "'", '=', '/', ' ', '\n', '<', 'content', 'property', 'name', 'rel', 'icon', '</title>'), fc.string({ maxLength: 6 }));
    fc.assert(fc.property(fc.array(piece, { maxLength: 60 }), (parts) => { readHtmlHead(parts.join('')); }), { numRuns: 1_000 });
  });
});

describe('its time grows with the length, not faster', () => {
  const MAX = 300 * 1024;
  const fill = (s: string, n = MAX) => s.repeat(Math.ceil(n / s.length)).slice(0, n);
  const pages: [string, (n: number) => string][] = [
    ['spaces after a tag name', (n) => `<meta${fill(' ', n)}`], ['tags that never end', (n) => fill('<meta ', n)], ['tags with an open quote', (n) => fill('<meta a="', n)],
    ['whole tags without a name', (n) => fill('<meta x=y>', n)], ['titles', (n) => fill('<title>', n)], ['links', (n) => fill('<link rel=a ', n)],
    ['equal signs', (n) => fill('<meta ====', n)], ['angles', (n) => fill('<', n)], ['one long word', (n) => `<meta ${fill('a', n)}`],
    ['values that open and do not close', (n) => fill('<meta a="><meta b=\'>', n)], ['one open value and many ends', (n) => `<meta a="${fill('>', n)}`],
    ['names and contents that nearly match', (n) => fill('<meta property="og:title" conten=', n)],
  ];
  it.each(pages)('%s', (_name, page) => {
    const html = page(MAX);
    let best = Infinity;
    for (let i = 0; i < 3; i++) { const t = performance.now(); readHtmlHead(html); best = Math.min(best, performance.now() - t); }
    expect(best).toBeLessThan(100);
  });
});
