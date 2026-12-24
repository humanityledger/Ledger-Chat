'use client';
/**
 * Designs 045 (search) and 046 (no results): what the chat list shows while the search field has
 * text. Pure, like ChatListRow: LedgerChatV2 and the chat list harness (/chat?e2e=chatlist&q=…)
 * mount the same markup. The search itself is lib/chat/local-search.ts and runs on this device;
 * this component makes no request.
 */
import React from 'react';
import { Archive, AtSign, FileText, Lock, MessageSquare, Search, SearchX, Users } from 'lucide-react';
import { GlassTabs } from '@/components/ui/GlassTabs';
import { useT } from '@/lib/i18n/client';
import {
  PREVIEW_PER_KIND, SEARCH_KINDS, firstWordOf,
  type SearchItem, type SearchKind, type SearchResult, type SnippetPart,
} from '@/lib/chat/local-search';

export interface LocalSearchResultsProps {
  query: string;
  result: SearchResult;
  kind: SearchKind;
  onKind: (k: SearchKind) => void;
  onOpenChat: (chatId: string) => void;
  onOpenMessage: (chatId: string, item: SearchItem) => void;
  /** «Search only “…”» (046), shown when the query has more than one word. */
  onSearchFirstWord?: (word: string) => void;
  /** «Find a person by their username» (046): the exact username search that already exists. */
  onFindUsername?: () => void;
  avatar?: (chatId: string) => React.ReactNode;
  timeOf: (ms: number) => string;
  bytesOf?: (n: number) => string;
}

function Marked({ parts }: { parts: SnippetPart[] }) {
  return (
    <>
      {parts.map((p, i) => (p.hit
        ? <mark key={i} className="bg-transparent text-[var(--ld-ink)] font-semibold">{p.text}</mark>
        : <React.Fragment key={i}>{p.text}</React.Fragment>))}
    </>
  );
}

function Section({ label, count, onSeeAll, children, id }: { label: string; count: number; onSeeAll?: () => void; children: React.ReactNode; id: string }) {
  const tr = useT();
  return (
    <section className="px-4 md:px-3 pt-3" aria-label={tr(label)} data-search-section={id}>
      <div className="flex items-center gap-2 px-1 pb-2 min-h-[28px]">
        <p className="ld-label flex-1">{tr(label)}<span className="tabular-nums">{' · '}{count}</span></p>
        {onSeeAll && (
          <button type="button" onClick={onSeeAll} className="ld-btn ld-btn--text min-h-[36px] px-2 text-[13px]">{tr("See all")}</button>
        )}
      </div>
      <div className="ld-card">{children}</div>
    </section>
  );
}

const ICON = { size: 18, strokeWidth: 1.75, 'aria-hidden': true } as const;

export function LocalSearchResults(p: LocalSearchResultsProps) {
  const tr = useT();
  const { result, kind } = p;
  const counts = { chats: result.chats.length, messages: result.messages.length, files: result.files.length };
  const limit = (k: keyof typeof counts) => (kind === 'all' ? PREVIEW_PER_KIND[k] : Infinity);
  const show = (k: keyof typeof counts) => (kind === 'all' || kind === k) && counts[k] > 0;
  const seeAll = (k: keyof typeof counts) => (kind === 'all' && counts[k] > PREVIEW_PER_KIND[k] ? () => p.onKind(k) : undefined);
  const firstWord = firstWordOf(p.query);

  if (result.total === 0 && result.messagesSearched) {
    // Design 046: nothing here with those words, and the two ways on.
    return (
      <div className="flex flex-col pb-6" data-local-search-empty="">
        <div className="flex flex-col items-center text-center px-6 pt-10 pb-4">
          <div className="ld-row__icon w-16 h-16 rounded-[18px] mb-4 text-[var(--ld-ink)]" aria-hidden="true">
            <SearchX size={28} strokeWidth={1.6} />
          </div>
          <h2 className="ld-title">{tr("No results")}</h2>
          <p className="ld-meta !mt-1.5 max-w-[300px]">{tr("No chats, messages or files with those words on this device.")}</p>
        </div>
        {(firstWord && p.onSearchFirstWord) || p.onFindUsername ? (
          <section className="px-4 md:px-3">
            <div className="ld-card">
              {firstWord && p.onSearchFirstWord && (
                <button type="button" className="ld-row" onClick={() => p.onSearchFirstWord?.(firstWord)} data-search-first-word="">
                  <span className="ld-row__icon text-[var(--ld-ink)]"><Search {...ICON} /></span>
                  <span className="ld-row__text ld-body font-medium">{tr("Search only “{word}”", { word: firstWord })}</span>
                </button>
              )}
              {p.onFindUsername && (
                <button type="button" className="ld-row" onClick={p.onFindUsername} data-search-username="">
                  <span className="ld-row__icon text-[var(--ld-ink)]"><AtSign {...ICON} /></span>
                  <span className="ld-row__text ld-body font-medium">{tr("Find a person by their username")}</span>
                </button>
              )}
            </div>
          </section>
        ) : null}
        <div className="px-4 md:px-3 pt-4">
          <p className="ld-note"><Lock size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5" />{tr("Only what this app has already opened on this device is searched. Older messages and those from your other devices are not.")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col pb-6" data-local-search="">
      {/* The kinds only once messages and files are searched too (two letters or more). */}
      {result.total > 0 && result.messagesSearched && (
        <GlassTabs tone="ink" drag={false} items="button" role="group" aria-label={tr("What to search")} className="flex gap-1.5 overflow-x-auto no-scrollbar px-4 md:px-3 pt-3 pb-1" data-search-kinds="">
          {SEARCH_KINDS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={kind === id}
              onClick={() => p.onKind(id)}
              className={`icon-btn shrink-0 h-9 px-3.5 rounded-full text-[13px] whitespace-nowrap transition-colors ${kind === id ? 'bg-[#141900] lg-ink text-white font-semibold' : 'lg-card text-[#141900] font-medium hover:bg-[#f9f3ea]'}`}
            >
              {tr(label)}
              {id !== 'all' ? <span className="tabular-nums">{' · '}{counts[id]}</span> : null}
            </button>
          ))}
        </GlassTabs>
      )}

      {show('chats') && (
        <Section id="chats" label="Chats" count={counts.chats} onSeeAll={seeAll('chats')}>
          {result.chats.slice(0, limit('chats')).map(({ chat, name }) => (
            <button key={chat.id} type="button" className="ld-row" onClick={() => p.onOpenChat(chat.id)} data-search-chat={chat.id}>
              {p.avatar ? <span className="shrink-0" aria-hidden="true">{p.avatar(chat.id)}</span> : <span className="ld-row__icon text-[var(--ld-ink)]"><Users {...ICON} /></span>}
              <span className="ld-row__text">
                <span className="block ld-body font-medium truncate"><Marked parts={name} /></span>
                {(chat.group || chat.archived) && (
                  <span className="flex items-center gap-1.5 ld-small text-[var(--ld-text-3)]">
                    {chat.group ? <span>{tr("Group")}</span> : null}
                    {chat.group && chat.archived ? <span aria-hidden="true">·</span> : null}
                    {chat.archived ? <span className="inline-flex items-center gap-1"><Archive size={12} strokeWidth={2} aria-hidden="true" />{tr("Archived")}</span> : null}
                  </span>
                )}
              </span>
            </button>
          ))}
        </Section>
      )}

      {show('messages') && (
        <Section id="messages" label="Messages" count={counts.messages} onSeeAll={seeAll('messages')}>
          {result.messages.slice(0, limit('messages')).map(({ item, chat, snippet }) => (
            <button key={`${chat.id}|${item.id}`} type="button" className="ld-row" onClick={() => p.onOpenMessage(chat.id, item)} data-search-message={item.id}>
              <span className="ld-row__icon text-[var(--ld-ink)]"><MessageSquare {...ICON} /></span>
              <span className="ld-row__text">
                <span className="flex items-baseline gap-2">
                  <span className="flex-1 min-w-0 ld-body font-medium truncate">{chat.name}</span>
                  {item.atMs > 0 && <span className="shrink-0 ld-small tabular-nums text-[var(--ld-text-3)]">{p.timeOf(item.atMs)}</span>}
                </span>
                <span className="block ld-meta text-[var(--ld-text-2)] line-clamp-2 break-words">
                  {item.mine ? <>{tr("You")}{': '}</> : null}<Marked parts={snippet} />
                </span>
              </span>
            </button>
          ))}
        </Section>
      )}

      {show('files') && (
        <Section id="files" label="Files" count={counts.files} onSeeAll={seeAll('files')}>
          {result.files.slice(0, limit('files')).map(({ item, chat, name }) => (
            <button key={`${chat.id}|${item.id}`} type="button" className="ld-row" onClick={() => p.onOpenMessage(chat.id, item)} data-search-file={item.id}>
              <span className="ld-row__icon text-[var(--ld-ink)]"><FileText {...ICON} /></span>
              <span className="ld-row__text">
                <span className="block ld-body font-medium truncate"><Marked parts={name} /></span>
                <span className="block ld-small text-[var(--ld-text-3)] truncate">
                  {[item.mine ? tr("You") : chat.name, item.file?.bytes && p.bytesOf ? p.bytesOf(item.file.bytes) : null, item.atMs > 0 ? p.timeOf(item.atMs) : null].filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
          ))}
        </Section>
      )}

      {result.total > 0 && kind !== 'all' && counts[kind] === 0 && (
        <p className="px-6 py-8 text-center ld-meta" data-search-kind-empty={kind}>{tr("Nothing of this kind with those words.")}</p>
      )}

      {!result.messagesSearched && (
        <p className="px-6 pt-4 text-center ld-small" data-search-short="">{tr("Type one more letter to search messages and files.")}</p>
      )}

      <div className="px-4 md:px-3 pt-4">
        <p className="ld-note"><Lock size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5" />{tr("Searched on this device: the names of your chats, the last message of each one and the messages of the chats you opened recently. Nothing you type leaves it.")}</p>
      </div>
    </div>
  );
}
