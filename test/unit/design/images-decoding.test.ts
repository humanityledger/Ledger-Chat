/**
 * M-018 (23 Dec 2026): every image in the chat, communities and gifts is decoded off the main
 * thread (decoding="async"), so a long thread or a sticker grid does not stutter while images
 * arrive. loading="lazy" only where the box has a fixed size (avatars, link previews, grids):
 * in the thread an unsized image that loads late would make the chat jump, and Safari has no
 * scroll anchoring.
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Each JSX <img …> tag, with braces respected (an arrow inside onLoad has a ">"). */
function imgTags(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/<img(?=[\s/])/g)) {
    let depth = 0;
    for (let j = m.index!; j < src.length; j++) {
      const ch = src[j];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0) { out.push(src.slice(m.index!, j + 1)); break; }
    }
  }
  return out;
}

describe('images', () => {
  const files = execSync("git ls-files 'components/chat/**/*.tsx' 'components/communities/**/*.tsx' 'components/gifts/**/*.tsx'", { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  it('every <img> in the chat, communities and gifts decodes asynchronously', () => {
    const missing = files.flatMap((f) => imgTags(readFileSync(f, 'utf8')).filter((t) => !/decoding=/.test(t)).map((t) => `${f}: ${t.slice(0, 80)}`));
    expect(missing, missing.join('\n')).toEqual([]);
  });
  it('thread images with no fixed height are not lazy (no jumps while scrolling up)', () => {
    for (const f of ['components/chat/RemoteAttachmentBubble.tsx', 'components/chat/PrivateNotesView.tsx']) {
      expect(imgTags(readFileSync(f, 'utf8')).some((t) => /loading="lazy"/.test(t)), f).toBe(false);
    }
  });
});
