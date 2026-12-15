/**
 * Design 102 (a video in the chat): the browser's player with its length and size on one line,
 * metadata only until play, and no action that only appears on hover.
 */
import fs from 'node:fs';
import { dataUrlBytes, videoMetaLabel } from '@/lib/chat/video-meta';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

describe('video line (102)', () => {
  it('length and size, or whichever is known, never a guess', () => {
    expect(videoMetaLabel(38.4, 9 * 1024 * 1024)).toBe('0:38 · 9.0 MB');
    expect(videoMetaLabel(3725, null)).toBe('1:02:05');
    expect(videoMetaLabel(null, 640 * 1024)).toBe('640 KB');
    expect(videoMetaLabel(Number.POSITIVE_INFINITY, null)).toBeNull(); // a stream reports Infinity
    expect(videoMetaLabel(Number.NaN, 0)).toBeNull();
    expect(videoMetaLabel(undefined, undefined)).toBeNull();
  });

  it('the size of an inline video is read from its data: URL without decoding it', () => {
    expect(dataUrlBytes('data:video/mp4;base64,AAAA')).toBe(3);
    expect(dataUrlBytes('data:video/mp4;base64,AAA=')).toBe(2);
    expect(dataUrlBytes('data:video/mp4;base64,AA==')).toBe(1);
    expect(dataUrlBytes('data:text/plain,hello')).toBeNull(); // not base64
    expect(dataUrlBytes('blob:https://x/1')).toBeNull();
    expect(dataUrlBytes('data:video/mp4;base64,')).toBeNull();
    expect(dataUrlBytes(null)).toBeNull();
  });
});

describe('video on the board structure (102)', () => {
  it('InlineVideo keeps the native player, metadata only, and shows the line under it', () => {
    const v = code('components/chat/InlineVideo.tsx');
    expect(v).toContain('preload="metadata"');
    expect(v).toContain('controls');
    expect(v).toContain('onLoadedMetadata');
    expect(v).toMatch(/<figcaption[\s\S]*\{meta\}/);
    expect(v).toContain('tr("Video, {details}", { details: meta })');
  });

  it('both places that draw a video use it, the attachment one with its real size', () => {
    expect(code('components/chat/RemoteAttachmentBubble.tsx')).toMatch(/<InlineVideo src=\{data\.url\} bytes=\{att\.contentLength\}/);
    expect(code('components/chat/RemoteAttachmentBubble.tsx')).not.toMatch(/<video /);
    expect(code('components/chat/MessageBubble.tsx')).toMatch(/<InlineVideo src=\{attachment\.url\}/);
  });

  it('Save to vault on a photo or video is always there, not only on hover', () => {
    const b = code('components/chat/MessageBubble.tsx');
    const at = b.indexOf('aria-label={tr("Save to vault")}');
    expect(at).toBeGreaterThan(0);
    const button = b.slice(b.lastIndexOf('<button', at), at);
    expect(button).not.toMatch(/opacity-0|group-hover/);
    expect(button).toMatch(/w-9 h-9/);
  });

  it('the sentence is in es, de, ru and zh', () => {
    for (const lang of ['es', 'de', 'ru', 'zh']) expect(JSON.parse(read(`lib/i18n/messages/${lang}.json`))['Video, {details}']).toBeTruthy();
  });
});
