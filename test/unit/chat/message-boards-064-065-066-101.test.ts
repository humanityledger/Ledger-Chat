/**
 * Wave 37, one message: designs 064 (message menu), 065 (emoji, stickers and GIF), 066 (voice note)
 * and 101 (sticker in the chat). Each sentence these screens add is backed by the code it describes;
 * what the boards draw and the code does not do (pause a recording, listen before sending) stays out.
 */
import fs from 'node:fs';
import { EDIT_WINDOW_MS, editTimeLeft, withinEditWindow } from '@/lib/chat/message-authority';
import { EXPRESSION_NOTES, expressionNote } from '@/lib/chat/expression-notes';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

const chat = read('components/terminal/LedgerChatV2.tsx');
const menuStart = chat.indexOf('aria-label={tr("Message actions")}');
const menu = chat.slice(menuStart, chat.indexOf('document.body', menuStart));
const NOW = Date.UTC(2026, 11, 15, 12);
const H = 60 * 60 * 1000;

describe('edit window left (064)', () => {
  it('whole hours while an hour or more is left, rounded down', () => {
    expect(editTimeLeft({ sentAtNs: NOW }, NOW)).toEqual({ unit: 'h', n: 24 });
    expect(editTimeLeft({ sentAtNs: NOW - 1000 }, NOW)).toEqual({ unit: 'h', n: 23 });
    expect(editTimeLeft({ sentAtNs: NOW - 5.5 * H }, NOW)).toEqual({ unit: 'h', n: 18 });
    expect(editTimeLeft({ sentAtNs: NOW - 23 * H }, NOW)).toEqual({ unit: 'h', n: 1 });
  });

  it('whole minutes in the last hour, never zero while the window is open', () => {
    expect(editTimeLeft({ sentAtNs: NOW - 23 * H - 1 }, NOW)).toEqual({ unit: 'min', n: 59 });
    expect(editTimeLeft({ sentAtNs: NOW - EDIT_WINDOW_MS + 90_000 }, NOW)).toEqual({ unit: 'min', n: 1 });
    expect(editTimeLeft({ sentAtNs: NOW - EDIT_WINDOW_MS + 10 }, NOW)).toEqual({ unit: 'min', n: 1 });
    expect(editTimeLeft({ sentAtNs: NOW - EDIT_WINDOW_MS }, NOW)).toEqual({ unit: 'min', n: 1 });
  });

  it('null exactly when the menu would not offer Edit: window closed or time unknown', () => {
    for (const sentAtNs of [NOW - EDIT_WINDOW_MS - 1, NOW - 3 * EDIT_WINDOW_MS, undefined, null, 'x', 0, -5]) {
      expect(editTimeLeft({ sentAtNs }, NOW)).toBeNull();
      expect(withinEditWindow({ sentAtNs }, NOW)).toBe(false);
    }
    for (const sentAtNs of [NOW, NOW - H, NOW - EDIT_WINDOW_MS, BigInt(NOW) * 1_000_000n, String(NOW - H)]) {
      expect(editTimeLeft({ sentAtNs }, NOW)).not.toBeNull();
      expect(withinEditWindow({ sentAtNs }, NOW)).toBe(true);
    }
  });

  it('nanosecond timestamps read as milliseconds', () => {
    expect(editTimeLeft({ sentAtNs: BigInt(NOW - 2.5 * H) * 1_000_000n }, NOW)).toEqual({ unit: 'h', n: 21 });
  });
});

describe('message menu on the board (064)', () => {
  it('keeps the board order: Reply, Forward, Copy, Pin, Save, Details, Edit, then deleting last', () => {
    const at = (s: string) => { const i = menu.indexOf(s); expect(i, s).toBeGreaterThan(-1); return i; };
    const order = ['{tr("Reply")}', '{tr("Forward")}', '{tr("Copy")}', 'tr("Pin message")', 'tr("Save message")', '{tr("Details")}', '{tr("Edit")}', '{tr("Delete for me")}', '{tr("Delete for everyone")}'];
    const pos = order.map(at);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });

  it('keeps every action the app had before the board', () => {
    for (const s of ['tr("Reply in thread")', 'tr("Ask Ledger Studio")', 'tr("Send private payment")', 'tr("Send payment")', 'tr("Select")', 'tr("Report")', 'QUICK_EMOJIS.map']) {
      expect(menu).toContain(s);
    }
    // Deleting for everyone still asks first (design 076).
    expect(menu).toContain('if (contextMenu?.id) { setConfirmRevokeId(contextMenu.id); setContextMenu(null); }');
  });

  it('says under Edit how long it can still be edited, through t()', () => {
    expect(menu).toMatch(/withinEditWindow\(targetMsg as any\) && \(\s*<>/);
    expect(menu).toContain('const left = editTimeLeft(targetMsg);');
    // No new casts (PROMPT_INTEGRACION_TOTAL §10): the message type already carries sentAtNs.
    expect(menu).not.toContain('editTimeLeft(targetMsg as any)');
    expect(menu).toContain('data-testid="edit-window-note"');
    expect(menu).toContain('{tr("You can edit it for {time} more.", { time })}');
    expect(menu).toContain('tr("{n} h", { n: left.n })');
    expect(menu).toContain('tr("{n} min", { n: left.n })');
  });

  it('uses the ld tokens, not inherited colours, and 36 px reaction targets', () => {
    expect(menu).not.toMatch(/#(?:4a505c|d93036|8a1f23|e5484d|fff0f0|f2f4f7|eaecf0|eceef2)\b/i);
    expect(menu).toContain('text-[var(--ld-danger)]');
    expect(menu).toContain('className="w-9 h-9 flex items-center justify-center text-[18px]');
    expect(menu).not.toContain('hover:scale-125');
  });
});

describe('voice note (066)', () => {
  it('recording is a word and an icon, nothing that pulses', () => {
    expect(chat).not.toContain('lg-rec-dot');
    expect(chat).toContain('data-testid="voice-recording-status"');
    expect(chat).toContain('{tr("Recording")}');
    const rec = chat.slice(chat.indexOf('{isRecording ? ('), chat.indexOf('{tr("Cancel")}', chat.indexOf('{isRecording ? (')));
    expect(rec).toContain('<Mic size={16}');
    expect(rec).not.toMatch(/#c0362c/);
    expect(chat).not.toContain('bg-[#fdeeec] text-[#c0362c] px-3 py-1.5 rounded-full');
  });

  it('says it is encrypted on this device, which prepareAttachmentMessage does before sending', () => {
    expect(chat).toContain('{tr("Encrypted on this device before it is sent.")}');
    const send = read('lib/chat/send-attachment.ts');
    expect(send).toMatch(/encrypt in the browser/);
    expect(chat).toMatch(/const \{ message: audioMsg \} = await prepareAttachmentMessage\(voiceBlob, \{/);
  });

  it('does not offer what the recorder cannot do (pause, listen before sending)', () => {
    expect(chat).not.toMatch(/tr\("Pause recording"\)|tr\("Listen before sending"\)/);
    expect(chat).toContain('onClick={cancelRecording}');
    expect(chat).toContain('onClick={stopRecording}');
  });

  it('the player shows one length while stopped and a speed of 1× with a 36 px target', () => {
    const audio = code('components/chat/CustomAudioPlayer.tsx');
    expect(audio).toContain('{isPlaying && duration > 0 && <span>{formatTime(duration)}</span>}');
    expect(audio).toContain('{playbackRate}×');
    expect(audio).toMatch(/lg-pill px-2 h-9 min-w-9/);
    expect(audio).not.toContain('{playbackRate}x');
  });
});

describe('emoji, stickers and GIF (065) and stickers in the chat (101)', () => {
  it('one note per tab, true to the code', () => {
    expect(expressionNote('emoji', false)).toBe(EXPRESSION_NOTES.emoji);
    expect(expressionNote('sticker', false)).toBe(EXPRESSION_NOTES.stickerTapOnly);
    expect(expressionNote('sticker', true)).toBe(EXPRESSION_NOTES.stickerOnArrival);
    expect(expressionNote('gif', true)).toBe(EXPRESSION_NOTES.gif);
  });

  it('the notes rest on code that does what they say', () => {
    const picker = read('components/chat/ExpressionPicker.tsx');
    expect(picker).toMatch(/emojiStyle=\{'native' as unknown as EmojiStyle\}/);
    const host = read('components/chat/StickerSceneHost.tsx');
    expect(host).toMatch(/return localStorage\.getItem\(PREF_KEY\) === 'on';/); // off unless turned on
    expect(host).toMatch(/a tap still plays one/);
    const gifs = read('app/api/gifs/route.ts');
    expect(gifs).toMatch(/process\.env\.GIPHY_API_KEY/);
    expect(gifs).toMatch(/MEDIA_HOST = \/\^https:\\\/\\\/media\\d\*\\\.giphy\\\.com\\\/\//);
    expect(picker).toMatch(/fetch\(`\/api\/gifs\?q=/);
    expect(read('lib/i18n/messages/es.json')).toContain('"Sticker effects": "Efectos de stickers"');
  });

  it('the panel shows the note through t() and reads the sticker setting', () => {
    const picker = code('components/chat/ExpressionPicker.tsx');
    expect(picker).toContain('data-testid="expression-note"');
    expect(picker).toContain('{tr(expressionNote(tab, stickerFx))}');
    expect(picker).toContain('const [stickerFx] = useState(stickerEffectsEnabled);');
  });

  it('fixed on the way: the emoji search and sections were English in every language', () => {
    const picker = code('components/chat/ExpressionPicker.tsx');
    expect(picker).toContain('searchPlaceholder={tr("Search emojis")}');
    expect(picker).not.toContain('searchPlaceholder="Search emojis"');
    // EmojiTab is its own component: it needs its own t().
    expect(picker).toMatch(/function EmojiTab\(\{ onEmoji \}: \{ onEmoji: \(e: string\) => void \}\) \{\s*const tr = useT\(\);/);
    expect(picker).toMatch(/categories=\{EMOJI_CATEGORIES\.map\(\(\[category, name\]\) => \(\{ category, name: tr\(name\) \}\)\)/);
  });

  it('no coloured dot on the sticker pack name, and the name is translated', () => {
    const picker = code('components/chat/ExpressionPicker.tsx');
    expect(picker).not.toContain('pack.accent');
    expect(picker).toContain('{tr(pack.name)}');
  });
});

describe('texts (064, 065, 066, 101)', () => {
  const KEYS = [
    '{n} h', '{n} min', 'You can edit it for {time} more.', 'Encrypted on this device before it is sent.', 'Recording',
    'Search emojis', 'Frequently used', 'Smileys and people', 'Animals and nature', 'Food and drink', 'Travel and places',
    'Activities', 'Objects', 'Symbols', 'Flags', ...Object.values(EXPRESSION_NOTES),
  ];
  it('every sentence is in es, de, ru and zh', () => {
    for (const lang of ['es', 'de', 'ru', 'zh']) {
      const m = JSON.parse(read(`lib/i18n/messages/${lang}.json`));
      for (const k of KEYS) expect(m[k], `${lang}: ${k}`).toBeTruthy();
      expect(m['You can edit it for {time} more.']).toContain('{time}');
      expect(m['{n} h']).toContain('{n}');
    }
  });

  it('the emoji category names in the picker are the ones checked above', () => {
    const picker = read('components/chat/ExpressionPicker.tsx');
    for (const k of KEYS.slice(6, 15)) expect(picker).toContain(`'${k}']`);
  });
});
