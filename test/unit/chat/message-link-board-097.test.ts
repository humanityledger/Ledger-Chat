/**
 * Wave 61, design 097: copy the link of a message. The link carries only the message id, after «#»
 * (never sent to a server on opening, never asked of /api/link-preview), and it opens only on a
 * device that holds the message, by the same rules as the list and the thread.
 */
import fs from 'node:fs';
import {
  canLinkMessage,
  isMessageId,
  isMessageLink,
  messageLink,
  parseMessageLinkHash,
  resolveMessageLink,
  type LinkContext,
} from '@/lib/chat/message-link';
import { extractFirstUrl } from '@/components/chat/LedgerLinkPreview';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const ID = 'a'.repeat(63) + 'b';
const OTHER = 'c'.repeat(64);
const SARA = '0x2222222222222222222222222222222222222222';
const GROUP = 'f00dfeed';
const NOW = Date.UTC(2026, 11, 22, 12);

const ctx = (over: Partial<LinkContext> = {}): LinkContext => ({
  listable: ['0x2222222222222222222222222222222222222222', GROUP],
  isHidden: () => false,
  survivesClear: () => true,
  locked: () => false,
  now: NOW,
  ...over,
});
const rec = (over: Record<string, unknown> = {}) => ({ id: ID, conversationId: `dm-${SARA}`, sentAtNs: NOW - 60_000, content: 'Perfecto. Te paso el borrador esta noche.', ...over });

describe('which messages get a link (097)', () => {
  it('only a message the network accepted: 64 hex characters', () => {
    expect(isMessageId(ID)).toBe(true);
    for (const id of ['optimistic-1734870000000', 'sched_123', 'local-9', ID.toUpperCase(), ID.slice(1), `${ID}0`, '', null, 42]) {
      expect(isMessageId(id), String(id)).toBe(false);
      expect(canLinkMessage(id, 'hola')).toBe(false);
    }
  });

  it('never a message that disappears: the link would outlive it', () => {
    expect(canLinkMessage(ID, '__BURN_30000__::secreto')).toBe(false);
    expect(canLinkMessage(ID, 'hola')).toBe(true);
  });

  it('the link is the origin, /chat and the id after «#»: no address, no chat, no text', () => {
    const link = messageLink('https://ledgerchat.org', ID, 'Perfecto. Te paso el borrador esta noche.');
    expect(link).toBe(`https://ledgerchat.org/chat#m=${ID}`);
    expect(link).not.toContain(SARA.slice(2));
    expect(link).not.toContain('borrador');
    expect(new URL(link!).search).toBe('');
    expect(messageLink('https://ledgerchat.org/', ID, 'x')).toBe(`https://ledgerchat.org/chat#m=${ID}`);
    expect(messageLink('https://ledgerchat.org', 'optimistic-1', 'x')).toBeNull();
    expect(messageLink('javascript:alert(1)', ID, 'x')).toBeNull();
    expect(messageLink('', ID, 'x')).toBeNull();
  });
});

describe('reading a link (097)', () => {
  it('reads #m=<id> exactly and lowercases it', () => {
    expect(parseMessageLinkHash(`#m=${ID}`)).toBe(ID);
    expect(parseMessageLinkHash(`#m=${ID.toUpperCase()}`)).toBe(ID);
    for (const h of ['', '#', `#m=${ID.slice(1)}`, `#m=${ID}&x=1`, `m=${ID}`, `#u=${ID}`, `#m=${ID} `, null, undefined, 7]) {
      expect(parseMessageLinkHash(h), String(h)).toBeNull();
    }
  });

  it('recognises a message link on any host, and nothing else', () => {
    expect(isMessageLink(`https://ledgerchat.org/chat#m=${ID}`)).toBe(true);
    expect(isMessageLink(`http://localhost:3000/chat/#m=${ID}`)).toBe(true);
    for (const u of [`https://ledgerchat.org/chat?x=1#m=${ID}`, `https://ledgerchat.org/docs#m=${ID}`, 'https://ledgerchat.org/chat', `https://example.com/chat#m=zz`, 'https://example.com', null]) {
      expect(isMessageLink(u), String(u)).toBe(false);
    }
  });

  it('a message link in a message gets no preview, other links still do', () => {
    expect(extractFirstUrl(`mira https://ledgerchat.org/chat#m=${ID}`)).toBeNull();
    expect(extractFirstUrl('mira https://example.com/a')).toBe('https://example.com/a');
  });
});

describe('where a link leads on this device (097)', () => {
  it('opens the chat it belongs to, with the address as the list keeps it', () => {
    expect(resolveMessageLink(ID, rec(), ctx())).toEqual({ kind: 'open', peer: SARA, id: ID });
    expect(resolveMessageLink(ID, rec({ conversationId: `dm-${GROUP}` }), ctx())).toEqual({ kind: 'open', peer: GROUP, id: ID });
    expect(resolveMessageLink(ID, rec({ conversationId: `DM-${SARA.toUpperCase()}` }), ctx())).toEqual({ kind: 'open', peer: SARA, id: ID });
  });

  it('not on this device: no record, another id, or a chat this device does not have', () => {
    expect(resolveMessageLink(ID, null, ctx())).toEqual({ kind: 'missing' });
    expect(resolveMessageLink(ID, rec({ id: OTHER }), ctx())).toEqual({ kind: 'missing' });
    expect(resolveMessageLink(ID, rec({ conversationId: 'dm-0x9999999999999999999999999999999999999999' }), ctx())).toEqual({ kind: 'missing' });
    expect(resolveMessageLink(ID, rec({ conversationId: SARA }), ctx())).toEqual({ kind: 'missing' });
    expect(resolveMessageLink(ID, rec({ conversationId: 'dm-' }), ctx())).toEqual({ kind: 'missing' });
    expect(resolveMessageLink('optimistic-1', rec({ id: 'optimistic-1' }), ctx())).toEqual({ kind: 'missing' });
  });

  it('the chat\'s own rules: deleted or cleared chat, deleted for me, gone or disappearing', () => {
    expect(resolveMessageLink(ID, rec(), ctx({ listable: [] }))).toEqual({ kind: 'missing' });
    expect(resolveMessageLink(ID, rec(), ctx({ isHidden: (p, id) => p === SARA && id === ID }))).toEqual({ kind: 'missing' });
    expect(resolveMessageLink(ID, rec(), ctx({ survivesClear: () => false }))).toEqual({ kind: 'missing' });
    expect(resolveMessageLink(ID, rec({ content: '__BURN_30000__::x' }), ctx())).toEqual({ kind: 'missing' });
    expect(resolveMessageLink(ID, rec({ burnAtNs: NOW - 1 }), ctx())).toEqual({ kind: 'missing' });
    expect(resolveMessageLink(ID, rec({ burnAtNs: NOW + 60_000 }), ctx())).toEqual({ kind: 'open', peer: SARA, id: ID });
  });

  it('a chat locked with its PIN opens through its lock and gives no message id', () => {
    expect(resolveMessageLink(ID, rec(), ctx({ locked: (p) => p === SARA }))).toEqual({ kind: 'locked', peer: SARA });
  });

  it('the same link twice leads to the same place', () => {
    const c = ctx();
    expect(resolveMessageLink(ID, rec(), c)).toEqual(resolveMessageLink(ID, rec(), c));
  });
});

describe('the chat screen (097)', () => {
  const chat = read('components/terminal/LedgerChatV2.tsx');
  const menuStart = chat.indexOf('aria-label={tr("Message actions")}');
  const menu = chat.slice(menuStart, chat.indexOf('document.body', menuStart));

  it('«Copy link» sits after Copy and before Pin, only for a linkable message, with the board\'s note', () => {
    const copy = menu.indexOf('{tr("Copy")}');
    const link = menu.indexOf('{tr("Copy link")}');
    const pin = menu.indexOf('tr("Pin message")');
    expect(copy).toBeGreaterThan(-1);
    expect(link).toBeGreaterThan(copy);
    expect(pin).toBeGreaterThan(link);
    const item = menu.slice(menu.indexOf('canLinkMessage(contextMenu.id, contextMenu.content)'), link);
    expect(item).toContain('messageLink(window.location.origin');
    expect(item).toContain('tr("Link copied. It only opens for people already in this chat.")');
    expect(item).toContain('tr("The link could not be copied.")');
    expect(item).not.toMatch(/onMouseEnter|group-hover|:hover/);
  });

  it('opens a link from the hash, from chatDB, through the list\'s rules, and says so when it cannot', () => {
    const at = chat.indexOf('const messageLinkRef = useRef');
    const effect = chat.slice(at, chat.indexOf('}, [isMounted, address, client]);', at));
    expect(effect).toContain('parseMessageLinkHash(window.location.hash)');
    expect(effect).toContain('chatDB.getMessage(id)');
    expect(effect).toContain('resolveMessageLink(id, record, link.ctx())');
    expect(effect).toContain("addEventListener('hashchange', follow)");
    expect(effect).toContain('tr("This message is not on this device.');
    // The id leaves the address bar before anything else, and no request carries it.
    expect(effect.indexOf('replaceState')).toBeLessThan(effect.indexOf('chatDB.getMessage'));
    expect(effect).not.toMatch(/fetch\(/);
    const ref = chat.slice(chat.indexOf('messageLinkRef.current = {'), chat.indexOf('messageLinkRef.current = {') + 1200);
    expect(ref).toContain('listableChats().map(c => c.peerAddress)');
    expect(ref).toContain('isHidden(peer, id)');
    expect(ref).toContain('survivesClear(sentAt, clearedAtMs(peer, [effectiveAddress, address]))');
    expect(ref).toContain('setLockedChatPeer(t.peer)');
    expect(ref).toContain('revealMessage(t.id)');
  });

  it('the composer never asks /api/link-preview about a message link', () => {
    const at = chat.indexOf('const detectLinkPreview = useCallback');
    const fn = chat.slice(at, chat.indexOf('fetch(`/api/link-preview', at));
    expect(fn).toContain('if (isMessageLink(url)) { setLinkPreview(null); return; }');
  });

  it('every new sentence is in es, de, ru and zh', () => {
    const keys = [
      'Copy link',
      'Link copied. It only opens for people already in this chat.',
      'The link could not be copied.',
      'This message is not on this device. A message link only opens for the people in its chat, on a device that has the message.',
    ];
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const dict = JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>;
      for (const k of keys) expect(dict[k], `${l}: ${k}`).toBeTruthy();
    }
    expect(JSON.parse(read('lib/i18n/messages/es.json'))['Link copied. It only opens for people already in this chat.']).toBe('Enlace copiado. Solo lo abre quien ya está en este chat.');
  });
});
