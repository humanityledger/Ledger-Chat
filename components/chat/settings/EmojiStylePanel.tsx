'use client';

/**
 * Design 234 (Emoji: the device's own or the app's), 24 Dec 2026. Settings › Chat appearance › Emoji.
 * One choice as a radio group, the board's row of emoji drawn in the style that is on, and the note.
 *
 * Truth of the code (lib/chat/emoji-style.ts):
 *   - The synced setting `emoji_style` changes only how emoji are drawn on your screens: what you send is the same
 *     Unicode, and the other person sees what their own device or setting draws.
 *   - The app's emoji are Twemoji (art CC BY 4.0, font OFL-1.1), served from our own site and fetched only when this
 *     choice is on and an emoji is on screen; until then, and offline before the first download, the device's show.
 * Not from the board: "Los de Ledger Chat" (they are Twemoji, not drawn by us, and the licence asks for the credit)
 * and "Apple, Google o Microsoft" as the whole list (Samsung, Linux and others draw their own too).
 */

import React from 'react';
import { Eye, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { LdRadioGroup } from '@/components/ledger-ds';
import { EMOJI_LICENSE_URL, EMOJI_SAMPLE, emojiStyleOf, type EmojiStyle } from '@/lib/chat/emoji-style';

export function EmojiStylePanel({ value, onChange, onClose }: { value: unknown; onChange: (next: EmojiStyle) => void; onClose: () => void }) {
  const tr = useT();
  const style = emojiStyleOf(value);
  return (
    <div className="px-5 pb-5 flex flex-col gap-3" data-testid="settings-emoji">
      <div className="flex items-center justify-between gap-2">
        <h3 className="ld-title">{tr("Emoji")}</h3>
        <button type="button" onClick={onClose} aria-label={tr("Close")} className="ld-icon-btn"><X size={18} aria-hidden="true" /></button>
      </div>
      <p className="ld-label">{tr("Which emoji you see")}</p>
      <LdRadioGroup<EmojiStyle>
        label={tr("Which emoji you see")}
        value={style}
        onChange={onChange}
        options={[
          { value: 'system', label: tr("Your device's"), hint: tr("Apple, Google, Microsoft or others, depending on the device") },
          { value: 'app', label: tr("Twemoji"), hint: tr("The same on every device. Fetched once from our site, about 0.5 MB.") },
        ]}
      />
      {/* Drawn with the live setting, so it shows what the chats show. */}
      <div className="ld-card ld-card--pad" aria-hidden="true" data-testid="emoji-preview" data-emoji-style={style}>
        <p style={{ margin: 0, fontSize: 28, lineHeight: '36px', letterSpacing: 6 }}>{EMOJI_SAMPLE}</p>
      </div>
      <div className="ld-note">
        <span style={{ flex: 'none', marginTop: 2 }}><Eye size={16} aria-hidden="true" /></span>
        <span>
          {tr("The emoji you send are the same; only how they are drawn on your screen changes. The choice reaches your other devices.")}{' '}
          {tr("Twemoji art by Twitter and contributors, CC BY 4.0.")}{' '}
          <a href={EMOJI_LICENSE_URL} target="_blank" rel="noopener noreferrer" className="underline" style={{ color: 'var(--ld-ink)', fontWeight: 500 }}>{tr("Licence")}</a>
        </span>
      </div>
    </div>
  );
}
