/**
 * Designs 045 (search) and 046 (no results), wave 55, 22 Dec 2026. Ficha:
 * docs/plan/fichas/045-busqueda-local.md (approved by the operator's delegation of 16-12-2026, in the
 * narrower option: chats and what is already loaded, no read of the XMTP database).
 *
 * The field above the chat list now searches this device: chat names, each chat's last line and
 * the messages this device has loaded, with files by name. The search is a pure function and the
 * screen makes no request, so nothing typed leaves the device; that is the sentence the screen says.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  MAX_RESULTS, MIN_MESSAGE_QUERY, PREVIEW_PER_KIND, SEARCH_KINDS, firstWordOf, foldForSearch, localSearch,
  searchTerms, searchableOf, snippetOf, unwrapForSearch, type SearchChat, type SearchItem,
} from '@/lib/chat/local-search';
import { encodeAttachmentMessage } from '@/lib/chat/remote-attachment';
import { LocalSearchResults } from '@/components/chat/list/LocalSearchResults';
import { FIXTURE_SEARCH_CHATS, FIXTURE_SEARCH_ITEMS } from '@/components/chat/e2e/chatFixtures';

const read = (p: string) => fs.readFileSync(p, 'utf8');
/** The code without its comments (a comment may name what the code avoids). */
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const LOCALES = ['es', 'de', 'ru', 'zh'] as const;
const dicts = Object.fromEntries(LOCALES.map((l) => [l, JSON.parse(read(`lib/i18n/messages/${l}.json`)) as Record<string, string>]));
const keysIn = (src: string) => [...src.matchAll(/\b(?:t|tr)\(\s*(["'])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));
const flat = (parts: { text: string }[]) => parts.map((p) => p.text).join('');

const results = 'components/chat/list/LocalSearchResults.tsx';
const lib = 'lib/chat/local-search.ts';
const v2 = read('components/terminal/LedgerChatV2.tsx');

const CHATS: SearchChat[] = [
  { id: '0xaaa', name: 'Sara Ruiz' },
  { id: '0xbbb', name: 'Nuria Úbeda', archived: true },
  { id: 'group-1', name: 'Estudio Arce', group: true },
  { id: '0xccc', name: 'Locked chat', locked: true },
];
const ITEMS: SearchItem[] = [
  { id: 'm1', chatId: '0xaaa', atMs: 3000, text: 'Lo miro esta noche y te digo sobre los planos.' },
  { id: 'm2', chatId: '0xbbb', atMs: 5000, text: 'Mañana os enseño los PLANOS.' },
  { id: 'm3', chatId: '0xaaa', atMs: 1000, text: 'El camión llega a las 9' },
  { id: 'm4', chatId: 'group-1', atMs: 4000, mine: true, file: { name: 'planos-finales.zip', bytes: 1_288_490_189 } },
  { id: 'm5', chatId: '0xccc', atMs: 9000, text: 'planos secretos' },
  { id: 'm6', chatId: '0xgone', atMs: 9000, text: 'planos de un chat borrado' },
  { id: 'm1', chatId: '0xaaa', atMs: 3000, text: 'Lo miro esta noche y te digo sobre los planos.' },
];

describe('the search (lib/chat/local-search.ts)', () => {
  it('ignores case and accents: «Ruiz» = «ruiz», «camion» finds «camión», «nino» finds «niño»', () => {
    expect(foldForSearch('Úbeda')).toBe('ubeda');
    expect(foldForSearch('CAMIÓN')).toBe('camion');
    expect(foldForSearch('Niño')).toBe('nino');
    expect(searchTerms('  Sara   RUIZ ')).toEqual(['sara', 'ruiz']);
    expect(localSearch(CHATS, ITEMS, 'camion').messages.map((h) => h.item.id)).toEqual(['m3']);
    expect(localSearch(CHATS, ITEMS, 'ubeda').chats.map((h) => h.chat.id)).toEqual(['0xbbb']);
  });

  it('every word must appear; messages newest first, files by name only, a duplicate counted once', () => {
    const r = localSearch(CHATS, ITEMS, 'planos');
    expect(r.messages.map((h) => h.item.id)).toEqual(['m2', 'm1']);
    expect(r.files.map((h) => h.item.id)).toEqual(['m4']);
    expect(r.chats).toEqual([]);
    expect(r.total).toBe(3);
    expect(localSearch(CHATS, ITEMS, 'planos noche').messages.map((h) => h.item.id)).toEqual(['m1']);
    expect(localSearch(CHATS, ITEMS, 'presupuesto obra').total).toBe(0);
  });

  it('a locked chat and a chat the list does not show are never searched inside', () => {
    const r = localSearch(CHATS, ITEMS, 'secretos');
    expect(r.total).toBe(0);
    expect(localSearch(CHATS, ITEMS, 'borrado').total).toBe(0);
    // The locked chat's name can still be found: it is in the list, and opening it asks for its PIN.
    expect(localSearch(CHATS, ITEMS, 'locked').chats.map((h) => h.chat.id)).toEqual(['0xccc']);
  });

  it('an empty query finds nothing; one letter finds only chats', () => {
    expect(localSearch(CHATS, ITEMS, '   ').total).toBe(0);
    const one = localSearch(CHATS, ITEMS, 's');
    expect(MIN_MESSAGE_QUERY).toBe(2);
    expect(one.messagesSearched).toBe(false);
    expect(one.messages).toEqual([]);
    expect(one.chats.map((h) => h.chat.id)).toContain('0xaaa');
  });

  it('archived chats are found and marked', () => {
    expect(localSearch(CHATS, ITEMS, 'nuria').chats[0].chat.archived).toBe(true);
  });

  it('a snippet marks the words on the original letters and cuts long lines with «…»', () => {
    const s = snippetOf('Mañana os enseño los PLANOS.', ['planos']);
    expect(s.filter((p) => p.hit).map((p) => p.text)).toEqual(['PLANOS']);
    expect(snippetOf('Nuria Úbeda', ['ubeda']).filter((p) => p.hit).map((p) => p.text)).toEqual(['Úbeda']);
    const long = `${'a'.repeat(200)} planos ${'b'.repeat(200)}`;
    const cut = flat(snippetOf(long, ['planos'], 96));
    expect(cut.startsWith('…')).toBe(true);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut).toContain('planos');
    expect(Array.from(cut).length).toBeLessThanOrEqual(98);
  });

  it('«Search only “presupuesto”» needs more than one word', () => {
    expect(firstWordOf('presupuesto obra')).toBe('presupuesto');
    expect(firstWordOf('  presupuesto  ')).toBeNull();
    expect(firstWordOf('')).toBeNull();
  });

  it('10 000 messages are searched in well under a frame budget, and results are capped', () => {
    const many: SearchItem[] = Array.from({ length: 10_000 }, (_, i) => ({ id: `x${i}`, chatId: '0xaaa', atMs: i, text: `Mensaje número ${i} sobre los planos del local y otras cosas que se dicen en un chat` }));
    localSearch(CHATS, many, 'planos');
    const t0 = performance.now();
    const r = localSearch(CHATS, many, 'planos local');
    const ms = performance.now() - t0;
    expect(r.messages.length).toBe(MAX_RESULTS);
    expect(r.messages[0].item.id).toBe('x9999');
    expect(ms).toBeLessThan(50);
  });
});

describe('what of a message is searched', () => {
  const attachment = encodeAttachmentMessage({
    kind: 'file', url: `/api/chat/attachments/${'a'.repeat(32)}`, contentDigest: 'b'.repeat(64), secret: 'c'.repeat(64),
    salt: 'd'.repeat(64), nonce: 'e'.repeat(24), contentLength: 3_250_586, mimeType: 'application/pdf', filename: 'planos-planta-baja.pdf',
  });
  it('plain words, also inside reply, disappearing, thread and forward wrappers', () => {
    expect(searchableOf('Hola')).toEqual({ kind: 'text', text: 'Hola' });
    expect(unwrapForSearch('__REPLY__abc__::__FORWARD__x__::Los planos')).toBe('Los planos');
    expect(searchableOf('__BURN_60__::Los planos')).toEqual({ kind: 'text', text: 'Los planos' });
  });
  it('a file by its name and size, never its key; a voice note is not a file to search', () => {
    expect(searchableOf(attachment)).toEqual({ kind: 'file', name: 'planos-planta-baja.pdf', bytes: 3_250_586 });
    expect(JSON.stringify(searchableOf(attachment))).not.toContain('c'.repeat(64));
    const voice = attachment.replace('"kind":"file"', '"kind":"audio"');
    expect(searchableOf(voice)).toBeNull();
    expect(searchableOf('{"type":"hl.largefile","broken":true}')).toBeNull();
  });
  it('nothing for signals, calls, payments, agreements, deleted messages, locations or GIFs', () => {
    for (const s of ['__REACT__x', '__CALL_OFFER__:video', '__PAYMENT__{}', '__ZK_INVOICE__{}', '__REVOKED__', '__POLL__{}',
      '{"type":"hl.payment","amount":"5"}', '[LOCATION]40,3', '[GIF]https://x', '', '   ', null, 42]) {
      expect(searchableOf(s as unknown)).toBeNull();
    }
  });
});

describe('the screen (LocalSearchResults)', () => {
  const render = (query: string, kind: 'all' | 'chats' | 'messages' | 'files' = 'all') => renderToStaticMarkup(React.createElement(LocalSearchResults, {
    query, kind, result: localSearch(FIXTURE_SEARCH_CHATS, FIXTURE_SEARCH_ITEMS, query),
    onKind: () => undefined, onOpenChat: () => undefined, onOpenMessage: () => undefined,
    onSearchFirstWord: () => undefined, onFindUsername: () => undefined, timeOf: () => '10:12', bytesOf: (n: number) => `${n} B`,
  }));

  it('045 «planos»: All, Chats, Messages and Files, the matching chat, messages and both files, and the note', () => {
    const html = render('planos');
    expect(html).toContain('data-local-search=""');
    for (const [, label] of SEARCH_KINDS) expect(html).toContain(`>${label}`);
    expect(html).toContain('data-search-chat="group-harness-planos"');
    expect(html).toContain('<mark class="bg-transparent text-[var(--ld-ink)] font-semibold">Planos</mark> del local');
    expect(html).toContain('data-search-section="messages"');
    expect(html).toContain('planos</mark>-finales.zip');
    expect(html).toContain('planos</mark>-planta-baja.pdf');
    expect(html).toContain('Archived');
    expect(html).toContain('<mark');
    expect(html).toContain('Nothing you type leaves it.');
    expect(html).not.toContain('data-local-search-empty');
  });

  it('046 «presupuesto obra»: no results, «Search only “presupuesto”», find by username, and the note', () => {
    const html = render('presupuesto obra');
    expect(html).toContain('data-local-search-empty=""');
    expect(html).toContain('No results');
    expect(html).toContain('No chats, messages or files with those words on this device.');
    expect(html).toContain('Search only “presupuesto”');
    expect(html).toContain('Find a person by their username');
    expect(html).toContain('Older messages and those from your other devices are not.');
    expect(render('presupuesto')).not.toContain('Search only');
  });

  it('one kind at a time, and «See all» only in All when there are more than shown', () => {
    expect(render('planos', 'files')).not.toContain('data-search-section="messages"');
    expect(PREVIEW_PER_KIND.messages).toBe(5);
    expect(render('planos')).not.toContain('See all');
    // One letter searches only names: no kinds with «0» that were never searched, and it says why.
    expect(render('p')).not.toContain('data-search-kinds');
    expect(render('p')).toContain('Type one more letter to search messages and files.');
  });

  it('makes no request, every word goes through tr() in four languages, nothing only on hover, nothing moves by itself', () => {
    const src = code(results);
    const pure = code(lib);
    for (const s of [src, pure]) {
      expect(s).not.toMatch(/fetch\(|XMLHttpRequest|navigator\.sendBeacon|localStorage|indexedDB|@xmtp/);
    }
    expect(src).not.toMatch(/group-hover|opacity-0|animate-(pulse|ping|spin|bounce)/);
    const keys = [...keysIn(src), ...SEARCH_KINDS.map(([, l]) => l), 'Clear search'];
    expect(keys.length).toBeGreaterThan(12);
    for (const l of LOCALES) for (const k of keys) expect(dicts[l][k], `${l}: ${k}`).toBeTruthy();
    // States carry a word: archived is the icon and «Archived», not a dot.
    expect(src).toContain('<Archive size={12}');
  });
});

describe('LedgerChatV2 searches while the field has text', () => {
  it('the list becomes the search, from the same chats the list shows, and the filters step aside', () => {
    expect(v2).toContain("import { LocalSearchResults } from '@/components/chat/list/LocalSearchResults';");
    expect(v2).toMatch(/sidebarTab === 'chats' && peerInput\.trim\(\) && conversations\.length > 0 \? renderLocalSearch\(\) : \(<>/);
    expect(v2).toContain('const list = listableChats()');
    expect(v2).toMatch(/for \(const conv of listableChats\(\)\)/);
    expect(v2).toMatch(/conversations\.length > 0 && !peerInput\.trim\(\) && \(\s*<ChatListFilters/);
    expect(v2).toContain('const listQuery = useDeferredValue(peerInput);');
  });
  it('applies the thread rules: cleared, deleted for me, burnt, locked; only what the chat shows as words', () => {
    const start = v2.indexOf('const renderLocalSearch = () => {');
    const fn = v2.slice(start, v2.indexOf('<TuringShieldGate>', start));
    expect(fn).toContain('survivesClear(m.sentAtNs');
    expect(fn).toContain('isHidden(peer, String(m.id))');
    expect(fn).toContain('m.burnAtNs && m.burnAtNs <= now');
    expect(fn).toContain('locked: chatIsLocked(peer)');
    expect(fn).toContain('if (chatIsLocked(peer)) { setLockedChatPeer(addr); return; }');
    expect(fn).toContain('shown && shown.endsWith(s.text)');
    expect(fn).toContain('onFindUsername={() => setShowUserSearch(true)}');
    expect(fn).toContain('revealMessage(item.id)');
    expect(fn).not.toMatch(/fetch\(/);
  });
  it('Ctrl/⌘ K with no chat open goes to the search field', () => {
    expect(v2).toMatch(/if \(!activePeerRef\.current\) \{\s*const field = document\.getElementById\('ledger-new-chat-input'\)/);
  });
  it('the field has a Clear button while it has text', () => {
    const header = read('components/chat/list/ChatListHeader.tsx');
    expect(header).toContain('aria-label={tr("Clear search")}');
    expect(header).toContain("onChange('')");
  });
});

describe('harness, shots, map and ficha', () => {
  it('/chat?e2e=chatlist&q=… mounts the same screen, and both states are captured', () => {
    const harness = read('components/chat/e2e/ChatListHarness.tsx');
    expect(harness).toContain('<LocalSearchResults');
    expect(harness).toContain("useState(() => param('q') ?? '')");
    const shots = read('scripts/ui/screenshots.mjs');
    expect(shots).toContain("['harness-chatlist-search', '/chat?e2e=chatlist&q=planos']");
    expect(shots).toContain("['harness-chatlist-search-empty', '/chat?e2e=chatlist&q=presupuesto%20obra']");
  });
  it('045 and 046 are Integrado, and the ficha records the delegated approval', () => {
    const map = read('docs/design/INTEGRATION_MAP.md').split('\n');
    for (const n of ['045', '046']) expect(map.find((r) => r.startsWith(`| ${n} |`))).toMatch(/\| Integrado \|$/);
    const ficha = read('docs/plan/fichas/045-busqueda-local.md');
    expect(ficha).toContain('Estado: Aprobada por delegación del operador (16-12-2026)');
  });
});
