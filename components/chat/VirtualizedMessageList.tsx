'use client';
import React, { useEffect, useLayoutEffect, useRef, useMemo, useCallback, useState } from 'react';
import { REVEAL_MESSAGE_EVENT } from '@/lib/chat/reveal-message';
import { renderKey } from '@/lib/chat/optimistic-send';
import { PeerTypingLottie } from '@/components/chat/ChatLottie';
import { useT } from '@/lib/i18n/client';
import { isTombstone } from '@/lib/chat/revoked-tombstone';
import { Trash2 } from 'lucide-react';

/** Design 077: where a message deleted for everyone was. No words, no menu, no reactions. */
function RevokedLine({ mine, name }: { mine: boolean; name?: string }) {
  const tr = useT();
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`} data-testid="revoked-message">
      <p className="max-w-[80%] flex items-center gap-1.5 px-3 py-2 rounded-2xl border border-dashed border-[#c9ced6] text-[14px] text-[#5b606b]">
        <Trash2 size={14} strokeWidth={2} aria-hidden="true" className="shrink-0" />
        {mine ? tr("You deleted this message") : name ? tr("{name} deleted this message", { name }) : tr("This message was deleted")}
      </p>
    </div>
  );
}

interface VirtualizedMessageListProps {
  messages: any[];
  activePeer: string;
  myAddress: string;
  clientInboxId?: string;
  /** `enter`: play the entrance (a message that arrived or was sent while this chat is open, once). */
  renderMessage: (msg: any, isMe: boolean, enter: boolean) => React.ReactNode;
  onLoadMore: () => void;
  isLoadingMore: boolean;
  isTyping?: boolean;
  typingLabel?: string;
  isSending?: boolean;
  /** Shown above the first message, inside the scrolling list (the encryption notice). */
  header?: React.ReactNode;
  /**
   * Changes when something outside the message changes how every row draws (selecting several
   * messages, design 078). Rows are memoised on the message; this makes them draw again.
   */
  renderVersion?: string;
  /** Who sent a message, for the line a deleted message leaves (design 077). */
  senderName?: (msg: any) => string | undefined;
}

/**
 * Windowing. A long conversation used to mount every bubble (thousands of DOM nodes and React
 * fibers on a mid-range phone). Only the newest WINDOW messages are mounted; when the reader
 * scrolls near the top, the next STEP older ones are mounted and the scroll position is kept, so
 * the content does not jump. Opening another conversation starts from the newest window again.
 * Bubbles have variable heights (media, polls, payments), so the window grows from the end
 * instead of measuring rows; no dependency is added (IntersectionObserver only).
 */
export const MESSAGE_WINDOW = 60;
export const MESSAGE_WINDOW_STEP = 40;

/**
 * Entrance animation, decided once per render key. A message animates when it is newer than the
 * moment this conversation was opened (sent or received live; history loaded later does not), and
 * only within ENTER_WINDOW_MS of that decision: a later remount (the window grows, the chat is
 * reopened) never plays it again.
 */
const ENTER_WINDOW_MS = 600;
const msgTimeMs = (m: any) => {
  const t = Number(m?.sentAtNs ?? 0);
  return t > 1e14 ? t / 1e6 : t;
};

const MemoizedMessageRow = React.memo(({
  msg,
  myAddressLower,
  clientInboxIdLower,
  renderMessage,
  enter,
}: {
  msg: any;
  myAddressLower: string;
  clientInboxIdLower: string;
  renderMessage: (msg: any, isMe: boolean, enter: boolean) => React.ReactNode;
  enter: boolean;
  renderVersion?: string;
}) => {
  const tr = useT();
  const senderLower = (msg.senderInboxId ?? '').toLowerCase();
  const isMe =
    (typeof msg.isMe === 'boolean' ? msg.isMe : false) ||
    (typeof msg.fromPeer === 'boolean' ? !msg.fromPeer : false) ||
    (clientInboxIdLower && !!senderLower && senderLower === clientInboxIdLower) ||
    (!!senderLower && senderLower === myAddressLower) ||
    (!!msg.senderAddress && msg.senderAddress.toLowerCase() === myAddressLower);

  return (
    <div className="w-full pb-1">
      {tr(renderMessage(msg, isMe, enter))}
    </div>
  );
}, (prev, next) =>
  prev.renderVersion === next.renderVersion &&
  prev.enter === next.enter &&
  prev.msg.id === next.msg.id &&
  prev.msg.content === next.msg.content &&
  prev.msg.edited === next.msg.edited &&
  prev.msg.status === next.msg.status &&
  prev.msg.failed === next.msg.failed &&
  prev.msg.reactions === next.msg.reactions &&
  prev.msg.pollVotes === next.msg.pollVotes &&
  prev.msg.burnAtNs === next.msg.burnAtNs
);
MemoizedMessageRow.displayName = 'MemoizedMessageRow';

export const VirtualizedMessageList: React.FC<VirtualizedMessageListProps> = ({
  messages,
  activePeer,
  myAddress,
  clientInboxId,
  renderMessage,
  renderVersion,
  senderName,
  onLoadMore,
  isLoadingMore,
  isTyping,
  typingLabel,
  isSending,
  header,
}) => {
  const tr = useT();
  const scrollRef = useRef<HTMLDivElement>(null);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  /** scrollHeight before older messages were mounted, to keep the reader's place. */
  const anchorRef = useRef<number | null>(null);
  const [windowSize, setWindowSize] = useState(MESSAGE_WINDOW);

  const myAddressLower = useMemo(() => myAddress.toLowerCase(), [myAddress]);
  const clientInboxIdLower = useMemo(() => (clientInboxId ?? '').toLowerCase(), [clientInboxId]);

  // Entrance decisions: render key -> time it was decided to animate (absent: never animates).
  const openedAtRef = useRef(Date.now());
  const enterRef = useRef<Map<string, number>>(new Map());
  const decidedRef = useRef<Set<string>>(new Set());
  const shouldEnter = (msg: any): boolean => {
    const key = renderKey(msg);
    if (!decidedRef.current.has(key)) {
      decidedRef.current.add(key);
      if (msgTimeMs(msg) >= openedAtRef.current - 1500) enterRef.current.set(key, Date.now());
    }
    const at = enterRef.current.get(key);
    return at !== undefined && Date.now() - at < ENTER_WINDOW_MS;
  };

  // Another conversation: back to the newest window, nothing in it animates.
  useEffect(() => {
    setWindowSize(MESSAGE_WINDOW);
    isNearBottomRef.current = true;
    openedAtRef.current = Date.now();
    enterRef.current.clear();
    decidedRef.current.clear();
  }, [activePeer]);

  // The list's own height changes (keyboard opening, composer growing, panel above): a reader at the
  // bottom stays at the bottom, without a scroll animation.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (isNearBottomRef.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const hiddenCount = Math.max(0, messages.length - windowSize);
  const visible = useMemo(() => (hiddenCount > 0 ? messages.slice(hiddenCount) : messages), [messages, hiddenCount]);

  const showOlder = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    anchorRef.current = el.scrollHeight;
    setWindowSize((w) => w + MESSAGE_WINDOW_STEP);
  }, []);

  // Jump to a message that is not mounted (search, pinned, saved, reply quote): mount up to it.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  useEffect(() => {
    const onReveal = (e: Event) => {
      const id = (e as CustomEvent<{ id?: string }>).detail?.id;
      if (!id) return;
      const list = messagesRef.current;
      const index = list.findIndex((m) => m?.id === id);
      if (index < 0) return;
      setWindowSize((w) => Math.max(w, list.length - index + 10));
    };
    window.addEventListener(REVEAL_MESSAGE_EVENT, onReveal);
    return () => window.removeEventListener(REVEAL_MESSAGE_EVENT, onReveal);
  }, []);

  // Mount older messages when the top sentinel comes into view.
  useEffect(() => {
    const root = scrollRef.current;
    const sentinel = topSentinelRef.current;
    if (!root || !sentinel || hiddenCount === 0 || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) showOlder();
      },
      { root, rootMargin: '400px 0px 0px 0px' },
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [hiddenCount, showOlder]);

  // Keep the reader's place after older messages were mounted above.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || anchorRef.current === null) return;
    el.scrollTop += el.scrollHeight - anchorRef.current;
    anchorRef.current = null;
  }, [windowSize]);

  const handleScroll = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    isNearBottomRef.current = scrollHeight - scrollTop - clientHeight < 120;
    if (scrollTop < 60 && !isLoadingMore && hiddenCount === 0) {
      onLoadMore();
    }
  }, [isLoadingMore, onLoadMore, hiddenCount]);

  // Rock-solid container-only scroll to bottom — never uses scrollIntoView
  // which can cause ancestor layout shifts or jumpy scrolling on webkit/blink.
  useLayoutEffect(() => {
    if (!scrollRef.current) return;
    const container = scrollRef.current;
    const lastMsg = messages[messages.length - 1];
    const isMe = lastMsg && (
      lastMsg.isMe ||
      lastMsg.senderAddress?.toLowerCase() === myAddressLower ||
      (clientInboxIdLower && lastMsg.senderInboxId?.toLowerCase() === clientInboxIdLower)
    );

    // Auto-scroll if user is already looking at the bottom, or if this user just sent a message
    if (isNearBottomRef.current || isMe) {
      // One jump to the end, no smooth scroll: the new bubble itself rises into place (transform),
      // so a scroll animation on top of it would be a second motion. Runs before paint (layout
      // effect), so the new bubble is never drawn below the fold first. A second pass on the next
      // frame covers a badge or image that changed the height meanwhile (no-op otherwise).
      container.scrollTop = container.scrollHeight;
      isNearBottomRef.current = true;
      const raf = requestAnimationFrame(() => { container.scrollTop = container.scrollHeight; });
      return () => cancelAnimationFrame(raf);
    }
  }, [messages.length, activePeer, isTyping, isSending, myAddressLower, clientInboxIdLower]);

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="flex-1 overflow-y-auto overscroll-contain flex flex-col px-3 py-4 sm:px-5 lg:px-8 space-y-2"
      style={{ WebkitOverflowScrolling: 'touch' }}
    >
      {hiddenCount > 0 && (
        <div ref={topSentinelRef} className="w-full flex justify-center shrink-0">
          <button
            type="button"
            onClick={showOlder}
            className="min-h-[44px] px-4 text-[13px] font-medium text-[#475061] hover:text-[#15171C] transition-colors duration-150 ease-out"
          >
            {hiddenCount === 1 ? tr("1 earlier message") : tr("{count} earlier messages", { count: hiddenCount })}
          </button>
        </div>
      )}
      {/* The notice belongs to the start of the conversation: shown once the oldest messages are. */}
      {header && hiddenCount === 0 ? <div className="shrink-0 -mt-2 mb-1">{header}</div> : null}
      {isLoadingMore && (
        <div className="h-10 w-full flex items-center justify-center shrink-0" role="status">
          <div className="text-xs text-[#5b606b] font-medium">{tr("Loading previous messages…")}</div>
        </div>
      )}
      {visible.map((msg: any) => (isTombstone(msg) ? (
        <RevokedLine
          key={renderKey(msg)}
          mine={(msg.senderInboxId && clientInboxIdLower ? String(msg.senderInboxId).toLowerCase() === clientInboxIdLower : String(msg.senderAddress || '').toLowerCase() === myAddressLower)}
          name={senderName?.(msg)}
        />
      ) : (
        <MemoizedMessageRow
          // Stable from the optimistic insert to the confirmed copy (renderKey): never remounts on send.
          key={renderKey(msg)}
          msg={msg}
          myAddressLower={myAddressLower}
          clientInboxIdLower={clientInboxIdLower}
          renderMessage={renderMessage}
          enter={shouldEnter(msg)}
          renderVersion={renderVersion}
        />
      )))}

      {/* Typing indicator inside the scroll flow to avoid compressing list height */}
      {isTyping && (
        <div className="hl-fade-in flex self-start items-start mt-2 ml-1" role="status" aria-label={typingLabel || tr("Typing")} data-testid="peer-typing">
          {/* The animation draws its own grey bubble with the three dots. */}
          <PeerTypingLottie />
        </div>
      )}

      {/* Sending micro-status inside the scroll flow */}
      {isSending && (
        <div className="flex self-end items-center gap-1.5 mt-1 mr-2 text-[12px] text-[#5b606b]" role="status">
          <span>{tr("Sending")}</span>
        </div>
      )}

      <div className="h-1 shrink-0" />
    </div>
  );
};
