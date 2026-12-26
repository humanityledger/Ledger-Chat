// @vitest-environment jsdom
/**
 * What a message may make this device ask of another site by itself (lib/chat/outside-media.ts), with the real bubble and the
 * real post drawn: every address that ends in a picture, a sound, a video, a frame, the lightbox or a request is looked at.
 */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { gifUrl, inlineAttachment, inlineVoice } from '@/lib/chat/outside-media';
import { classifyPost } from '@/lib/communities/media-index';
import { extractFirstUrl, LinkPreviewCard } from '@/components/chat/LedgerLinkPreview';
import { previewText } from '@/lib/push/previewText';

let host: HTMLDivElement, asked: string[];
beforeAll(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; (globalThis as any).React = React; // Some components leave it to Next.
  (window as any).matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  for (const k of ['IntersectionObserver', 'ResizeObserver']) (globalThis as any)[k] ??= class { observe() {} unobserve() {} disconnect() {} };
  URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {};
});
beforeEach(() => {
  host = document.createElement('div'); document.body.append(host); asked = [];
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // The server answers every preview with a picture and an icon of somebody else's.
  vi.stubGlobal('fetch', async (u: unknown) => { if (u !== '/api/agents') asked.push(String(u)); return Response.json({ url: 'https://who.example/', title: 'T', image: 'https://who.example/i.png', favicon: 'https://who.example/f.ico' }); });
});
afterEach(() => { host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** Draws it, lets it load, and gives what it asks for and what it says. */
async function draw(el: React.ReactElement): Promise<{ loads: string[]; text: string }> {
  const root = createRoot(host);
  await act(async () => { root.render(el); });
  for (let i = 0; i < 200 && (i < 5 || host.textContent?.includes('Loading')); i++) await act(async () => { await new Promise((r) => setTimeout(r, i < 5 ? 0 : 20)); });
  const loads = [...host.querySelectorAll('img, video, audio, iframe, source, embed, object, link')].flatMap((e) => ['src', 'srcset', 'poster', 'data', 'href'].map((a) => e.getAttribute(a) ?? '')).filter(Boolean);
  const text = host.textContent ?? '';
  await act(async () => { root.unmount(); });
  return { loads: [...loads, ...asked.splice(0)], text };
}
async function everywhere(content: string) {
  const { MessageBubble } = await import('@/components/chat/MessageBubble'), { PostBody } = await import('@/components/communities/PostBody');
  const bubble = await draw(React.createElement(MessageBubble as any, {
    msg: { id: 'm1', content, senderInboxId: 'peer', sentAtNs: 1_766_500_000_000, sentAt: 1_766_500_000_000 }, isMe: false, showDate: false, dateStr: '', isSecretChat: false, fontFamily: 'x', fontSizePx: 15, clientInboxId: 'me',
    onReply() {}, onReact() {}, onContextMenu() {}, onOpenLightbox() {}, formatMessagePreview: (c: string) => c,
  }));
  const post = await draw(React.createElement(PostBody, { content, messages: [], me: '0x1' }));
  return { bubble, post };
}

const OURS = 'https://media3.giphy.com/media/v1.Y2lk/abc/giphy.gif?cid=1&rid=giphy.gif';
const THEIRS = [
  'https://who.example/x.gif', 'http://media3.giphy.com/x.gif', 'https://media3.giphy.com.who.example/x.gif', 'https://media3.giphy.com@who.example/x.gif',
  'https://who.example/https://media3.giphy.com/x.gif', 'https://media3.giphy.com\\@who.example/x.gif', '//who.example/x.gif', 'https://mediax.giphy.com/x', 'https://media3xgiphy.com/x', 'https://media3.giphy.comx/x',
  'javascript:alert(1)', 'data:image/svg+xml,<svg/>', '',
];
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB', WEBM = 'data:video/webm;base64,GkXfo59ChoEBQveBAULygQRC84EI';
const HLS = `data:video/mp4;base64,${btoa('#EXTM3U\n#EXTINF:1,\nhttps://who.example/1.ts\n')}`;

describe('a GIF', () => {
  it('from GIPHY is shown', async () => {
    expect(gifUrl(`[GIF]${OURS}`)).toBe(OURS);
    const { bubble, post } = await everywhere(`[GIF]${OURS}`);
    expect([bubble.loads, post.loads]).toEqual([[OURS], [OURS]]);
    for (const c of [OURS, ` [GIF]${OURS}`, `hola [GIF]${OURS}`, null, 7]) expect(gifUrl(c)).toBeNull();
  });
  it('from anywhere else it is an address: nothing is asked of anybody, not even its preview', async () => {
    for (const u of THEIRS) {
      expect(gifUrl(`[GIF]${u}`), u).toBeNull();
      expect(classifyPost({ id: 'x', content: `[GIF]${u}` }), u).toEqual([]);
      const { bubble, post } = await everywhere(`[GIF]${u}`);
      expect([bubble.loads, post.loads], u).toEqual([[], []]);
    }
  });
});

describe('an attachment in the old format', () => {
  it('is what the message carries, drawn as what its bytes are', async () => {
    expect(inlineAttachment(`[ATTACHMENT:image/png]${PNG}|foto\u202egnp.exe`)).toEqual({ mime: 'image/png', url: PNG, name: 'fotognp.exe', draw: 'image' });
    expect(inlineAttachment(`[ATTACHMENT:video/webm]${WEBM}|v.webm`)?.draw).toBe('video');
    for (const [mime, url, name] of [['video/mp4', HLS, 'v.mp4'], ['image/svg+xml', 'data:image/svg+xml;base64,PHN2Zz4=', 'a.png'], ['text/html', 'data:text/html;base64,PGh0bWw+', 'a.mp4'], ['image/png', 'data:image/png,<svg/>', 'a.png'], ['image/png', 'data:image/png;base64,%%%', 'a.png']]) {
      expect(inlineAttachment(`[ATTACHMENT:${mime}]${url}|${name}`)?.draw, url).toBeNull();
      expect((await everywhere(`[ATTACHMENT:${mime}]${url}|${name}`)).bubble.loads, url).toEqual([]);
    }
    expect((await everywhere(`[ATTACHMENT:image/png]${PNG}|foto.png`)).bubble.loads).toEqual([PNG]);
    expect((await everywhere(`[ATTACHMENT:video/webm]${WEBM}|v.webm`)).bubble.loads).toHaveLength(1);
  });
  it('is never an address', async () => {
    for (const u of [...THEIRS.filter((x) => !x.startsWith('data:')), '/api/chat/attachments/1', 'blob:https://ledgerchat.org/1']) {
      const c = `[ATTACHMENT:image/png]${u}|factura.pdf`;
      expect(inlineAttachment(c), u).toBeNull();
      const { bubble, post } = await everywhere(c);
      expect([bubble.loads, post.loads], u).toEqual([[], []]);
    }
  });
});

describe('a voice note, and the oldest photo', () => {
  it('sound comes in the message or not at all', async () => {
    expect(inlineVoice('__AUDIO__data:audio/webm;codecs=opus;base64,GkXf')).toBe('data:audio/webm;codecs=opus;base64,GkXf');
    for (const u of ['https://who.example/x.mp3', '/api/chat/direct?since=0', 'data:text/html,x', '']) {
      expect(inlineVoice(`__AUDIO__${u}`), u).toBeNull();
      expect((await everywhere(`__AUDIO__${u}`)).bubble.loads, u).toEqual([]);
    }
  });
  it('a photo kept on another device is not looked for outside, and it is said', async () => {
    const { bubble } = await everywhere(`__MEDIA__:${JSON.stringify({ cid: `Qm${'a'.repeat(44)}`, k: 'S3CR3T', iv: 'x', mime: 'image/png' })}`);
    expect(bubble.loads).toEqual([]);
    expect(bubble.text).toContain('cannot be opened in this version');
    expect(bubble.text).not.toContain('S3CR3T');
  });
});

describe('an attachment that does not open', () => {
  it('says so, and never shows its key', async () => {
    for (const c of ['{"type":"hl.attachment","v":2,"secret":"S3CR3T"}', '{ "type": "hl.attachment", "v": 2, "secret": "S3CR3T" }', '{"v":2,"type":"hl.attachment","secret":"S3CR3T"}', '[Forwarded] {"type":"hl.attachment","v":2,"secret":"S3CR3T"}', '{"type":"hl.largefile","secret":"S3CR3T"']) {
      const { bubble, post } = await everywhere(c);
      for (const [where, r] of [['chat', bubble], ['community', post]] as const) {
        expect(r.text, `${where} ${c}`).toContain('cannot be opened in this version');
        expect(r.text, `${where} ${c}`).not.toContain('S3CR3T');
      }
    }
  });
});

describe('the preview of a link', () => {
  it('is of links that somebody wrote, and asks nothing of Google', async () => {
    expect(extractFirstUrl('mira https://site.example/a')).toBe('https://site.example/a');
    for (const c of ['[GIF]https://who.example/x', ' [attachment:image/png]https://who.example/x|a.png']) expect(extractFirstUrl(c)).toBeNull();
    const card = (favicon: string) => draw(React.createElement(LinkPreviewCard, { compact: true, preview: { url: 'https://site.example/a', title: 'A', favicon } }));
    expect((await card('https://site.example/icon.png')).loads).toEqual(['https://site.example/icon.png']);
    expect((await card('https://www.google.com/s2/favicons?domain=site.example&sz=64')).loads).toEqual([]);
  });
});

describe('the chat when it opens', () => {
  it('does not put this device in a list of relays', () => {
    expect(readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8')).not.toMatch(/registerAsRelay|lib\/onion/);
  });
});

describe('an alert that passes through our server', () => {
  it('says what the list of chats says', () => {
    const chat = readFileSync('components/terminal/LedgerChatV2.tsx', 'utf8');
    expect(chat).toMatch(/const shown = previewWords\(formatMessagePreview\(/);
    expect(chat).toMatch(/pushRelayText\(ledgerSettings, chatMuted, shown,/);
  });
  it('and nothing that is not words, wherever it is', () => {
    for (const c of ['[LOCATION]40.4168,-3.7038', '[LIVELOCATION]40.4168,-3.7038', '[Forwarded] [LIVELOCATION]40.4,-3.7', 'Disappearing: [LIVELOCATION]40.4', '__REPLY__a__SNIPPET__b__::__BURN_10__::[LIVELOCATION]40.4,-3.7',
      '__AUDIO__data:audio/webm;base64,AA', '__MEDIA__:{"cid":"Qm","k":"K"}', '{"type":"hl.escrow_invite","version":1}', '{"v":2,"type":"hl.attachment","secret":"K"}', '[Forwarded] {"type":"hl.attachment","secret":"K"}', ' {"type":"ledger.record","v":1}',
      '[ATTACHMENT:image/png]data:x|a', '[GIF]https://media3.giphy.com/x', '[PREMIUM:gold]', '__STICKER__cat', '__REPLY__a__SNIPPET__b__::[LOCATION]40.4,-3.7']) expect(previewText(c), c).toBe('');
    for (const c of ['nos vemos a las 10', '[GIF] me encanta', '[GIF: gato]', 'he dicho {"type"}', '{"type":"module"} va en package.json', '10:30 en la puerta', '__Init__ es de Python', 'nota: __TODO__ mirar esto: luego', 'el hl. no, el otro']) expect(previewText(c)).toBe(c);
  });
});
