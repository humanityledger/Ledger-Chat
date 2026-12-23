"use client";
/**
 * Search in this chat (design 074). The bar keeps what the app did (Enter / ↑ ↓ jump between matches
 * in the thread); under it, the design's list of results, by kind (messages, files, links), each one
 * a row that jumps to the message. It searches the text people see: a file by its name, a reply by
 * its own words, never the encoded data of an attachment. Nothing typed here leaves the device.
 */
import React, { useMemo, useCallback, useRef, useEffect } from "react";
import { GlassTabs } from '@/components/ui/GlassTabs';
import { motion, AnimatePresence } from "framer-motion";
import { Search, X, ChevronUp, ChevronDown } from "lucide-react";
import { LdNote } from "@/components/ledger-ds";
import { useT } from '@/lib/i18n/client';

export interface SearchableMessage {
  id: string;
  content: string;
  sentAt?: Date | number;
  /** The message is yours ("You" in the results). */
  mine?: boolean;
}

interface InChatSearchProps {
  open: boolean;
  messages: SearchableMessage[];
  onClose: () => void;
  /** Called when a match is selected — parent should scroll to this message ID */
  onNavigate: (messageId: string) => void;
  /** The other person's name, for their results. */
  peerName?: string;
}

export type SearchKind = 'messages' | 'files' | 'links';

/** What a person can search in a message, and what kind it is. Internal markers are not text. */
export function searchable(content: string): { text: string; kind: SearchKind } | null {
  if (typeof content !== 'string' || !content) return null;
  const att = content.match(/^\[ATTACHMENT:[^\]]*\][\s\S]*\|([^|]+)$/);
  if (att) return { text: att[1], kind: 'files' };
  let text = content;
  if (text.startsWith('__REPLY__')) text = text.split('__::').slice(1).join('__::');
  if (text.startsWith('__') || text.startsWith('[ATTACHMENT:')) return null;
  return { text, kind: /https?:\/\/\S+/i.test(text) ? 'links' : 'messages' };
}

// Escapes special regex characters in the query string
function escapeRegex(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Highlights occurrences of `query` inside `text` and returns an array of
 * React nodes with highlighted spans.
 */
export function highlightMatches(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const parts = text.split(new RegExp(`(${escapeRegex(query)})`, "gi"));
  return parts.map((part, i) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <mark key={i} className="bg-[#fdecc8] text-[#141900] rounded-[2px] px-[1px]">{part}</mark>
    ) : (
      part
    )
  );
}

/** A window of the text around the first match, so the match is visible on one or two lines. */
function around(text: string, q: string): string {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 40) return text;
  return '…' + text.slice(i - 30);
}

function when(t?: Date | number): string {
  if (t === undefined) return '';
  const d = new Date(t);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

export function InChatSearch({ open, messages, onClose, onNavigate, peerName }: InChatSearchProps) {
  const t = useT();
  const [query, setQuery] = React.useState("");
  const [kind, setKind] = React.useState<SearchKind>('messages');
  const [currentIdx, setCurrentIdx] = React.useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input when panel opens
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 80);
      setQuery("");
      setKind('messages');
      setCurrentIdx(0);
    }
  }, [open]);

  // Every match with its kind (most recent last, as in the thread)
  const all = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const out: Array<SearchableMessage & { text: string; kind: SearchKind }> = [];
    for (const m of messages) {
      const s = searchable(m.content);
      if (s && s.text.toLowerCase().includes(q)) out.push({ ...m, ...s });
    }
    return out;
  }, [messages, query]);
  const counts = useMemo(() => ({
    messages: all.filter(m => m.kind === 'messages').length,
    files: all.filter(m => m.kind === 'files').length,
    links: all.filter(m => m.kind === 'links').length,
  }), [all]);
  const results = useMemo(() => all.filter(m => m.kind === kind), [all, kind]);
  const matchIds = useMemo(() => results.map(m => m.id), [results]);
  const total = matchIds.length;

  // Navigate through results
  const navigate = useCallback(
    (dir: 1 | -1) => {
      if (total === 0) return;
      const next = (currentIdx + dir + total) % total;
      setCurrentIdx(next);
      onNavigate(matchIds[next]);
    },
    [currentIdx, matchIds, onNavigate, total]
  );

  // Keyboard shortcuts inside the search bar
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === "Enter") navigate(e.shiftKey ? -1 : 1);
    },
    [navigate, onClose]
  );

  // Notify parent of first match whenever query changes
  useEffect(() => {
    if (matchIds.length > 0) {
      setCurrentIdx(0);
      onNavigate(matchIds[0]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchIds]);

  const tabs: Array<[SearchKind, string]> = [['messages', t("Messages")], ['files', t("Files")], ['links', t("Links")]];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="relative z-20"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ type: "spring", stiffness: 420, damping: 30 }}
          data-testid="in-chat-search"
        >
          <div className="lg-bar flex items-center gap-1 px-2 py-1.5">
            <div className="flex-1 min-w-0 flex items-center gap-2 h-10 px-3 rounded-full lg-recessed focus-within:ring-2 focus-within:ring-[#141900]">
              <Search size={15} strokeWidth={2} className="text-[#626554] shrink-0" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                placeholder={t("Search in this chat…")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                className="flex-1 bg-transparent text-[15px] text-[#141900] placeholder:text-[#626554] outline-none focus:outline-none focus-visible:outline-none min-w-0 [&::-webkit-search-cancel-button]:appearance-none"
                aria-label={t("Search messages")}
              />
              {query.trim() && (
                <span className="text-[12px] text-[#626554] tabular-nums shrink-0" aria-live="polite">
                  {total === 0 ? t("No results") : `${currentIdx + 1} / ${total}`}
                </span>
              )}
            </div>
            <button type="button" disabled={total === 0} onClick={() => navigate(-1)} className="icon-btn w-11 h-11 rounded-full flex items-center justify-center text-[#141900] disabled:opacity-30 hover:bg-[#f2ede4] transition-colors" aria-label={t("Previous match")}>
              <ChevronUp size={18} strokeWidth={2} />
            </button>
            <button type="button" disabled={total === 0} onClick={() => navigate(1)} className="icon-btn w-11 h-11 rounded-full flex items-center justify-center text-[#141900] disabled:opacity-30 hover:bg-[#f2ede4] transition-colors" aria-label={t("Next match")}>
              <ChevronDown size={18} strokeWidth={2} />
            </button>
            <button type="button" onClick={onClose} className="icon-btn w-11 h-11 rounded-full flex items-center justify-center text-[#141900] hover:bg-[#f2ede4] transition-colors" aria-label={t("Close search")}>
              <X size={18} strokeWidth={2} />
            </button>
          </div>

          {query.trim() && (
            <div className="absolute left-0 right-0 top-full lg-canvas border-b border-black/[0.06] max-h-[min(60dvh,520px)] overflow-y-auto px-4 pt-3 pb-4 flex flex-col gap-3">
              <GlassTabs tone="ink" role="tablist" aria-label={t("Kind of result")} className="flex gap-1.5">
                {tabs.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={kind === id}
                    onClick={() => { setKind(id); setCurrentIdx(0); }}
                    className={`icon-btn h-9 px-3.5 rounded-full text-[13px] whitespace-nowrap transition-colors ${kind === id ? 'bg-[#141900] lg-ink text-white font-semibold' : 'lg-card text-[#141900] font-medium hover:bg-[#f9f3ea]'}`}
                  >
                    {label}{counts[id] > 0 ? <span className="tabular-nums">{' · '}{counts[id]}</span> : null}
                  </button>
                ))}
              </GlassTabs>
              {results.length === 0 ? (
                <p className="ld-meta py-2">{t("Nothing found for “{query}”.", { query: query.trim() })}</p>
              ) : (
                <ul className="ld-card [&>li+li]:border-t [&>li+li]:border-[#e8e8e6]" aria-label={t("Results")}>
                  {results.map((m, i) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => { setCurrentIdx(i); onNavigate(m.id); }}
                        aria-current={i === currentIdx ? 'true' : undefined}
                        className={`w-full text-left px-4 py-3 min-h-[56px] transition-colors ${i === currentIdx ? 'bg-[#f2ede4]' : 'hover:bg-[#f9f3ea]'}`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[#141900] truncate">{m.mine ? t("You") : (peerName || t("Them"))}</span>
                          <span className="text-[12px] text-[#626554] tabular-nums shrink-0">{when(m.sentAt)}</span>
                        </span>
                        <span className="block text-[14px] text-[#141900] leading-snug mt-0.5 line-clamp-2 break-words">{highlightMatches(around(m.text, query.trim()), query.trim())}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <LdNote>{t("The search runs on this device. Nothing you type here leaves it.")}</LdNote>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
