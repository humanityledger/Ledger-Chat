/**
 * Design 060 (22 Dec 2026): Files and links of one chat (ficha docs/plan/fichas/060-archivos-y-enlaces.md).
 * Built on this device from the messages already loaded; three tabs; links open in the browser and
 * the screen says the site sees the IP address. No per-chat storage figure (the code has none).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { encodeAttachmentMessage } from '@/lib/chat/remote-attachment';
import {
  AUTHOR_ME, AUTHOR_PEER, buildChatFiles, fileBadge, firstChatFilesTab, formatFileSize, groupByMonth,
  isOwnChatMessage, linkLabel,
} from '@/lib/chat/chat-files';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const ME = '0x00000000000000000000000000000000000000aa';
const INBOX_ME = 'inbox-me';
const self = { inboxId: INBOX_ME, address: ME };
const D = (iso: string) => Date.parse(iso);
const hex = (n: number) => 'ab'.repeat(n);
const att = (kind: 'image' | 'video' | 'file' | 'audio', filename: string, mimeType: string, contentLength = 2_400_000, extra: Record<string, unknown> = {}) =>
  encodeAttachmentMessage({ kind, url: `/api/chat/attachments/${'a'.repeat(32)}`, contentDigest: hex(32), secret: hex(32), salt: hex(32), nonce: hex(12), contentLength, mimeType, filename, ...extra } as any);

const msgs = [
  { id: 'p1', content: att('image', 'obra.jpg', 'image/jpeg'), senderInboxId: 'inbox-peer', sentAtNs: D('2026-12-12T10:00:00Z') },
  { id: 'v1', content: att('video', 'visita.mp4', 'video/mp4'), senderInboxId: INBOX_ME, sentAtNs: D('2026-12-11T10:00:00Z') },
  { id: 'f1', content: att('file', 'contrato-v3.pdf', 'application/pdf'), senderInboxId: INBOX_ME, sentAtNs: String(D('2026-12-12T09:00:00Z') * 1e6) },
  { id: 'f2', content: '[ATTACHMENT:application/zip]data:application/zip;base64,UEs=|planos-finales.zip', senderInboxId: 'inbox-peer', sentAtNs: D('2026-12-11T09:00:00Z') },
  { id: 'l1', content: 'Mira esto: https://catastro.gob.es/consulta y https://catastro.gob.es/consulta', fromPeer: true, sentAtNs: D('2026-12-10T09:00:00Z') },
  { id: 'l2', content: '__REPLY__l1__SNIPPET__x__::https://www.ledgerchat.org/docs/', senderAddress: ME.toUpperCase().replace('0X', '0x'), sentAtNs: D('2026-12-06T09:00:00Z') },
  { id: 'b1', content: '__BURN_10__::https://secret.example/one', senderInboxId: 'inbox-peer', sentAtNs: D('2026-12-12T11:00:00Z') },
  { id: 'c1', content: '__READ__l1', senderInboxId: 'inbox-peer', sentAtNs: D('2026-12-12T11:00:00Z') },
  { id: 'a1', content: att('audio', 'voice-note.webm', 'audio/webm', 4000, { durationSec: 3 }), senderInboxId: 'inbox-peer', sentAtNs: D('2026-12-12T11:00:00Z') },
  { id: 'g1', content: '[GIF]https://media3.giphy.com/media/x/giphy.gif', senderInboxId: 'inbox-peer', sentAtNs: D('2026-12-12T11:00:00Z') },
  { id: 'n1', content: 12345 },
  null,
];

describe('buildChatFiles (060)', () => {
  const idx = buildChatFiles(msgs, self);
  it('puts photos and videos, files and links in their three tabs, newest first', () => {
    expect(idx.media.map((m) => m.id)).toEqual(['p1', 'v1']);
    expect(idx.files.map((m) => m.id)).toEqual(['f1', 'f2']);
    expect(idx.links.map((m) => m.id)).toEqual(['l1', 'l2']);
    expect(Object.keys(idx).sort()).toEqual(['files', 'links', 'media']);
  });
  it('marks who sent each item with the rule of the message list', () => {
    expect(idx.media.map((m) => m.author)).toEqual([AUTHOR_PEER, AUTHOR_ME]);
    expect(idx.files.map((m) => m.author)).toEqual([AUTHOR_ME, AUTHOR_PEER]);
    expect(idx.links.map((m) => m.author)).toEqual([AUTHOR_PEER, AUTHOR_ME]);
  });
  it('reads XMTP nanoseconds and milliseconds alike', () => {
    expect(idx.files[0].at).toBe(D('2026-12-12T09:00:00Z'));
  });
  it('never indexes what disappears once read, control messages, voice notes, GIFs or bad rows', () => {
    const all = [...idx.media, ...idx.files, ...idx.links].map((m) => m.id);
    for (const id of ['b1', 'c1', 'a1', 'g1', 'n1']) expect(all).not.toContain(id);
  });
  it('a link repeated in one message is listed once; a reply counts by what it carries', () => {
    expect(idx.links.filter((l) => l.id === 'l1')).toHaveLength(1);
    expect(idx.links.find((l) => l.id === 'l2')?.tab === 'links' && (idx.links.find((l) => l.id === 'l2') as any).url).toBe('https://www.ledgerchat.org/docs/');
  });
  it('an empty or missing list gives three empty tabs', () => {
    expect(buildChatFiles(null, self)).toEqual({ media: [], files: [], links: [] });
    expect(buildChatFiles([], {})).toEqual({ media: [], files: [], links: [] });
  });
});

describe('helpers (060)', () => {
  it('isOwnChatMessage: isMe, fromPeer, inbox and address, case-insensitive; nothing else', () => {
    expect(isOwnChatMessage({ isMe: true }, {})).toBe(true);
    expect(isOwnChatMessage({ fromPeer: false }, {})).toBe(true);
    expect(isOwnChatMessage({ senderInboxId: 'INBOX-ME' }, self)).toBe(true);
    expect(isOwnChatMessage({ senderAddress: ME.toUpperCase() }, self)).toBe(true);
    expect(isOwnChatMessage({ senderInboxId: 'other' }, self)).toBe(false);
    expect(isOwnChatMessage({ senderInboxId: '' }, { inboxId: '' })).toBe(false);
    expect(isOwnChatMessage(null, self)).toBe(false);
  });
  it('firstChatFilesTab: photos, else files, else photos', () => {
    expect(firstChatFilesTab({ media: [1 as any], files: [], links: [] })).toBe('media');
    expect(firstChatFilesTab({ media: [], files: [1 as any], links: [] })).toBe('files');
    expect(firstChatFilesTab({ media: [], files: [], links: [1 as any] })).toBe('media');
  });
  it('fileBadge: extension, else MIME subtype, else FILE', () => {
    expect(fileBadge('contrato-v3.pdf')).toBe('PDF');
    expect(fileBadge('presupuesto-obra.xlsx')).toBe('XLSX');
    expect(fileBadge('archivo.tar.gz')).toBe('GZ');
    expect(fileBadge('notas', 'text/plain')).toBe('PLAI');
    expect(fileBadge('datos', 'application/x-zip')).toBe('ZIP');
    expect(fileBadge('raw', 'application/octet-stream')).toBe('FILE');
    expect(fileBadge('.env')).toBe('FILE');
    expect(fileBadge(undefined)).toBe('FILE');
  });
  it('linkLabel drops the scheme, www and a trailing slash', () => {
    expect(linkLabel('https://www.ledgerchat.org/docs/')).toBe('ledgerchat.org/docs');
    expect(linkLabel('http://catastro.gob.es')).toBe('catastro.gob.es');
  });
  it('formatFileSize writes B, KB, MB and GB', () => {
    expect(formatFileSize(500)).toBe('500 B');
    expect(formatFileSize(88 * 1024)).toBe('88 KB');
    expect(formatFileSize(2.4 * 1024 ** 2)).toBe('2.4 MB');
    expect(formatFileSize(1.2 * 1024 ** 3)).toBe('1.2 GB');
    expect(formatFileSize(2.4 * 1024 ** 2, 'es')).toBe('2,4 MB');
    expect(formatFileSize(1.2 * 1024 ** 3, 'de')).toBe('1,2 GB');
    expect(formatFileSize(undefined)).toBe('');
    expect(formatFileSize(-1)).toBe('');
  });
  it('groupByMonth: one group per month in list order; the year only when not this one', () => {
    const now = D('2026-12-22T12:00:00Z');
    const g = groupByMonth([{ at: D('2026-12-12T10:00:00Z') }, { at: D('2026-12-01T10:00:00Z') }, { at: D('2026-11-28T10:00:00Z') }, { at: D('2025-11-28T10:00:00Z') }, { at: 0 }], 'en', now);
    expect(g.map((x) => x.items.length)).toEqual([2, 1, 1, 1]);
    expect(g[0].label).toBe('December');
    expect(g[2].label).toMatch(/2025/);
    expect(g[3].label).toBe('');
    expect(groupByMonth([], 'es', now)).toEqual([]);
  });
});

describe('the Files and links screen (060)', () => {
  const src = read('components/chat/ChatFilesSheet.tsx');
  it('one h1 with the title, the chat name under it, Back as a 44 px button', () => {
    expect(src).toMatch(/<LdHeader title=\{<span id="chat-files-title">\{t\('Files and links'\)\}/);
    expect(src).toContain("backLabel={t('Back')}");
    expect(src).not.toMatch(/<h1\b/);
  });
  it('three tabs with the board labels, and a labelled search', () => {
    for (const k of ["t('Photos and videos')", "t('Files')", "t('Links')", "t('Search files and links')"]) expect(src).toContain(k);
    expect(src).toMatch(/<label htmlFor="chat-files-q"/);
    expect(src).toContain('<LdSegmented');
  });
  it('says the truth: built on this device, links seen by the site; no storage figure, no previews', () => {
    expect(src).toContain("t('A link opens in your browser. That site sees your IP address, as on any visit.')");
    expect(src).toContain("t('From the messages already on this device. Photos and files download encrypted and are decrypted here.')");
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/Free up|Liberar|useLinkPreview|link-preview|no ven tu IP/);
    expect(code).not.toMatch(/fetch\(/);
  });
  it('empty states per tab and for the search', () => {
    for (const k of ['No photos or videos yet', 'No files yet', 'No links yet', 'Nothing matches your search.']) expect(src).toContain(`t('${k}')`);
  });
  it('links open safely; nothing depends on hover; nothing loops; back and Escape close', () => {
    expect(src).toContain('rel="noopener noreferrer nofollow"');
    expect(src).not.toMatch(/hover:|onMouseEnter|group-hover/);
    expect(src).not.toMatch(/animate-(pulse|spin|ping|bounce)|repeat: Infinity/);
    expect(src).toContain('useBackLayer(true, close)');
    expect(src).toContain("e.key === 'Escape'");
  });
  it('the viewer sits outside the scrim, so a tap in it never closes the sheet (also in communities)', () => {
    for (const f of ['components/chat/ChatFilesSheet.tsx', 'components/communities/CommunityMediaSheet.tsx']) {
      const s = read(f);
      const scrimEnd = s.lastIndexOf('</div>\n');
      expect(s.indexOf('<Viewer items={media}'), f).toBeGreaterThan(scrimEnd);
    }
  });
  it('every text has its four translations', () => {
    const keys = [...src.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
    for (const l of ['es', 'de', 'ru', 'zh']) {
      const d = JSON.parse(read(`lib/i18n/messages/${l}.json`).replace(/^\uFEFF/, ''));
      for (const k of keys) expect(d[k], `${l}: ${k}`).toBeTruthy();
    }
  });
});

describe('harness and shots (060)', () => {
  it('/chat?e2e=conversation&sheet=files|links draws it with fixtures, and CI shoots both', () => {
    const h = read('components/chat/e2e/ChatSheetsHarness.tsx');
    expect(h).toContain("case 'files':");
    expect(h).toContain("case 'links':");
    const shots = read('scripts/ui/screenshots.mjs').match(/const HARNESS_SHEETS = \[([^\]]+)\]/)?.[1] ?? '';
    expect(shots).toContain("'files'");
    expect(shots).toContain("'links'");
  });
});

describe('Contact info opens it (060)', () => {
  const src = read('components/chat/ContactInfoPanel.tsx');
  it('from «Photos and files» and from «Links», with counts from the same index', () => {
    expect(src).toContain('onTap={() => setFilesTab(firstChatFilesTab(chatFiles))}');
    expect(src).toContain("onTap={() => setFilesTab('links')}");
    expect(src).toContain('value={String(chatFiles.media.length + chatFiles.files.length)}');
    expect(src).toContain('value={String(chatFiles.links.length)}');
    expect(src).toContain('<ChatFilesSheet');
  });
  it('the dialog that only repeated the count is gone; no name is guessed in a group', () => {
    expect(src).not.toContain("modal === 'media'");
    expect(src).not.toContain('Photos, files and GIFs in the messages loaded on this device.');
    expect(src).toContain('peerLabel={group ? undefined : displayName}');
  });
});
