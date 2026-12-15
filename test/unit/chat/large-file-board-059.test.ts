/**
 * Design 059 (a large file in the chat), receiving side: the file, its size and that it comes in
 * pieces; while downloading a bar, bytes and pieces; states as an icon and a word; one labelled
 * action. The download itself (lib/chat/large-file.ts) does not change.
 */
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { largeFileProgress } from '@/lib/chat/large-file-view';
import { parseLargeFileMessage, PIECE_BYTES } from '@/lib/chat/large-file';
import { LargeFileBubble } from '@/components/chat/LargeFileBubble';
import { FIXTURE_MEDIA_MESSAGES } from '@/components/chat/e2e/chatFixtures';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const MB = 1024 * 1024;

describe('large file progress (059)', () => {
  it('counts whole pieces, and a finished download is every piece', () => {
    const total = 486 * MB;
    expect(largeFileProgress(total, 0)).toEqual({ pct: 0, piecesDone: 0, pieces: 31 });
    expect(largeFileProgress(total, 9 * PIECE_BYTES + 5)).toMatchObject({ piecesDone: 9, pieces: 31 });
    expect(largeFileProgress(total, total)).toEqual({ pct: 100, piecesDone: 31, pieces: 31 });
  });

  it('never goes past the end or below zero, and survives a bad size', () => {
    expect(largeFileProgress(10 * MB, 50 * MB)).toEqual({ pct: 100, piecesDone: 1, pieces: 1 });
    expect(largeFileProgress(10 * MB, -1)).toEqual({ pct: 0, piecesDone: 0, pieces: 1 });
    expect(largeFileProgress(0, 5)).toEqual({ pct: 0, piecesDone: 0, pieces: 0 });
    expect(largeFileProgress(Number.NaN, Number.NaN)).toEqual({ pct: 0, piecesDone: 0, pieces: 0 });
  });
});

describe('large file card on the board structure (059)', () => {
  const fixture = FIXTURE_MEDIA_MESSAGES.find(m => m.id === 'm9')!;
  const file = parseLargeFileMessage(fixture.content)!;

  it('the harness fixture is a valid large-file message', () => {
    expect(file).not.toBeNull();
    expect(file.pieces.length).toBe(77);
  });

  it('at rest: name, size and pieces, encrypted as an icon and a word, one labelled Download', () => {
    const html = renderToStaticMarkup(React.createElement(LargeFileBubble, { file, isMe: false }));
    expect(html).toContain('ld-card ld-card--pad');
    expect(html).toContain('planos-finales.zip');
    expect(html).toContain('1.2 GB · downloads in pieces');
    expect(html).toMatch(/ld-status ld-status--muted"><svg[^]*?End-to-end encrypted/);
    expect(html).toMatch(/class="ld-btn ld-btn--secondary flex-1"><svg[^]*?Download<\/button>/);
    expect(html).toContain('border-bottom-left-radius:6px');
  });

  it('every state is an icon and a word, nothing only on hover, no legacy colours', () => {
    const src = code('components/chat/LargeFileBubble.tsx');
    expect(src).toContain('ld-status ld-status--ok');
    expect(src).toContain('ld-status ld-status--danger');
    expect(src).toMatch(/role="alert"/);
    expect(src).toContain('t("{done} of {total} · {piecesDone} of {pieces} pieces"');
    expect(src).not.toMatch(/hover:|#0a7a55|transition-\[width\]|animate-/);
    // Behaviour unchanged: the same download, sinks and cancel.
    expect(src).toContain('receiveLargeFile(file, sink, { signal: ctrl.current.signal, onProgress: (p) => setDone(p.done) })');
    expect(src).toContain('(await diskSink(file.filename)) ?? blobSink(file.mimeType)');
    expect(src).toContain('onClick={() => ctrl.current?.abort()}');
  });

  it('texts in es, de, ru and zh; harness and screenshot', () => {
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const m = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of ['{size} · downloads in pieces', '{done} of {total} · {piecesDone} of {pieces} pieces', 'Decrypting on this device']) expect(m[k], `${lang}: ${k}`).toBeTruthy();
    }
    expect(read('components/chat/e2e/ChatListHarness.tsx')).toContain("param('state') === 'media' ? FIXTURE_MEDIA_MESSAGES : FIXTURE_MESSAGES");
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-conversation-media', '/chat?e2e=conversation&state=media']");
  });
});
