"use client";
/**
 * Saved messages (design 069): a search field, one card per saved message with its actions always
 * visible (they used to appear only on mouse hover, so phones had none), and where they are kept.
 * They are kept in this browser and synced to your other devices over the account's own XMTP
 * device-sync channel (lib/sync/xmtpSyncChannel.ts, end to end encrypted; `savedmsg:` keys).
 */
import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Search, Trash2 } from 'lucide-react';
import { Sheet } from './ui/kit';
import { LdNote } from '@/components/ledger-ds';
import { useT } from '@/lib/i18n/client';

interface SavedMessage {
  id: string;
  content: string;
  savedAt: number;
}

interface SavedMessagesModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedMessages: SavedMessage[];
  onRemove: (id: string) => void;
  onJumpToMessage?: (id: string) => void;
}

/** What a saved message shows: the text without the app's internal prefixes. */
export function savedText(content: string): string {
  return content.replace(/^__URGENT__::/, '').replace(/^__REPLY__.*?__::/, '');
}

function when(t: number): string {
  const d = new Date(t);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export const SavedMessagesModal: React.FC<SavedMessagesModalProps> = ({ isOpen, onClose, savedMessages, onRemove, onJumpToMessage }) => {
  const t = useT();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const sorted = [...savedMessages].sort((a, b) => b.savedAt - a.savedAt);
    return needle ? sorted.filter(m => savedText(m.content).toLowerCase().includes(needle)) : sorted;
  }, [savedMessages, q]);

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title={t("Saved messages")}
      subtitle={savedMessages.length === 1 ? t("1 message") : t("{count} messages", { count: savedMessages.length })}
      wide
    >
      <div className="px-5 pb-5 flex flex-col gap-3" data-testid="saved-messages">
        {savedMessages.length > 0 && (
          <label className="relative block">
            <span className="sr-only">{t("Search saved messages")}</span>
            <Search size={16} strokeWidth={1.9} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#626554]" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder={t("Search saved messages")}
              className="w-full h-11 pl-9 pr-3 rounded-xl lg-card text-[15px] text-[#141900] placeholder:text-[#626554] outline-none focus:border-[#141900]"
            />
          </label>
        )}

        {savedMessages.length === 0 ? (
          <div className="flex flex-col items-center text-center py-10">
            <p className="ld-title">{t("No saved messages")}</p>
            <p className="ld-meta !mt-1 max-w-[300px]">{t("Hold a message, or right-click it, and choose Save message to keep it here.")}</p>
          </div>
        ) : list.length === 0 ? (
          <p className="ld-meta text-center py-8">{t("No saved message matches.")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map(m => (
              <li key={m.id} className="ld-card px-4 pt-3 pb-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="ld-small tabular-nums">{when(m.savedAt)}</span>
                  <span className="flex items-center -mr-2">
                    {onJumpToMessage && (
                      <button type="button" onClick={() => { onJumpToMessage(m.id); onClose(); }} className="icon-btn w-11 h-11 rounded-full flex items-center justify-center text-[#141900] hover:bg-[#f2ede4]" aria-label={t("Go to the message")} title={t("Go to the message")}>
                        <ArrowUpRight size={18} strokeWidth={1.9} />
                      </button>
                    )}
                    <button type="button" onClick={() => onRemove(m.id)} className="icon-btn w-11 h-11 rounded-full flex items-center justify-center text-[#c0362c] hover:bg-[#fdeeec]" aria-label={t("Remove from saved")} title={t("Remove from saved")}>
                      <Trash2 size={17} strokeWidth={1.9} />
                    </button>
                  </span>
                </div>
                <p className="ld-body pb-1.5 whitespace-pre-wrap break-words select-text">{savedText(m.content)}</p>
              </li>
            ))}
          </ul>
        )}

        <LdNote>{t("Saved messages stay on your devices. They travel between them end to end encrypted, never through a server that can read them.")}</LdNote>
      </div>
    </Sheet>
  );
};
