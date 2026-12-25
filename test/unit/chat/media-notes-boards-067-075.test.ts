/**
 * Wave 38: designs 067 (photo viewer) and 075 (private notes).
 * 067: who sent the photo and when in the header, Reply and Save at the bottom, Escape closes it.
 * 075: the note under the header says what the code does (notes reach your other devices),
 * each note is a card with when it was written and its actions always visible, nothing pulses,
 * and clearing uses the shared ConfirmDialog with the truth about your other devices.
 */
import fs from 'node:fs';
import { sentAtDate, viewerHeading } from '@/lib/chat/media-viewer';
import { noteWhen } from '@/lib/chat/note-when';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
const when = (d: Date) => `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;

describe('photo viewer heading (067)', () => {
  it('reads XMTP nanoseconds, milliseconds, dates and numeric strings; rejects the rest', () => {
    const ms = Date.UTC(2026, 11, 11, 17, 4);
    expect(sentAtDate(ms * 1e6)?.getTime()).toBe(ms);
    expect(sentAtDate(ms)?.getTime()).toBe(ms);
    expect(sentAtDate(new Date(ms))?.getTime()).toBe(ms);
    expect(sentAtDate(String(ms * 1e6))?.getTime()).toBe(ms);
    expect(sentAtDate(BigInt(ms) * BigInt(1e6))?.getTime()).toBe(ms);
    for (const bad of [null, undefined, 0, -5, NaN, Infinity, '', 'soon', {}, new Date('x')]) expect(sentAtDate(bad)).toBeNull();
  });

  it('one-to-one: the other person, then the time; your own photo says You', () => {
    const sentAt = Date.UTC(2026, 11, 11, 17, 4);
    expect(viewerHeading({ isMe: false, sender: 'Sara Ruiz', chat: 'Sara Ruiz', isGroup: false, sentAt }, { you: 'Tú' }, when))
      .toEqual({ title: 'Sara Ruiz', meta: '11/12' });
    expect(viewerHeading({ isMe: true, sender: null, chat: 'Sara Ruiz', isGroup: false, sentAt }, { you: 'Tú' }, when))
      .toEqual({ title: 'Tú', meta: '11/12' });
  });

  it('group: the member, then the group and the time; the group name never twice', () => {
    const sentAt = Date.UTC(2026, 11, 11, 17, 4);
    expect(viewerHeading({ isMe: false, sender: 'Nuria Úbeda', chat: 'Estudio Arce', isGroup: true, sentAt }, { you: 'You' }, when))
      .toEqual({ title: 'Nuria Úbeda', meta: 'Estudio Arce · 11/12' });
    expect(viewerHeading({ isMe: false, sender: '  ', chat: 'Estudio Arce', isGroup: true, sentAt }, { you: 'You' }, when))
      .toEqual({ title: 'Estudio Arce', meta: '11/12' });
  });

  it('nothing known: an empty title (the viewer says Photo) and no guessed time', () => {
    expect(viewerHeading({ isMe: false, isGroup: false }, { you: 'You' }, when)).toEqual({ title: '', meta: '' });
  });
});

describe('photo viewer on the board structure (067)', () => {
  const v = code('components/chat/MediaViewer.tsx');
  const chat = code('components/terminal/LedgerChatV2.tsx');

  it('dark screen with one h1, a 44 px close button and the meta line', () => {
    expect((v.match(/<h1\b/g) || []).length).toBe(1);
    expect(v).toMatch(/className="ld-icon-btn[^"]*" aria-label=\{t\('Close'\)\}/);
    expect(v).toMatch(/\{title \|\| t\('Photo'\)\}/);
    expect(v).toMatch(/className="ld-meta/);
    expect(v).toContain('aria-modal="true"');
    expect(v).toMatch(/e\.key === 'Escape'\) onClose\(\)/);
  });

  it('actions are icon and word, Reply only when there is a message, Save is the download', () => {
    expect(v).toMatch(/\{onReply \? \(/);
    expect(v).toMatch(/<CornerUpLeft[^>]*\/>\s*\{t\('Reply'\)\}/);
    expect(v).toMatch(/<a href=\{url\} download="ledger-chat-photo"[\s\S]*?<Download[^>]*\/>\s*\{t\('Save'\)\}/);
    expect(v).not.toMatch(/Forward|Delete|onForward|onDelete/);
  });

  it('nothing pulses or zooms; it fades once and not with reduced motion; no hover-only action', () => {
    expect(v).toContain('ld-m-fade');
    expect(v).not.toMatch(/animate-|zoom-in|infinite|group-hover|opacity-0/);
  });

  it('the chat opens it with who sent the photo and when, and Reply quotes that message', () => {
    expect(chat).toContain("import { MediaViewer } from '@/components/chat/MediaViewer';");
    expect(chat).toMatch(/onOpenLightbox=\{\(url\) => \{\s*setLightboxImg\(url\);[\s\S]{0,200}setLightboxFrom\(\{\s*msg,\s*\.\.\.viewerHeading\(/);
    expect(chat).toMatch(/<MediaViewer[\s\S]{0,400}setReplyingTo\(lightboxFrom\.msg\)/);
    expect(chat).not.toMatch(/animate-in zoom-in-95/);
  });

  it('the conversation harness shows it without network (&state=viewer) and has a shot', () => {
    const h = code('components/chat/e2e/ChatListHarness.tsx');
    expect(h).toMatch(/param\('state'\) === 'viewer' \? HARNESS_PHOTO : null/);
    expect(h).toContain('data:image/svg+xml');
    expect(read('scripts/ui/screenshots.mjs')).toContain("['harness-conversation-viewer', '/chat?e2e=conversation&state=viewer']");
  });
});

describe('when a note was written (075)', () => {
  const labels = { today: 'Today', yesterday: 'Yesterday' };
  const now = new Date(2026, 11, 15, 10, 0).getTime();

  it('today and yesterday by name, older by date, the year only when it differs', () => {
    expect(noteWhen(new Date(2026, 11, 15, 8, 12).getTime(), now, labels, 'en-GB')).toBe('Today, 08:12');
    expect(noteWhen(new Date(2026, 11, 14, 23, 59).getTime(), now, labels, 'en-GB')).toBe('Yesterday, 23:59');
    expect(noteWhen(new Date(2026, 11, 11, 18, 4).getTime(), now, labels, 'en-GB')).toBe('11 Dec, 18:04');
    expect(noteWhen(new Date(2025, 11, 11, 18, 4).getTime(), now, labels, 'en-GB')).toBe('11 Dec 2025, 18:04');
  });

  it('just after midnight a note from 23:59 is yesterday, and a bad time is empty', () => {
    const justAfter = new Date(2026, 11, 15, 0, 1).getTime();
    expect(noteWhen(new Date(2026, 11, 14, 23, 59).getTime(), justAfter, labels, 'en-GB')).toBe('Yesterday, 23:59');
    expect(noteWhen(0, now, labels)).toBe('');
    expect(noteWhen(NaN, now, labels)).toBe('');
  });
});

describe('private notes on the board structure (075)', () => {
  // Raw source: accept="image/*" in this file would look like the start of a comment to code().
  const n = read('components/chat/PrivateNotesView.tsx');

  it('the note under the header tells the truth: your other devices, no one else, not even us', () => {
    expect(n).toContain("tr('Sent end-to-end encrypted, and only to your other devices. Not even we can read it. On this device, your screen lock protects it, as it protects your messages.')");
    expect(n).not.toContain('never sent anywhere');
    expect(n).toMatch(/className="ld-note[^"]*" data-notes-privacy=""/);
    expect(code('lib/sync/runtime.ts')).toMatch(/export async function syncPrivateNoteOp/);
  });

  it('one h1, and a still skeleton while the notes load', () => {
    expect((n.match(/<h1\b/g) || []).length).toBe(1);
    expect(n).toMatch(/!loaded && \([\s\S]{0,200}role="status" aria-label=\{tr\('Loading notes'\)\}/);
    expect(n).not.toMatch(/animate-pulse|shimmer/);
  });

  it('each note is a card with when it was written, and its actions are always there at 36 px', () => {
    expect(n).toMatch(/<li key=\{n\.id\} data-note="">\s*<div className="ld-card ld-card--pad">/);
    expect(n).toMatch(/noteWhen\(n\.createdAt, Date\.now\(\), \{ today: tr\('Today'\), yesterday: tr\('Yesterday'\) \}\)/);
    const at = n.indexOf('data-note-actions=""');
    expect(at).toBeGreaterThan(0);
    const row = n.slice(n.lastIndexOf('<div', at), n.indexOf('</div>', at));
    expect(row).not.toMatch(/opacity-0|group-hover/);
    expect((row.match(/w-9 h-9/g) || []).length).toBe(4);
    expect(row).not.toMatch(/w-8 h-8/);
  });

  it('a checklist item is a real checkbox with a 44 px target', () => {
    expect(n).toMatch(/role="checkbox" onClick=\{\(\) => void patch\(n, \{ done: !n\.done \}\)\} className="w-full min-h-\[44px\]/);
    expect(n).toContain('aria-checked={!!n.done}');
  });

  it('recording is an icon and a word; nothing pulses', () => {
    expect(n).not.toContain('lg-rec-dot');
    expect(n).toMatch(/<MicIcon size=\{18\}[^>]*\/>[\s\S]{0,300}tr\('Recording…'\)/);
  });

  it('clearing uses the shared ConfirmDialog and says it reaches your other devices', () => {
    expect(n).toContain("import { ConfirmDialog } from './ui/ConfirmDialog';");
    expect(n).toMatch(/<ConfirmDialog\s+open=\{confirmClear\}/);
    expect(n).toContain("tr('Every note is deleted on this device and on your other devices. This cannot be undone.')");
    expect(n).toMatch(/syncPrivateNotesClear\(wallet, Date\.now\(\)\)/);
    expect(n).not.toMatch(/role="alertdialog"/);
    expect(n).toMatch(/!menu && !drawer && !confirmClear\) onClose\(\)/);
  });
});

describe('texts of the wave (067, 075)', () => {
  it('every new sentence is in es, de, ru and zh', () => {
    const keys = [
      'Sent end-to-end encrypted, and only to your other devices. Not even we can read it. On this device, your screen lock protects it, as it protects your messages.',
      'Loading notes',
      'Every note is deleted on this device and on your other devices. This cannot be undone.',
      'Save', 'Reply', 'Photo', 'Close', 'You', 'Today', 'Yesterday',
    ];
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const dict = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of keys) expect(dict[k], `${lang}: ${k}`).toBeTruthy();
    }
  });
});
