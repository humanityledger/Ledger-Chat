/**
 * What a screen reader says and what a voice can press (WCAG 2.5.3), and the emojis' names in the reader's language (25 Dec 2026).
 * Before: "Contact info for Ana" covered "Ana, Online", and in Spanish the emoji search found nothing for "corazón".
 */
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { emojiByUnified } from 'emoji-picker-react';
import { ConversationHeader } from '@/components/chat/conversation/ConversationHeader';
import { ChatListMobileBar } from '@/components/chat/list/ChatListHeader';
import { ProfileHeaderCard } from '@/components/chat/profile/ProfileShare';
import { loadEmojiNames, withEnglish, type EmojiData } from '@/lib/chat/emoji-names';

Object.assign(globalThis, { React });
vi.mock('@/lib/chat/useUsername', async (real) => ({ ...(await real<object>()), useUsername: () => ({ username: 'ana', loaded: true }) }));

const no = () => undefined;
/** The buttons of a piece of screen: the name given by hand, if any, and the text inside. */
const buttons = (el: React.ReactElement) => [...renderToStaticMarkup(el).matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
  .map(([, attrs, inner]) => ({ given: /aria-label="([^"]*)"/.exec(attrs)?.[1], text: inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }));

describe('a button is called what it shows', () => {
  const header = (group: boolean) => React.createElement(ConversationHeader, {
    displayName: 'Ana G.', avatar: null, verified: false, online: true, typing: false, idle: '', disappearing: false, secret: false, verifiedE2E: false,
    pay: null, menuOpen: false, menu: null, onBack: no, onOpenContactInfo: no, onVerify: no, onVoiceCall: no, onVideoCall: no, onToggleMenu: no, group,
  } as never);

  it('in the header of a chat, and of a group', () => {
    for (const [group, opens] of [[false, 'Contact info'], [true, 'Group info']] as const) {
      const b = buttons(header(group)).find((x) => x.text.startsWith('Ana G.'))!;
      expect(b.given).toBeUndefined();
      expect(b.text.endsWith(opens)).toBe(true);
    }
  });
});

describe('and so are the two ways into your own profile', () => {
  it('from the list, and from the top of Settings', () => {
    const [mine] = buttons(React.createElement(ChatListMobileBar, { avatar: null, name: 'Ana', verified: false, subtitle: '0x12…34', pendingRequestCount: 0, moreOpen: false, menu: null, onProfile: no, onRequests: no, onToggleMore: no }));
    expect(mine).toEqual({ given: undefined, text: 'Ana 0x12…34 Your profile and settings' });
    const [top] = buttons(React.createElement(ProfileHeaderCard, { address: `0x${'ab'.repeat(20)}`, name: 'Ana', onOpenProfile: no, onOpenShare: no }));
    expect(top.given).toBeUndefined();
    expect(top.text).toMatch(/^(A )?Ana @ana 0xabab…abab Open your profile$/);
  });
});

describe('the emojis, in the reader\'s language', () => {
  const find = (d: EmojiData, typed: string) => Object.values(d.emojis).flat().filter((e) => e.n.some((n) => n.includes(typed.toLowerCase()))).map((e) => e.u);
  const HEART = '2764-fe0f', JOY = '1f602';

  it('are found by the reader\'s words, without accents, and still by the English ones', async () => {
    for (const [l, words, heard] of [
      ['es', [['corazón', HEART], ['corazon', HEART], ['heart', HEART], ['risa', JOY], ['lagrima', JOY], ['laugh', JOY]], 'corazón rojo'],
      ['de', [['Herz', HEART], ['tränen', JOY], ['tranen', JOY], ['heart', HEART]], 'rotes herz'],
      ['ru', [['сердце', HEART], ['слезы', JOY], ['heart', HEART]], 'алое сердце'],
      ['zh', [['心', HEART], ['眼泪', JOY], ['heart', HEART]], '红心'],
    ] as const) {
      const d = (await loadEmojiNames(l))!;
      for (const [w, u] of words) expect(find(d, w), `${l}: ${w}`).toContain(u);
      expect(Object.values(d.emojis).flat().find((e) => e.u === HEART)!.n.at(-1)).toBe(heard);
    }
  });

  it('are the same emojis as before, each with a name', async () => {
    for (const l of ['es', 'de', 'ru', 'zh'] as const) {
      const all = Object.values((await loadEmojiNames(l))!.emojis).flat();
      expect(all.length).toBeGreaterThan(1800);
      expect(all.filter((e) => !emojiByUnified(e.u) || !e.n.at(-1))).toEqual([]);
    }
  });

  it('in English, nothing is downloaded', async () => { expect(await loadEmojiNames('en')).toBeNull(); });

  it('a word that Russian writes with й is not found as if it were и', () => {
    const d = withEnglish({ categories: {}, emojis: { x: [{ n: ['ёлка', 'чай'], u: '1', a: '1' }] } } as never, () => []);
    expect(find(d, 'елка')).toEqual(['1']);
    expect(find(d, 'чаи')).toEqual([]);
  });
});
