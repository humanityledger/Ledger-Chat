'use client';
/**
 * The top of the Chats list, without data: the section title with its two actions (wide screens),
 * the identity bar with requests and More (phones) and the search field. LedgerChatV2
 * passes values and handlers; the More menu comes in as `menu`. Pure, so the chat list harness
 * (/chat?e2e=chatlist) mounts the same markup that the app draws.
 */
import React from 'react';
import { Bell, MoreHorizontal, Search, X } from 'lucide-react';
import { BellIcon, PlusIcon } from '@/components/chat/icons/LedgerIcons';
import { GoldTick } from '@/components/personhood/GoldTick';
import { useT } from '@/lib/i18n/client';

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#141900]';

/** The count on the requests bell: never more than "9+". */
function RequestCount({ n, className }: { n: number; className: string }) {
  if (n <= 0) return null;
  return (
    <span className={`${className} min-w-[16px] h-4 px-1 rounded-full brand-count text-[12px] font-semibold leading-4 text-center tabular-nums ring-2 ring-white`} aria-hidden="true">
      {n > 9 ? '9+' : n}
    </span>
  );
}

export function ChatListDesktopTitle({ title, showActions, pendingRequestCount, onRequests, onNewChat }: {
  title: string;
  showActions: boolean;
  pendingRequestCount: number;
  onRequests: () => void;
  onNewChat: () => void;
}) {
  const tr = useT();
  return (
    <div className="hidden md:flex items-center justify-between gap-3 pt-2">
      <h1 className="text-[26px] text-[#141900] font-display font-normal leading-[1.06] tracking-[-0.045em]">{title}</h1>
      {showActions && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRequests}
            className="relative w-10 h-10 rounded-xl lg-card hover:bg-[#f9f3ea] flex items-center justify-center text-[#141900] transition-colors"
            title={tr("Contact requests")}
            aria-label={pendingRequestCount > 0 ? tr("Contact requests, {pendingRequestCount} new", { pendingRequestCount }) : tr("Contact requests")}
          >
            <BellIcon size={18} />
            <RequestCount n={pendingRequestCount} className="absolute -top-1 -right-1" />
          </button>
          <button type="button" onClick={onNewChat} className="w-10 h-10 rounded-xl bg-[#141900] lg-ink hover:bg-[#292e17] flex items-center justify-center text-white transition-colors" title={tr("New chat")} aria-label={tr("New chat")}>
            <PlusIcon size={18} weight={2} />
          </button>
        </div>
      )}
    </div>
  );
}

export function ChatListMobileBar(p: {
  avatar: React.ReactNode;
  name: string;
  verified: boolean;
  /** The address once a name is known, else "Add your name". */
  subtitle: string;
  /** Tooltip: the full address. */
  addressTitle?: string;
  pendingRequestCount: number;
  moreOpen: boolean;
  menu: React.ReactNode;
  onProfile: () => void;
  onRequests: () => void;
  onToggleMore: () => void;
}) {
  const tr = useT();
  return (
    <div className="flex md:hidden items-center justify-between gap-2">
      <button
        type="button"
        className={`flex items-center gap-2.5 min-w-0 flex-1 rounded-xl -ml-1 px-1 py-1 hover:bg-[#f2ede4] transition-colors text-left ${FOCUS}`}
        onClick={p.onProfile}
        title={p.addressTitle}
      >
        {p.avatar}
        <span className="flex flex-col min-w-0">
          {/* Your own name: the name of your document and the gold tick once verified (ZKPassport). */}
          <span className="flex items-center gap-1 text-[15px] font-semibold text-[#141900] leading-tight min-w-0">
            <span className="truncate">{p.name}</span>
            {p.verified ? <GoldTick size={15} /> : null}
          </span>
          <span className="text-[12px] text-[#626554] truncate leading-tight mt-0.5 tabular-nums">{p.subtitle}</span>
        </span>
        <span className="sr-only">{tr("Your profile and settings")}</span>
      </button>
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={p.onRequests}
          className={`icon-btn relative w-9 h-9 rounded-full hover:bg-[#f2ede4] flex items-center justify-center text-[#141900] transition-colors ${FOCUS}`}
          title={tr("Contact requests")}
          aria-label={p.pendingRequestCount > 0 ? tr("Contact requests, {pendingRequestCount} new", { pendingRequestCount: p.pendingRequestCount }) : tr("Contact requests")}
        >
          <Bell size={17} strokeWidth={1.75} />
          <RequestCount n={p.pendingRequestCount} className="absolute top-0.5 left-[19px]" />
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={p.onToggleMore}
            className={`icon-btn w-9 h-9 rounded-full flex items-center justify-center text-[#141900] transition-colors ${FOCUS} ${p.moreOpen ? 'lg-recessed' : 'hover:bg-[#f2ede4]'}`}
            title={tr("More")}
            aria-label={tr("More")}
            aria-haspopup="menu"
            aria-expanded={p.moreOpen}
          >
            <MoreHorizontal size={18} strokeWidth={1.75} />
          </button>
          {p.menu}
        </div>
      </div>
    </div>
  );
}

/** Search this device (045), or start a chat with an @username, a link or an address (Enter). */
export function ChatListSearch({ value, onChange, onEnter }: { value: string; onChange: (v: string) => void; onEnter: () => void }) {
  const tr = useT();
  return (
    <div className="relative">
      <div className="absolute inset-y-0 left-0 pl-3 flex items-center justify-center pointer-events-none">
        <Search size={16} strokeWidth={1.9} className="text-[#626554]" aria-hidden="true" />
      </div>
      <input
        id="ledger-new-chat-input"
        type="text"
        placeholder={tr("Search or start a new chat")}
        aria-label={tr("Search or start a new chat")}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && onEnter()}
        className={`w-full h-10 md:h-11 lg-recessed rounded-full pl-9 ${value ? 'pr-11' : 'pr-3'} text-[15px] text-[#141900] placeholder:text-[#626554] border border-transparent focus:outline-none focus:bg-white focus:border-[#d3d4ce] transition-colors`}
      />
      {/* Design 045: the search is the list while the field has text; one tap brings the list back. */}
      {value ? (
        <button
          type="button"
          onClick={() => { onChange(''); document.getElementById('ledger-new-chat-input')?.focus(); }}
          aria-label={tr("Clear search")}
          className="icon-btn absolute inset-y-0 right-1 my-auto w-9 h-9 rounded-full flex items-center justify-center text-[#4b4f3b] hover:bg-[#f2ede4]"
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
