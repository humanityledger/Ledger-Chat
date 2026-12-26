/**
 * K4 (26 Dec 2026): what somebody who can touch the stored bytes, or who sends the message, can do with an attachment
 * (lib/chat/remote-attachment.ts, lib/chat/large-file.ts). Every change must stop it before anything is shown or saved.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  attachmentPreview, cleanFilename, decryptAttachment, encodeAttachmentMessage, encryptAttachment, isAttachmentMessage, parseAttachmentMessage, sha256Hex,
} from '@/lib/chat/remote-attachment';
import { quotable } from '@/lib/assistant/handoff';
import { searchableOf } from '@/lib/chat/local-search';
import { storyReplyBody } from '@/lib/chat/story-replies';
import { plainSnippet } from '@/lib/communities/interactions';
import { previewText } from '@/lib/push/previewText';
import { parseLargeFileMessage, PIECE_BYTES, receiveLargeFile, sendLargeFile, type LargeFileMessage } from '@/lib/chat/large-file';

/** The storage, with the bytes at hand. */
function storage() {
  const files = new Map<string, Uint8Array>();
  let n = 0;
  const f = (async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      const bytes = new Uint8Array(await new Response(init.body as BodyInit).arrayBuffer()), id = (++n).toString(16).padStart(32, '0');
      files.set(id, bytes);
      return Response.json({ url: `/api/chat/attachments/${id}`, contentDigest: await sha256Hex(bytes) });
    }
    const bytes = files.get(String(url).split('/').pop()!);
    return bytes ? new Response(bytes as unknown as BodyInit) : new Response(null, { status: 404 });
  }) as typeof fetch;
  return { files, f };
}
/** Three pieces, the last one short. The first bytes of each say which it is. */
const big = (mark: number) => { const b = new Uint8Array(PIECE_BYTES * 2 + 1000); for (const i of [0, 1, 2]) b[i * PIECE_BYTES] = mark + i; return new Blob([b]); };
const sink = () => { const wrote: number[] = []; const s = { wrote, ended: '' as string, async write(b: Uint8Array) { wrote.push(b[0]); }, async close() { s.ended = 'whole'; return null; }, async abort() { s.ended = 'thrown away'; } }; return s; };
afterEach(() => vi.restoreAllMocks());

describe('a large file, in pieces', () => {
  it('nothing of it is given as the file unless every piece is the one, in its place, and none is missing', async () => {
    const { files, f } = storage();
    const send = async (mark: number) => parseLargeFileMessage(await sendLargeFile(big(mark), { filename: 'a.bin', mimeType: 'application/x' }, { fetchImpl: f, directUpload: false }))!;
    const [one, other] = [await send(1), await send(9)];
    const whole = sink();
    await receiveLargeFile(one, whole, { fetchImpl: f });
    expect([whole.wrote, whole.ended]).toEqual([[1, 2, 3], 'whole']);
    const [p0, p1, p2] = one.pieces;
    const cases: Record<string, Partial<LargeFileMessage>> = {
      'two swapped': { pieces: [p1, p0, p2] },
      'one twice': { pieces: [p0, p0, p2] },
      'the last one left out': { pieces: [p0, p1], contentLength: PIECE_BYTES * 2 },
      'one more': { pieces: [p0, p1, p2, p2], contentLength: PIECE_BYTES * 3 + 1000 },
      'one of another file': { pieces: [p0, other.pieces[1], p2] },
      'another key': { secret: other.secret },
      'another salt': { salt: other.salt },
      'another beginning of the nonce': { noncePrefix: other.noncePrefix },
      'a length that is not': { contentLength: one.contentLength - 1 },
    };
    for (const [name, change] of Object.entries(cases)) {
      const s = sink();
      await expect(receiveLargeFile({ ...one, ...change }, s, { fetchImpl: f }), name).rejects.toThrow();
      expect(s.ended, name).toBe('thrown away');
    }
    // The storage changes one bit of the last piece, or cuts it.
    const id = p2.split('.')[0], kept = files.get(id)!;
    for (const bad of [Uint8Array.from(kept, (b, i) => (i === 5 ? b ^ 1 : b)), kept.slice(0, -1), new Uint8Array(0)]) {
      files.set(id, bad);
      const s = sink();
      await expect(receiveLargeFile(one, s, { fetchImpl: f })).rejects.toThrow('does not match');
      expect(s.ended).toBe('thrown away');
    }
  }, 60_000);
});

describe('one attachment', () => {
  it('a change in any of the bytes, or in the key, opens nothing', async () => {
    const plain = new TextEncoder().encode('una foto'), e = await encryptAttachment(plain), other = await encryptAttachment(plain);
    expect(await decryptAttachment(e.ciphertext, e)).toEqual(plain);
    for (let i = 0; i < e.ciphertext.length; i++) {
      const c = Uint8Array.from(e.ciphertext); c[i] ^= 1;
      await expect(decryptAttachment(c, e)).rejects.toThrow('digest');
      // Also when who changed the bytes could change the digest too.
      await expect(decryptAttachment(c, { ...e, contentDigest: await sha256Hex(c) })).rejects.toThrow('could not be decrypted');
    }
    for (const k of ['secret', 'salt', 'nonce'] as const) await expect(decryptAttachment(e.ciphertext, { ...e, [k]: other[k] })).rejects.toThrow('could not be decrypted');
  });
});

const KEY = { secret: 'a1'.repeat(32), salt: 'b2'.repeat(32), nonce: 'c3'.repeat(12) };
const message = (filename: string) => encodeAttachmentMessage({ kind: 'file', url: `/api/chat/attachments/${'0'.repeat(32)}`, contentDigest: 'd'.repeat(64), ...KEY, contentLength: 10, mimeType: 'application/pdf', filename });

describe('the name is chosen by whoever sends it', () => {
  it('cannot read as another kind of file', () => {
    expect(cleanFilename('informe_\u202efdp.exe')).toBe('informe_fdp.exe');
    expect(cleanFilename(`foto.jpg${' '.repeat(120)}.exe`)).toBe('foto.jpg .exe');
    for (const c of ['\u200f', '\u2066', '\u2069', '\u200b', '\u00ad', '\u2028', '\u061c', '\ufeff']) expect(cleanFilename(`a${c}b.pdf`)).toBe('ab.pdf');
    // Cut in the middle: the end says what it is.
    const long = cleanFilename(`${'factura '.repeat(40)}.pdf.exe`);
    expect(long).toHaveLength(160);
    expect(long.endsWith('.exe')).toBe(true);
    expect(cleanFilename('a\u0085b\u0000c.pdf')).toBe('a_b_c.pdf');
    expect(cleanFilename('../../etc/passwd')).toBe('.._.._etc_passwd');
    expect(cleanFilename('informe de señas 汉字 😀.pdf')).toBe('informe de señas 汉字 😀.pdf');
    // What joins or parts letters stays between them, never in the end of the name; and an emoji is not cut in two.
    for (const good of ['👨\u200d👩\u200d👧\u200d👦.jpg', 'نامه\u200cهای من.pdf', 'क्\u200dष.pdf', 'copia.tar.gz']) expect(cleanFilename(good)).toBe(good);
    expect(cleanFilename('foto\u200d.e\u200dxe')).toBe('foto.exe');
    expect(cleanFilename(`foto.jpg${'\u2800'.repeat(60)}${'\u3164'.repeat(60)}.exe`)).toBe('foto.jpg.exe');
    const cut = cleanFilename(`${'x'.repeat(155)}${'😀'.repeat(5)}.pdf`);
    expect(cut).toBe(`${'x'.repeat(155)}.pdf`);
    for (const nothing of ['', '\u202e', '   ', null, undefined]) expect(cleanFilename(nothing)).toBe('attachment');
  });
  it('is cleaned when it arrives too: another app can send what it likes', () => {
    const raw = message('x').replace('"filename":"x"', '"filename":"informe_\\u202efdp.exe"');
    expect(parseAttachmentMessage(raw)!.filename).toBe('informe_fdp.exe');
    const large = JSON.stringify({ type: 'hl.largefile', v: 1, kind: 'file', scheme: 'aes-256-gcm-hkdf-sha256-pieces', secret: KEY.secret, salt: KEY.salt, noncePrefix: 'c3'.repeat(8), pieceBytes: PIECE_BYTES, contentLength: 5, mimeType: 'application/pdf', filename: 'a/\u202efdp.exe', pieces: [`${'0'.repeat(32)}.${'d'.repeat(64)}`] });
    expect(parseLargeFileMessage(large)!.filename).toBe('a_fdp.exe');
  });
});

describe('the key of an attachment is never words', () => {
  const secrets = Object.values(KEY);
  const clean = (s: string) => { for (const k of secrets) expect(s).not.toContain(k); };
  const good = message('contrato.pdf');
  const bad = [good.replace('"v":1', '"v":2'), good.replace('"kind":"file"', '"kind":"hologram"'), good.slice(0, -40), `  ${good}`, good.replace('/api/chat', 'https://x.example')];

  it('not in a notice, a search, a reply to a story or the words of a community; nor of one that does not parse', () => {
    clean(attachmentPreview(parseAttachmentMessage(good)));
    for (const c of [good, ...bad]) {
      expect(isAttachmentMessage(c), c.slice(0, 60)).toBe(true);
      for (const whole of [c, `__REPLY__a1__SNIPPET__x__::${c}`]) {
        expect(previewText(whole)).toBe('');
        expect(quotable(whole, (x) => isAttachmentMessage(String(x).split('__::').pop()))).toBeNull(); // As the chat asks (carriesSecret).
      }
      clean(JSON.stringify(searchableOf(c)));
      expect(storyReplyBody(c)).toEqual({ kind: 'other' });
      clean(plainSnippet(c));
    }
  });
  it('and what looks like one inside a sentence is not', () => {
    for (const c of ['hola', '{"type":"hl.attachments"}', 'mira {"type":"hl.attachment"}', '', null, 7]) expect(isAttachmentMessage(c)).toBe(false);
  });
});
