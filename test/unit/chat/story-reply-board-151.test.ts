/**
 * Design 151 (23 Dec 2026): reply to a story with the story quoted. Ficha
 * docs/plan/fichas/151-respuesta-a-una-historia.md. The reply is a normal message of the private
 * chat, in the quoted-reply wrapper of design 080, quoting `story-<kind>-<id>` and at most 80
 * characters of a text story; no picture of the story travels and nothing new reaches our server.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  isStoryReplyId, parseStoryReplyId, storyQuoteKind, storyQuoteOwner, storyQuoteSnippet,
  storyReplyContext, storyReplyId, STORY_REPLY_PREFIX,
} from '@/lib/chat/story-reply';
import { parentOf, threadIndex, threadLinkOf } from '@/lib/chat/reply-thread';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const lib = read('lib/chat/story-reply.ts');
const quote = read('components/chat/status/StoryQuote.tsx');
const viewer = read('components/chat/status/StoryViewer.tsx');
const tab = read('components/chat/LedgerUpdatesTab.tsx');
const bubble = read('components/chat/MessageBubble.tsx');
const chat = read('components/terminal/LedgerChatV2.tsx');
const harness = read('components/chat/e2e/ChatListHarness.tsx');
const fixtures = read('components/chat/e2e/chatFixtures.ts');
const shots = read('scripts/ui/screenshots.mjs');
const map = read('docs/design/INTEGRATION_MAP.md');

const ID = 'clx9r2k8a0001qz8x3h7d2f4b';
const textStory = { id: ID, mediaType: 'text', contentUrl: 'Primer día en la obra nueva' };

/** The wrapper exactly as LedgerChatV2 builds it from `replyingTo` (send and voice note paths). */
const wrap = (ctx: { id: string; content: string }, body: string) => {
  const snippet = (ctx.content || '').replace(/__/g, '').slice(0, 80);
  return `__REPLY__${ctx.id}__SNIPPET__${snippet}__::${body}`;
};

/** The same steps MessageBubble takes to read a quoted reply. */
const readBubble = (content: string) => {
  const p = content.split('__::');
  const metadata = p[0].replace('__REPLY__', '');
  const [id, text] = metadata.includes('__SNIPPET__') ? metadata.split('__SNIPPET__') : [metadata, 'Message'];
  return { id, text, body: p.slice(1).join('__::') };
};

describe('story reply ids (151)', () => {
  it('names the kind of story and the story', () => {
    expect(STORY_REPLY_PREFIX).toBe('story-');
    expect(storyReplyId(textStory)).toBe(`story-text-${ID}`);
    expect(storyReplyId({ id: ID, mediaType: 'image' })).toBe(`story-image-${ID}`);
    expect(storyReplyId({ id: ID, mediaType: 'video' })).toBe(`story-video-${ID}`);
    // Anything the server does not call image or video is a text story, as in app/api/chat/stories.
    expect(storyQuoteKind('gif')).toBe('text');
  });

  it('refuses ids the app does not make, so the wrapper cannot break', () => {
    for (const id of ['', 'a__b', 'has space', 'x'.repeat(65), 'a_b', 'a:b', '../x']) {
      expect(storyReplyId({ id, mediaType: 'text' }), id).toBeNull();
      expect(storyReplyContext({ id, mediaType: 'text', contentUrl: 'hola' }), id).toBeNull();
    }
    expect(storyReplyId({ id: undefined as unknown as string, mediaType: 'text' })).toBeNull();
  });

  it('parses back, and never mistakes a message id for a story', () => {
    expect(parseStoryReplyId(`story-video-${ID}`)).toEqual({ kind: 'video', storyId: ID });
    for (const id of ['m1', 'story-', 'story-gif-abc', `story-text-${ID}__x`, 'Story-text-abc', 42, null, undefined]) {
      expect(isStoryReplyId(id), String(id)).toBe(false);
    }
  });
});

describe('what the quote carries (151)', () => {
  it('the start of a text story, on one line, without the wrapper markers', () => {
    expect(storyQuoteSnippet(textStory)).toBe('Primer día en la obra nueva');
    expect(storyQuoteSnippet({ mediaType: 'text', contentUrl: '  línea uno\n\nlínea __dos__  ' })).toBe('línea uno línea dos');
    const long = storyQuoteSnippet({ mediaType: 'text', contentUrl: 'a'.repeat(200) });
    expect(long.length).toBe(80);
    expect(long.endsWith('…')).toBe(true);
    expect(storyQuoteSnippet({ mediaType: 'text', contentUrl: 'b'.repeat(80) })).toBe('b'.repeat(80));
  });

  it('nothing of a photo or a video: not even its reference', () => {
    expect(storyQuoteSnippet({ mediaType: 'image', contentUrl: '{"key":"stories/abc.jpg"}' })).toBe('');
    expect(storyQuoteSnippet({ mediaType: 'video', contentUrl: 'stories/abc.mp4' })).toBe('');
    expect(storyReplyContext({ id: ID, mediaType: 'image', contentUrl: 'stories/abc.jpg' })).toEqual({ id: `story-image-${ID}`, content: '', story: 'image' });
  });

  it('whose story: my reply quotes theirs, a reply I receive quotes mine', () => {
    expect(storyQuoteOwner(true, 'Sara Ruiz')).toEqual({ mine: false, name: 'Sara Ruiz' });
    expect(storyQuoteOwner(true, '  ')).toEqual({ mine: false, name: null });
    expect(storyQuoteOwner(true, undefined)).toEqual({ mine: false, name: null });
    expect(storyQuoteOwner(false, 'Sara Ruiz')).toEqual({ mine: true });
  });
});

describe('the reply travels in the wrapper of design 080 (151)', () => {
  it('round trip for a text story: the bubble reads the story and the text, the list only the body', () => {
    const msg = wrap(storyReplyContext(textStory)!, 'Qué bien. ¿Es la de la calle Mayor?');
    const read1 = readBubble(msg);
    expect(parseStoryReplyId(read1.id)).toEqual({ kind: 'text', storyId: ID });
    expect(read1.text).toBe('Primer día en la obra nueva');
    expect(read1.body).toBe('Qué bien. ¿Es la de la calle Mayor?');
  });

  it('round trip for a photo: an empty quote still parses', () => {
    const msg = wrap(storyReplyContext({ id: ID, mediaType: 'image', contentUrl: 'x' })!, 'Qué vistas');
    const r = readBubble(msg);
    expect(r).toEqual({ id: `story-image-${ID}`, text: '', body: 'Qué vistas' });
  });

  it('a story quote starts no thread (081)', () => {
    const msg = wrap(storyReplyContext(textStory)!, 'hola');
    expect(threadLinkOf(msg)).toEqual({ replyTo: null, inThread: null });
    expect(parentOf(msg)).toBeNull();
    expect(threadLinkOf(`__THREAD__a1__::${msg}`)).toEqual({ replyTo: null, inThread: 'a1' });
    expect(threadLinkOf('__REPLY__m1__SNIPPET__x__::y')).toEqual({ replyTo: 'm1', inThread: null });
    const idx = threadIndex([{ id: 'r1', content: msg }]);
    expect(idx.shownCountOf(`story-text-${ID}`)).toBe(0);
  });

  it('the fixtures are what the chat sends', () => {
    for (const m of fixtures.matchAll(/'(__REPLY__story-[^']+)'/g)) {
      const r = readBubble(m[1]);
      expect(isStoryReplyId(r.id), r.id).toBe(true);
    }
  });
});

describe('screens (151)', () => {
  it('the viewer hands the story to «Reply in chat»; the Stories tab passes it on', () => {
    expect(viewer).toMatch(/onReply\?: \(story: ViewerStory\) => void/);
    expect(viewer).toContain('onReply(replied)');
    expect(tab).toContain('onReplyToStory');
    expect(tab).toMatch(/onReplyToStory \? onReplyToStory\(viewing, story\) : onOpenChat\(viewing\)/);
  });

  it('the chat sets the quote with storyReplyContext and draws the banner over the composer', () => {
    expect(chat).toContain('onReplyToStory={(addr: string, story: { id: string; mediaType: string; contentUrl: string }) => {');
    expect(chat).toContain('setReplyingTo(storyReplyContext(story))');
    expect(chat).toContain('<StoryReplyBanner');
    expect(chat).toContain('dmPeerName={activePeer && !isXmtpConversationId(activePeer) ? getDisplayName(activePeer) : undefined}');
    // Fixed on the way: «Replying to yourself» was English in every language.
    expect(chat).not.toContain("'yourself'");
    expect(chat).toContain('tr("Replying to yourself")');
  });

  it('the bubble draws StoryQuote, not a button that jumps nowhere', () => {
    expect(bubble).toContain('parseStoryReplyId(replyMsg.id)');
    expect(bubble).toContain('<StoryQuote');
    expect(bubble).toContain('{replyMsg && !storyQuote && (');
    expect(quote).not.toMatch(/<button[^>]*onClick=\{[^}]*reveal/);
    const quoteBlock = quote.slice(quote.indexOf('export function StoryQuote'), quote.indexOf('export function StoryReplyBanner'));
    expect(quoteBlock).not.toContain('<button');
    expect(quoteBlock).toContain('data-testid="story-quote"');
  });

  it('every text goes through t(), with an icon and a word, nothing on hover only, nothing that pulses', () => {
    for (const key of ["{name}'s story", 'Your story', 'Story', 'Photo', 'Video', "Replying to {name}'s story", 'Cancel reply',
      'The story disappears after 24 hours. Your reply stays in this chat like any other message, with a short quote of the story.']) {
      expect(quote.includes(`t('${key}'`) || quote.includes(`t("${key}"`), key).toBe(true);
    }
    expect(quote).not.toMatch(/animate-|group-hover|opacity-0/);
    expect(quote).toMatch(/w-11 h-11/); // the close target is 44 px
    expect(lib).not.toMatch(/fetch\(|localStorage|setSynced/); // nothing stored, nothing sent to our server
  });

  it('the four dictionaries carry the new texts', () => {
    const keys = ["{name}'s story", 'Story', "Replying to {name}'s story", 'Replying to yourself',
      'The story disappears after 24 hours. Your reply stays in this chat like any other message, with a short quote of the story.'];
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const dict = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of keys) expect(typeof dict[k], `${lang}: ${k}`).toBe('string');
      expect(dict["{name}'s story"], lang).toContain('{name}');
    }
  });

  it('harness, shot and map row', () => {
    expect(harness).toContain("param('state') === 'story'");
    expect(harness).toContain('dmPeerName={FIXTURE_PEER.displayLabel}');
    expect(shots).toContain("['harness-conversation-story-reply', '/chat?e2e=conversation&state=story']");
    expect(map).toMatch(/\| 151 \| Respuesta a una historia \|[^\n]*\| Integrado \|/);
  });
});

describe('render (151)', () => {
  it('the quote and the banner, drawn with the real components', async () => {
    const React = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { StoryQuote, StoryReplyBanner } = await import('@/components/chat/status/StoryQuote');
    const theirs = renderToStaticMarkup(React.createElement(StoryQuote, { kind: 'text', snippet: 'Primer día en la obra nueva', mine: false, authorName: 'Sara Ruiz', onDark: true }));
    expect(theirs).toContain("Sara Ruiz&#x27;s story");
    expect(theirs).toContain('Primer día en la obra nueva');
    expect(theirs).not.toContain('<button');
    const mine = renderToStaticMarkup(React.createElement(StoryQuote, { kind: 'image', snippet: '', mine: true, authorName: null, onDark: false }));
    expect(mine).toContain('Your story');
    expect(mine).toContain('Photo');
    const group = renderToStaticMarkup(React.createElement(StoryQuote, { kind: 'video', snippet: '', mine: false, authorName: null, onDark: false }));
    expect(group).toContain('>Story<');
    expect(group).toContain('Video');
    const banner = renderToStaticMarkup(React.createElement(StoryReplyBanner, { kind: 'text', snippet: '', authorName: 'Sara Ruiz', onCancel: () => undefined }));
    expect(banner).toContain('Replying to Sara Ruiz&#x27;s story');
    expect(banner).toContain('>Text<');
    expect(banner).toContain('aria-label="Cancel reply"');
  });
});
