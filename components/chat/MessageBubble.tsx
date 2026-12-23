"use client";

import { InlineVideo } from './InlineVideo';
import { revealMessage } from '@/lib/chat/reveal-message';
import { parseStoryReplyId, storyQuoteOwner } from '@/lib/chat/story-reply';
import { StoryQuote } from './status/StoryQuote';
import { sendStatusLabel } from '@/lib/chat/optimistic-send';
import { stickerRef } from '@/lib/chat/stickers';
import { claimAutoPlay, requestStickerScene } from './StickerSceneHost';
import React, { useState, useRef, useEffect } from 'react';
import { motion, useAnimation, PanInfo, AnimatePresence } from 'framer-motion';
import {
  XCircle,
  Forward, MapPin, Clock, Phone, PhoneMissed, PhoneIncoming, PhoneOutgoing, Video, Check, CheckCheck, Lock, LockOpen, ExternalLink,
  Heart, Waves, FileText, BarChart3, Wallet, Bot, Download, MessagesSquare, Users, Info, Flame, Plus,
} from 'lucide-react';
import { bubbleClasses } from '@/lib/chat/bubbleStyles';
import { toast } from 'sonner';
import { decodeCallEntry, callEntryLabel, callSummaryOf, formatDuration, CALL_LOG_PREFIX } from '@/lib/chat/callLog';
import { parseZkPaymentPayload, parseEscrowPayload, ZkPaymentResult } from '@/lib/zk/zkMoney';
import { parseTipPayload, ZkTip } from '@/lib/zk/zkCommunityPayments';
import { parseStreamPayload } from '@/lib/zk/zkStreaming';
import { parseInvoicePayload, ZkInvoice } from '@/lib/zk/zkInvoice';
import { CustomAudioPlayer } from './CustomAudioPlayer';
import { PREMIUM_STICKERS, RenderPremiumSticker } from './StickerPicker';
import { useLinkPreview, extractFirstUrl, LinkPreviewCard } from './LedgerLinkPreview';
import dynamic from 'next/dynamic';
import { isAgreementMessage } from '@/lib/aztec/agreement-message';
import { parseAgentMessage } from '@/lib/agents/protocol';
import { activeAgentFor, useLinkedAgents } from '@/lib/agents/linked-agents';
import { AgentMessageCard } from '@/components/agents/AgentMessageCard';
import { parseMeeting } from '@/lib/chat/meeting';
import { MeetingCard } from './MeetingCard';
import { parseAttachmentMessage } from '@/lib/chat/remote-attachment';
import { RemoteAttachmentBubble } from './RemoteAttachmentBubble';
import { LargeFileBubble } from './LargeFileBubble';
import { parseLargeFileMessage } from '@/lib/chat/large-file';
import { isRecordMessage } from '@/vendor/ledger-record/src/index';
import { RecordCard } from './RecordCard';
// Design 177: the summary of a finished call, loaded when someone opens one.
const CallSummarySheet = dynamic(() => import('./call/CallSummarySheet').then(m => m.CallSummarySheet), { ssr: false });
import { useT } from '@/lib/i18n/client';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { isArticleMessage } from '@/lib/chat/article';
import { ArticleBubble } from './article/ArticleBubble';

// Loaded only when a conversation contains an agreement message.
const AgreementCard = dynamic(() => import('./AgreementCard').then((m) => m.AgreementCard), { ssr: false });

/*
 * One message in a conversation.
 *
 * Text you send sits in a dark bubble on the right, text you receive in a
 * white bubble on the left. Everything richer than text (polls, payments,
 * calls, places, files) is a white card on either side, so it reads the same
 * no matter who sent it. Colours follow app/ledger-tokens.css.
 */

const INK = '#141900';

/* Rich cards in high-density porcelain glass (≥ 0.94 white): ink stays ≥ 10:1 on any chat theme. */
const CARD = 'rounded-2xl lg-card';

const shortAddress = (value: unknown) => {
  const v = String(value || '');
  return v.length > 12 ? `${v.slice(0, 6)}…${v.slice(-4)}` : v;
};

/** A small row that names what kind of card this is: an icon and a few words. */
function CardLabel({ icon, children, aside }: { icon: React.ReactNode; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex items-center gap-2 text-[13px] text-[#626554]">
        <span className="icon-btn w-6 h-6 rounded-full lg-tile text-[#141900] flex items-center justify-center" aria-hidden="true">{icon}</span>
        {children}
      </span>
      {aside}
    </div>
  );
}

/**
 * Legacy chat cards (__ZK_MONEY_PAYMENT__ / tip). They announce a payload.
 * They are not an Aztec transfer and they do not move HLC or Fee Juice.
 */
function DemoNote() {
  const tr = useT();
  return (
    <p className="mt-3 flex items-start gap-2 text-[13px] leading-snug text-[#8f5b00] bg-[#fdf5e6] border border-[#f1dcb0] rounded-xl px-3 py-2">
      <Info size={14} strokeWidth={2} className="mt-[1px] shrink-0" aria-hidden="true" />
      {tr("This chat card does not move funds. A private payment is the wallet transfer, not this message.")}
    </p>
  );
}

const BubbleLinkPreview = React.memo(({ url }: { url: string; isMe: boolean }) => {
  const { preview } = useLinkPreview(url);
  if (!preview) return null;
  return (
    <div className="mt-2">
      <LinkPreviewCard preview={preview} compact={true} />
    </div>
  );
});
BubbleLinkPreview.displayName = 'BubbleLinkPreview';

export interface MessageProps {
  msg: any;
  isMe: boolean;
  showDate: boolean;
  dateStr: string;
  isSecretChat: boolean;
  fontFamily: string;
  fontSizePx: number;
  bubbleStyle?: string;
  clientInboxId: string | undefined;
  onReply: (msg: any) => void;
  onReact: (msgId: string, emoji: string) => void;
  onContextMenu: (e: any, id: string, content: string) => void;
  onOpenLightbox: (url: string) => void;
  formatMessagePreview: (c: string) => string;
  onThreadReply?: (msg: any) => void;
  /**
   * Design 081: how many replies this message's thread has, when it shows them (0 for none), and
   * opening the thread this message is in. Worked out by the chat (lib/chat/reply-thread.ts).
   */
  threadCount?: number;
  onOpenThread?: () => void;
  onVotePoll?: (pollId: string, optionIndex: number) => void;
  onEditMsg?: (id: string, currentContent: string) => void;
  /** Send a message that failed again. Shown as "Retry" next to "Not sent". */
  onRetry?: (msg: any) => void;
  /** Design 084: drop a message that was not sent (it never left this device). */
  onDiscard?: (msg: any) => void;
  /**
   * Who wrote the message this one quotes (design 080): the chat looks the id up in the messages it
   * holds. Null when that message is not loaded: the quote then says "Reply", as before.
   */
  replySender?: (replyId: string) => { name: string; isMe: boolean } | null;
  onJoinGroupCall?: (roomId: string, password: string) => void;
  /** The other person's XMTP inbox when this is a direct conversation; agreements need it. */
  dmPeerInboxId?: string;
  /** Display name or shortened wallet of the author in multi-member group chats. */
  senderLabel?: string;
  /** The group sender's wallet, for the gold tick next to their name (ZKPassport). */
  senderAddress?: string;
  /**
   * The other person's wallet address in a direct conversation. When it is one of this account's own
   * linked agents, its messages are shown as agent cards (docs/design/AGENT_BRIDGE.md §3).
   */
  dmPeerAddress?: string;
  /** Design 151: the other person's name in a direct conversation, for «<name>'s story» on a reply to their story. */
  dmPeerName?: string;
  /** Addresses a record was sealed for. Ledger Record checks this set before it decrypts. */
  recordMembers?: string[];
  /**
   * Play the entrance once, at mount (VirtualizedMessageList decides: sent or received while the chat
   * is open). Read only at mount: a later change of the prop never replays it.
   */
  enter?: boolean;
}

// A spring that only translates. Nested scale transforms blur text on iOS Safari.

export { PREMIUM_STICKERS as STICKERS, RenderPremiumSticker } from './StickerPicker';

// ─── Poll ──────────────────────────────────────────────────────────────────
const PollBubble = React.memo(({ content, msg, onVotePoll, clientInboxId }: {
  content: string; msg: any; isMe: boolean;
  onVotePoll?: (pollId: string, idx: number) => void;
  clientInboxId?: string;
}) => {
  const tr = useT();
  // Format: __POLL__<pollId>__::<question>__::<opt1|opt2|...>
  // The poll id lives in the payload, not msg.id, because msg.id changes when
  // the network confirms an optimistic message.
  const parts = content.replace('__POLL__', '').split('__::');
  const pollId = parts[0] || msg.id;
  const question = parts[1] || 'Poll';
  const options = (parts[2] || '').split('|').filter(Boolean);
  const votes: Record<string, number> = msg.pollVotes || {};
  const totalVotes = Object.keys(votes).length;
  const myVote = clientInboxId ? (votes[clientInboxId] ?? -1) : -1;

  if (options.length === 0) return null;

  return (
    <div className={`${CARD} w-[280px] max-w-full p-4`}>
      <CardLabel icon={<BarChart3 size={13} strokeWidth={2} />}>{tr("Poll")}</CardLabel>
      <p className="text-[15.5px] font-semibold leading-snug text-[#141900] mt-2.5 mb-3">{question}</p>
      <div className="flex flex-col gap-2" role="group" aria-label={question}>
        {options.map((opt, i) => {
          const count = Object.values(votes).filter(v => v === i).length;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const selected = myVote === i;
          return (
            <button
              type="button"
              key={i}
              onClick={() => onVotePoll?.(pollId, i)}
              aria-pressed={selected}
              className={`relative w-full text-left rounded-xl px-3 py-2.5 overflow-hidden transition-colors active:scale-[0.99] border ${
                selected ? 'border-[#141900] bg-white' : 'border-[#e8e8e6] bg-white hover:border-[#d3d4ce]'
              }`}
            >
              {totalVotes > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 transition-[width] duration-700 ${selected ? 'bg-[#e8e8e6]' : 'lg-recessed'}`}
                  style={{ width: `${pct}%` }}
                />
              )}
              <span className="relative flex items-center justify-between gap-2">
                <span className="text-[14.5px] text-[#141900] flex items-center gap-2 min-w-0">
                  {selected && <Check size={14} strokeWidth={2.4} className="shrink-0" aria-hidden="true" />}
                  <span className="truncate">{opt}</span>
                </span>
                {totalVotes > 0 && <span className="text-[13px] tabular-nums text-[#626554] shrink-0">{pct}%</span>}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-[13px] text-[#626554] mt-3 tabular-nums">
        {totalVotes === 0 ? tr("No votes yet") : `${totalVotes} ${totalVotes === 1 ? 'vote' : 'votes'}`}
      </p>
    </div>
  );
});
PollBubble.displayName = 'PollBubble';

// ─── Payment sent from a wallet ──────────────────────────────────────────────
const PaymentBubble = React.memo(({ content, isMe }: { content: string; isMe: boolean }) => {
  const tr = useT();
  const raw = content.replace('__PAYMENT__::', '').replace('__PAYMENT__', '');
  let amount = '', token = '', recipient = '';
  try {
    const parsed = JSON.parse(raw);
    amount = String(parsed.amount ?? '');
    token = String(parsed.token || '');
    recipient = parsed.to ? shortAddress(parsed.to) : '';
  } catch {
    amount = raw;
  }
  return (
    <div className={`${CARD} min-w-[220px] max-w-[300px] p-4`}>
      <CardLabel icon={<Wallet size={13} strokeWidth={2} />}>{isMe ? tr("You sent a payment") : tr("Payment received")}</CardLabel>
      <p className="text-[24px] font-semibold tracking-[-0.02em] tabular-nums text-[#141900] mt-2.5">
        {amount || '0'} {token && <span className="text-[15px] font-medium text-[#626554]">{token}</span>}
      </p>
      {recipient && <p className="text-[13px] text-[#626554] mt-1 tabular-nums">{tr("To {recipient}", { recipient })}</p>}
    </div>
  );
});
PaymentBubble.displayName = 'PaymentBubble';

// ─── Tip ───────────────────────────────────────────────────────────────────
const TipBubble = React.memo(({ content, isMe }: { content: string; isMe: boolean }) => {
  const tr = useT();
  const raw = content.replace('__TIP__::', '');
  let amount = '', token = '', recipient = '', txHash = '';
  try {
    const parsed = JSON.parse(raw);
    amount = String(parsed.amount ?? '');
    token = String(parsed.token || '');
    txHash = String(parsed.txHash || '');
    recipient = parsed.to ? shortAddress(parsed.to) : '';
  } catch {
    amount = raw;
  }
  return (
    <div className={`${CARD} min-w-[220px] max-w-[300px] p-4`}>
      <CardLabel icon={<Heart size={13} strokeWidth={2} />}>{isMe ? tr("You sent a tip") : tr("Tip received")}</CardLabel>
      <p className="text-[24px] font-semibold tracking-[-0.02em] tabular-nums text-[#141900] mt-2.5">
        {amount || '0'} {token && <span className="text-[15px] font-medium text-[#626554]">{token}</span>}
      </p>
      {recipient && <p className="text-[13px] text-[#626554] mt-1 tabular-nums">{tr("To {recipient}", { recipient })}</p>}
      {/^0x[0-9a-fA-F]{64}$/.test(txHash) && (
        <a
          href={`https://etherscan.io/tx/${txHash}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={e => e.stopPropagation()}
          className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-[#141900] underline underline-offset-4 decoration-[#d3d4ce] hover:decoration-[#141900]"
        >
          {tr("View transaction")}{" "}<ExternalLink size={12} strokeWidth={2} aria-hidden="true" />
        </a>
      )}
    </div>
  );
});
TipBubble.displayName = 'TipBubble';

// ─── Private payment (Aztec, experimental) ───────────────────────────────────
const ZkPaymentBubble = React.memo(({ content }: { content: string; isMe: boolean }) => {
  const tr = useT();
  const result: ZkPaymentResult | null = parseZkPaymentPayload(content);
  // A chat message only announces a payment. Balances are never credited from it.
  if (!result) return null;
  return (
    <div className={`${CARD} min-w-[240px] max-w-[320px] p-4`}>
      <CardLabel icon={<Lock size={12} strokeWidth={2.2} />}>{tr("Private payment")}</CardLabel>
      <p className="text-[24px] font-semibold tracking-[-0.02em] tabular-nums text-[#141900] mt-2.5">
        {result.amount} <span className="text-[15px] font-medium text-[#626554]">{result.token}</span>
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
        <dt className="text-[#626554]">{tr("From")}</dt>
        <dd className="text-[#141900] truncate text-right tabular-nums">{result.senderTag}</dd>
        <dt className="text-[#626554]">{tr("To")}</dt>
        <dd className="text-[#141900] truncate text-right tabular-nums">{result.recipientTag}</dd>
      </dl>
      {result.memo && (
        <p className="mt-3 lg-recessed border border-[#e8e8e6] px-3 py-2 rounded-xl text-[14px] text-[#4b4f3b]">{result.memo}</p>
      )}
      <DemoNote />
    </div>
  );
});
ZkPaymentBubble.displayName = 'ZkPaymentBubble';

// ─── Escrow ──────────────────────────────────────────────────────────────────
// `__ZK_ESCROW__:` is plain JSON any peer can type: it never renders as an escrow with amounts or actions.
const ZkEscrowBubble = React.memo(({ content }: { content: string; isMe: boolean }) => {
  const tr = useT();
  if (!parseEscrowPayload(content)) return null;
  return (
    <div className={`${CARD} min-w-[240px] max-w-[320px] p-4`}>
      <CardLabel icon={<Lock size={12} strokeWidth={2.2} />}>{tr("Escrow (legacy message)")}</CardLabel>
      <p className="mt-2 text-[14px] text-[#4b4f3b] leading-snug">
        {tr("This message is from an older version and is not backed by a contract: nothing is locked, and any amount in it is unverified. Only agreement cards opened from Agreements are on Aztec.")}
      </p>
    </div>
  );
});
ZkEscrowBubble.displayName = 'ZkEscrowBubble';

// ─── Private tip ─────────────────────────────────────────────────────────────
const ZkTipBubble = React.memo(({ content }: { content: string; isMe: boolean }) => {
  const tr = useT();
  const tip: ZkTip | null = parseTipPayload(content);
  if (!tip) return null;
  return (
    <div className={`${CARD} min-w-[220px] max-w-[300px] p-4`}>
      <CardLabel icon={<Heart size={13} strokeWidth={2} />}>{tr("Private tip")}</CardLabel>
      <p className="text-[24px] font-semibold tracking-[-0.02em] tabular-nums text-[#141900] mt-2.5">
        {tip.amount} <span className="text-[15px] font-medium text-[#626554]">{tip.token}</span>
      </p>
      <p className="text-[13px] text-[#626554] mt-1 truncate">{tr("From {senderTag} to {recipientTag}", { senderTag: tip.senderTag, recipientTag: tip.recipientTag })}</p>
      {tip.message && (
        <p className="mt-3 lg-recessed border border-[#e8e8e6] px-3 py-2 rounded-xl text-[14px] text-[#4b4f3b]">{tip.message}</p>
      )}
      <DemoNote />
    </div>
  );
});
ZkTipBubble.displayName = 'ZkTipBubble';

// ─── Payment stream ──────────────────────────────────────────────────────────
// `__ZK_STREAM__:` is plain JSON any peer can type: no amounts or live "paid" progress from it (same closure as escrow).
const ZkStreamBubble = React.memo(({ content }: { content: string; isMe: boolean }) => {
  const tr = useT();
  if (!parseStreamPayload(content)) return null;
  return (
    <div className={`${CARD} min-w-[240px] max-w-[320px] p-4`}>
      <CardLabel icon={<Waves size={13} strokeWidth={2} />}>{tr("Payment stream (legacy message)")}</CardLabel>
      <p className="mt-2 text-[14px] text-[#4b4f3b] leading-snug">
        {tr("This message is from an older version and is not backed by a contract: nothing is streaming, and any amount in it is unverified. Real streams are opened from Private agreement → Stream.")}
      </p>
    </div>
  );
});
ZkStreamBubble.displayName = 'ZkStreamBubble';

// ─── Invoice ─────────────────────────────────────────────────────────────────
const ZkInvoiceBubble = React.memo(({ content, isMe }: { content: string; isMe: boolean }) => {
  const tr = useT();
  const invoice: ZkInvoice | null = parseInvoicePayload(content);
  if (!invoice) {
    return (
      <div className={`${CARD} min-w-[260px] max-w-[320px] p-4`}>
        <CardLabel icon={<FileText size={13} strokeWidth={2} />}>{tr("Invoice")}</CardLabel>
        <p className="text-[14.5px] font-semibold text-[#141900] mt-2">{tr("Private Shielded Invoice")}</p>
      </div>
    );
  }
  const overdue = invoice.status === 'unpaid' && invoice.dueDate < Date.now();
  const state = invoice.status === 'paid' ? 'Paid' : overdue ? 'Overdue' : 'Unpaid';
  const dot = invoice.status === 'paid' ? 'bg-[#3d6b00]' : overdue ? 'bg-[#c0362c]' : 'bg-[#93958a]';
  return (
    <div className={`${CARD} min-w-[260px] max-w-[320px] p-4`}>
      <CardLabel
        icon={<FileText size={13} strokeWidth={2} />}
        aside={<span className="inline-flex items-center gap-1.5 text-[12px] text-[#4b4f3b]"><span className={`w-1.5 h-1.5 rounded-full ${dot}`} aria-hidden="true" />{state}</span>}
      >{tr("Invoice {invoiceNumber}", { invoiceNumber: invoice.invoiceNumber })}
      </CardLabel>
      <p className="text-[12px] text-[#626554] mt-1">{tr("Status as sent by the issuer. Paying goes only to their verified Aztec address.")}</p>
      <p className="text-[15.5px] font-semibold text-[#141900] mt-2.5 truncate">{tr(invoice.title)}</p>
      <p className="text-[13px] text-[#626554] mt-0.5 truncate">{tr("From {senderTag} to {recipientTag}", { senderTag: invoice.senderTag, recipientTag: invoice.recipientTag })}</p>
      <div className="mt-3 space-y-1">
        {invoice.items.slice(0, 3).map((it, i) => (
          <div key={i} className="flex justify-between gap-3 text-[14px] text-[#4b4f3b]">
            <span className="truncate">{tr(it.description)}</span>
            <span className="tabular-nums text-[#141900]">{it.total.toFixed(2)}</span>
          </div>
        ))}
        {invoice.items.length > 3 && <p className="text-[13px] text-[#626554]">{tr("and {value} more", { value: invoice.items.length - 3 })}</p>}
      </div>
      <div className="border-t border-[#e8e8e6] mt-3 pt-3 flex items-baseline justify-between">
        <span className="text-[13px] text-[#626554]">{tr("Total")}</span>
        <span className="text-[18px] font-semibold tabular-nums text-[#141900]">{invoice.totalAmount} <span className="text-[13px] font-medium text-[#626554]">{invoice.token}</span></span>
      </div>
      <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#f2ede4]">
        <p className="text-[12px] text-[#626554] flex items-center gap-1.5">
          <Clock size={12} strokeWidth={2} aria-hidden="true" />{" "}{tr("Due")}{" "}{new Date(invoice.dueDate).toLocaleDateString()}
        </p>
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('ledger_open_invoice', { detail: { invoice } }));
            }
          }}
          className="text-[12.5px] font-semibold text-[#141900] hover:text-[#141900] transition-colors cursor-pointer"
        >
          {invoice.status === 'paid' ? tr("Receipt") : !isMe ? tr("Pay Invoice") : tr("View")}
        </button>
      </div>
    </div>
  );
});
ZkInvoiceBubble.displayName = 'ZkInvoiceBubble';

// ─── Location ────────────────────────────────────────────────────────────────
const LocationBubble = React.memo(({ coords, isLive }: { coords: string; isMe: boolean; isLive: boolean }) => {
  const tr = useT();
  const [lat, lon] = coords.split(',').map(Number);
  if (isNaN(lat) || isNaN(lon)) return null;
  // OpenStreetMap: no API key, no Google tracking.
  const mapUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${lon - 0.01},${lat - 0.01},${lon + 0.01},${lat + 0.01}&layer=mapnik&marker=${lat},${lon}`;
  const openUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
  return (
    <div className={`${CARD} overflow-hidden w-[280px] max-w-full`}>
      <div className="relative w-full h-[160px] bg-[#f2ede4]">
        <iframe
          src={mapUrl}
          width="100%"
          height="160"
          style={{ border: 'none', display: 'block' }}
          title={tr("Map")}
          loading="lazy"
          sandbox="allow-scripts allow-same-origin"
        />
        {isLive && (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-full shadow-sm pointer-events-none text-[12px] font-medium text-[#141900]">
            {tr("{0} Live", { 0: <span className="w-1.5 h-1.5 rounded-full bg-[#c0362c] animate-pulse" aria-hidden="true" /> })}</span>
        )}
      </div>
      <a
        href={openUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={e => e.stopPropagation()}
        className="flex items-center gap-3 px-3.5 py-3 hover:bg-[#f9f3ea] transition-colors"
      >
        <MapPin size={16} strokeWidth={1.9} className="text-[#141900] shrink-0" aria-hidden="true" />
        <span className="flex flex-col flex-1 min-w-0">
          <span className="text-[14.5px] font-medium text-[#141900]">{isLive ? tr("Live location") : tr("Location")}</span>
          <span className="text-[13px] text-[#626554] tabular-nums">{lat.toFixed(4)}, {lon.toFixed(4)}</span>
        </span>
        <ExternalLink size={14} strokeWidth={1.9} className="text-[#626554]" aria-hidden="true" />
      </a>
    </div>
  );
});
LocationBubble.displayName = 'LocationBubble';

// ─── Calls ───────────────────────────────────────────────────────────────────
function CallRow({ icon, title, text, tone = 'neutral', action, onOpen, openLabel }: { icon: React.ReactNode; title: string; text: string; tone?: 'neutral' | 'missed'; action?: React.ReactNode; onOpen?: () => void; openLabel?: string }) {
  // Missed in words and with its icon; the colour is the danger token, not the old red.
  const body = (
    <>
      <span className={`icon-btn w-9 h-9 rounded-full flex items-center justify-center shrink-0 lg-recessed ${tone === 'missed' ? 'text-[var(--ld-danger)]' : 'text-[#141900]'}`} aria-hidden="true">
        {icon}
      </span>
      <span className="flex flex-col flex-1 min-w-0 text-left">
        <span className="text-[14.5px] font-medium text-[#141900]">{title}</span>
        <span className={`text-[13px] tabular-nums ${tone === 'missed' ? 'text-[var(--ld-danger)]' : 'text-[#626554]'}`}>{text}</span>
      </span>
    </>
  );
  return (
    <div className={`${CARD} flex items-center gap-3 px-3.5 py-3 min-w-[200px]`}>
      {onOpen ? (
        // Design 177: a finished call opens its summary.
        <button
          type="button"
          className="flex items-center gap-3 flex-1 min-w-0 min-h-[44px] -my-1 rounded-xl"
          onClick={(ev) => { ev.stopPropagation(); onOpen(); }}
          aria-label={openLabel}
          data-testid="call-log-open"
        >
          {body}
        </button>
      ) : body}
      {action}
    </div>
  );
}

// A call, rebuilt from the call signals both people hold (lib/chat/callLog.ts).
const CallLogBubble = React.memo(({ content }: { content: string; isMe: boolean }) => {
  const tr = useT();
  const [summaryOpen, setSummaryOpen] = useState(false);
  const e = decodeCallEntry(content);
  if (!e) return null;
  const summary = callSummaryOf(e);
  const at = new Date(e.startedAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const missed = !e.callerIsMe && (e.status === 'missed' || e.status === 'declined');
  const text =
    e.status === 'answered' && e.durationSec != null ? `${formatDuration(e.durationSec)} · ${at}`
    : e.status === 'ringing' ? tr("Ringing")
    : e.status === 'ongoing' ? tr("Started {time}", { time: at })
    : at;
  const icon = missed
    ? <PhoneMissed size={16} strokeWidth={1.9} />
    : e.kind === 'video'
      ? <Video size={16} strokeWidth={1.9} />
      : e.callerIsMe ? <PhoneOutgoing size={16} strokeWidth={1.9} /> : <PhoneIncoming size={16} strokeWidth={1.9} />;
  const canCallBack = e.status !== 'ringing' && e.status !== 'ongoing';
  const callBack = (kind: 'audio' | 'video') => window.dispatchEvent(new CustomEvent('ledger_call_back', { detail: { kind } }));
  return (
    <>
    <CallRow
      icon={icon}
      title={tr(callEntryLabel(e))}
      text={text}
      tone={missed ? 'missed' : 'neutral'}
      onOpen={summary ? () => setSummaryOpen(true) : undefined}
      openLabel={summary ? tr("{label}, {length}. Show the summary", { label: tr(callEntryLabel(e)), length: formatDuration(summary.durationSec) }) : undefined}
      action={canCallBack ? (
        <button
          type="button"
          onClick={(ev) => {
            ev.stopPropagation();
            callBack(e.kind);
          }}
          aria-label={e.kind === 'video' ? tr("Video call back") : tr("Call back")}
          title={e.kind === 'video' ? tr("Video call back") : tr("Call back")}
          className="icon-btn ml-1 w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[#141900] hover:bg-black/[0.05] active:scale-95 transition"
        >
          {e.kind === 'video' ? <Video size={17} strokeWidth={2} /> : <Phone size={17} strokeWidth={2} />}
        </button>
      ) : undefined}
    />
    {summaryOpen && summary && (
      <CallSummarySheet summary={summary} onClose={() => setSummaryOpen(false)} onCallAgain={callBack} />
    )}
    </>
  );
});
CallLogBubble.displayName = 'CallLogBubble';

const CallOfferBubble = React.memo(({ content }: { content: string; isMe: boolean }) => {
  const tr = useT();
  const isVideo = content.includes(':video');
  return (
    <CallRow
      icon={isVideo ? <Video size={16} strokeWidth={1.9} /> : <Phone size={16} strokeWidth={1.9} />}
      title={isVideo ? tr("Video call") : tr("Voice call")}
      text={tr("Ended")}
    />
  );
});
CallOfferBubble.displayName = 'CallOfferBubble';

const MissedCallBubble = React.memo(({ isMe }: { content: string; isMe: boolean }) => {
  const tr = useT();
  return (
    <CallRow
      icon={<PhoneMissed size={16} strokeWidth={1.9} />}
      title={isMe ? tr("Outgoing call") : tr("Missed call")}
      text={isMe ? tr("No answer") : tr("You missed this call")}
      tone={isMe ? 'neutral' : 'missed'}
    />
  );
});
MissedCallBubble.displayName = 'MissedCallBubble';

// Group calls are not built yet: nothing in Ledger Chat creates or joins a
// room, so an old invite must not offer a button that leads nowhere.
const GroupCallBubble = React.memo(({ isMe }: { content: string; isMe: boolean; onJoinGroupCall?: (roomId: string, pwd: string) => void }) => {
  const tr = useT();
  return ((
  <div className={`${CARD} flex items-center gap-3 p-3.5 min-w-[240px] max-w-[300px]`}>
    <span className="icon-btn w-9 h-9 rounded-full lg-tile text-[#4b4f3b] flex items-center justify-center shrink-0" aria-hidden="true">
      <Users size={16} strokeWidth={1.9} />
    </span>
    <span className="flex flex-col min-w-0">
      <span className="text-[14.5px] font-medium text-[#141900]">{tr("Group call invite")}</span>
      <span className="text-[13px] text-[#626554]">
        {isMe ? tr("Group calls are not available yet.") : tr("Group calls are not available yet. Ask them to call you directly.")}
      </span>
    </span>
  </div>
));
});
GroupCallBubble.displayName = 'GroupCallBubble';

// ─── Sticker ─────────────────────────────────────────────────────────────────
// A plain element with a CSS animation: no nested Framer Motion scale (iOS blur bug).
// Our own stickers (lib/chat/stickers.ts) are an image from this site only. A sticker with a scene
// plays its full-chat moment once when it arrives fresh (also for the sender), and again on tap.
const StickerBubble = React.memo(({ content, msgKey, fresh }: { content: string; msgKey?: string; fresh?: boolean }) => {
  const tr = useT();
  const ref = useRef<HTMLButtonElement>(null);
  const info = stickerRef(content);
  const hasScene = Boolean(info?.sticker.scene);
  useEffect(() => {
    if (!hasScene || !fresh || !msgKey) return;
    if (!claimAutoPlay(msgKey)) return;
    // Let the bubble land first, so the moment starts from where it sits.
    const t = window.setTimeout(() => requestStickerScene(content, ref.current, true), 120);
    return () => window.clearTimeout(t);
  }, [content, fresh, msgKey, hasScene]);
  if (info) {
    const img = (
      <img
        src={info.src}
        alt={tr(info.sticker.label)}
        // 29 Nov 2026: larger in the chat (208 px, never wider than 58% of a phone screen) so the
        // detail shows. The drawn packs are SVG and stay sharp at any size; the raster packs are 512 px.
        width={208}
        height={208}
        decoding="async"
        draggable={false}
        className="block w-[min(208px,58vw)] h-[min(208px,58vw)] object-contain select-none opacity-0 animate-[stickerPop_0.4s_cubic-bezier(0.34,1.56,0.64,1)_forwards]"
        style={{ imageRendering: 'auto', filter: 'drop-shadow(0 6px 14px rgba(20,25,0,0.14))' }}
      />
    );
    if (!hasScene) return img;
    return (
      <button
        ref={ref}
        type="button"
        onClick={(e) => { e.stopPropagation(); requestStickerScene(content, ref.current); }}
        aria-label={tr("{label} sticker. Play its effect", { label: info.sticker.label })}
        className="block rounded-[28px] active:scale-[0.96] transition-transform focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141900]"
      >
        {img}
      </button>
    );
  }
  return (
  <div
    className="text-[64px] leading-none select-none cursor-default opacity-0 animate-[stickerPop_0.4s_cubic-bezier(0.34,1.56,0.64,1)_forwards]"
    style={{ filter: 'drop-shadow(0 4px 12px rgba(20,25,0,0.15))' }}
  >
    {content.replace('__STICKER__', '')}
  </div>
  );
});
StickerBubble.displayName = 'StickerBubble';

// ─── Quick reactions (Disabled: native phone emojis only) ──────────────────
const TapbackPicker = React.memo(({ isMe, onReact, onClose }: {
  isMe: boolean; onReact: (e: string) => void; onClose: () => void;
}) => {
  return null;
});
TapbackPicker.displayName = 'TapbackPicker';

/**
 * The reason a send failed, as the send path wrote it ("Not sent. Could not reach the encrypted
 * group…"): a whole translated sentence. Null when there is none, and then "Not sent" stands alone.
 */
export function failedReason(error: unknown): string | null {
  if (typeof error !== 'string') return null;
  const r = error.replace(/^Message delivery failed via XMTP: /, '').trim();
  return /^Not sent\.\s+\S/.test(r) && r.length <= 200 ? r : null;
}

// ─── Message ─────────────────────────────────────────────────────────────────
/**
 * Status ticks of our own message, WhatsApp-style: clock = sending (or scheduled), one grey tick =
 * sent, two grey = delivered to the peer's device, two green = read (the peer opened the chat; the
 * green needs read receipts on, like WhatsApp). All glyphs sit in one fixed 18x14 box and cross-fade
 * (opacity + colour, 120 ms), so a status change never moves the time or the bubble's width.
 */
const MessageTicks = React.memo(({ status, readReceipts, inBubble = false }: { status?: string; readReceipts: boolean; inBubble?: boolean }) => {
  const tr = useT();
  const pending = status === 'sending' || status === 'scheduled';
  const two = status === 'delivered' || status === 'read';
  const read = status === 'read' && readReceipts;
  const layer = 'absolute inset-0 flex items-center justify-center transition-opacity duration-[120ms] ease-out';
  return (
    <span
      // Inside a sent bubble the ticks take the bubble's text colour (any theme); read stays green.
      className={`msg-tick relative inline-block w-[18px] h-[14px] shrink-0 align-middle transition-colors duration-[120ms] ease-out ${read ? (inBubble ? 'msg-read text-[#c8fa00]' : 'msg-read text-[#6f9400]') : inBubble ? 'text-current' : 'text-[#626554]'}`}
      role="img"
      aria-label={tr(sendStatusLabel(status, { readReceipts }))}
      title={tr(sendStatusLabel(status, { readReceipts }))}
    >
      <span className={`${layer} ${pending ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true"><Clock size={12} strokeWidth={2} className={status === 'sending' ? 'opacity-70' : undefined} /></span>
      <span className={`${layer} ${!pending && !two ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true"><Check size={14} strokeWidth={2} /></span>
      <span className={`${layer} ${!pending && two ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true"><CheckCheck size={14} strokeWidth={2} /></span>
    </span>
  );
});
MessageTicks.displayName = 'MessageTicks';

export const MessageBubble = React.memo(({
  msg, isMe, showDate, dateStr, fontFamily, fontSizePx, bubbleStyle = 'default',
  clientInboxId, onReply, onReact, onContextMenu, onOpenLightbox,
  formatMessagePreview, onVotePoll, onJoinGroupCall, dmPeerInboxId, senderLabel, senderAddress, dmPeerAddress, dmPeerName, recordMembers, enter = false, onRetry, onDiscard, replySender, threadCount = 0, onOpenThread,
}: MessageProps) => {
  const tr = useT();
  const { agents: linkedAgents } = useLinkedAgents();
  const controls = useAnimation();
  // Captured at mount only (see `enter`). The class carries `will-change`, removed when the
  // animation ends so the layer is not kept alive for every bubble on screen.
  const [entering, setEntering] = useState(enter);
  const [showTapback, setShowTapback] = useState(false);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sentTime = typeof msg.sentAtNs === 'number' ? new Date(msg.sentAtNs) : (msg.sent || msg.sentAt || new Date());
  const isBurning = !!msg.burnAtNs;
  const secondsLeft = isBurning ? Math.max(0, Math.ceil((msg.burnAtNs - Date.now()) / 1000)) : null;

  /** Format remaining burn time as a compact human-readable string (e.g. "24h", "1h 30m", "5m", "30s"). */
  const formatBurnRemaining = (secs: number): string => {
    if (secs <= 0) return '0s';
    const d = Math.floor(secs / 86400);
    const h = Math.floor((secs % 86400) / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (d >= 1) return h > 0 ? `${d}d ${h}h` : `${d}d`;
    if (h >= 1) return m > 0 ? `${h}h ${m}m` : `${h}h`;
    if (m >= 1) return s > 0 ? `${m}m ${s}s` : `${m}m`;
    return `${s}s`;
  };

  // ── What kind of message is this ──
  let content = typeof msg.content === 'string' ? msg.content : (msg.fallback || 'Message could not be shown');

  let forwardFrom: string | null = null;
  if (content.startsWith('__FORWARD__')) {
    const p = content.split('__::');
    if (p.length >= 2) { forwardFrom = p[0].replace('__FORWARD__', ''); content = p.slice(1).join('__::'); }
  }
  let forwarded = !!forwardFrom;
  if (content.startsWith('[Forwarded] ')) { forwarded = true; content = content.slice('[Forwarded] '.length); }

  // A reply in thread is sent as __THREAD__ around the quote (__REPLY__), so the thread comes off first.
  let isThread = false;
  if (content.startsWith('__THREAD__')) {
    const p = content.split('__::');
    if (p.length >= 2) {
      content = p.slice(1).join('__::');
      isThread = true;
    }
  }

  let replyMsg: { id: string; content: string } | null = null;
  if (content.startsWith('__REPLY__')) {
    const p = content.split('__::');
    if (p.length >= 2) {
      const metadata = p[0].replace('__REPLY__', '');
      let replyToId = metadata;
      let replyText = 'Message';
      if (metadata.includes('__SNIPPET__')) {
        const parts = metadata.split('__SNIPPET__');
        replyToId = parts[0];
        replyText = parts[1];
      }
      content = p.slice(1).join('__::');
      replyMsg = { id: replyToId, content: replyText };
    }
  }

  let isUrgent = false;
  if (content.startsWith('__URGENT__::')) {
    isUrgent = true;
    content = content.slice('__URGENT__::'.length);
  }

  const isCodeBlock = typeof content === 'string' && content.startsWith('```') && content.endsWith('```') && content.length > 6;
  const codeContent = isCodeBlock ? content.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '').trim() : null;

  const isCallLog    = content.startsWith(CALL_LOG_PREFIX);
  const isCallOffer  = content.startsWith('__CALL_OFFER__:') || content === '__CALL_HANGUP__';
  const isGroupCall  = content.startsWith('__CALL_GROUP_CREATED__:');
  const isMissedCall = content.startsWith('__CALL_MISSED__:') || content === '__CALL_DECLINE__';
  const isPoll       = content.startsWith('__POLL__');
  // Articles (lib/chat/article.ts): a card that opens the article full screen.
  const isArticle    = isArticleMessage(content);
  const isPayment    = content.startsWith('__PAYMENT__');
  const isTip        = content.startsWith('__TIP__');
  const isZkPayment  = content.startsWith('__ZK_MONEY_PAYMENT__:');
  const isZkEscrow   = content.startsWith('__ZK_ESCROW__:');
  const isZkTip      = content.startsWith('__ZK_TIP__:');
  const isZkStream   = content.startsWith('__ZK_STREAM__:');
  const isZkInvoice  = content.startsWith('__ZK_INVOICE__');
  // Escrow / stream invitations and Aztec address announcements (lib/aztec/agreement-message.ts).
  const isAgreement  = isAgreementMessage(content);
  // A message from one of this account's own linked agents (lib/agents): only in a DM with the
  // agent's address, never from me, never in a group. The text alone proves nothing.
  const agentLink = !isMe && dmPeerAddress ? activeAgentFor(dmPeerAddress, linkedAgents) : null;
  const agentMessage = agentLink ? parseAgentMessage(content) : null;
  // Encrypted voice notes, photos, videos and files (lib/chat/remote-attachment.ts).
  // The message carries the decryption key: it is never shown as text.
  const remoteAttachment = isAgreement ? null : parseAttachmentMessage(content);
  // Files above 20 MB, in encrypted pieces (lib/chat/large-file.ts). Also carry a key: never text.
  const largeFile = isAgreement || remoteAttachment ? null : parseLargeFileMessage(content);
  const recordMessage = isAgreement || remoteAttachment || largeFile ? null : (isRecordMessage(content) ? content : null);
  // Scheduled calls (lib/chat/meeting.ts).
  const meeting = isAgreement ? null : parseMeeting(content);
  const isPremium    = content.startsWith('[PREMIUM:') || content.startsWith('__STICKER__[PREMIUM:');
  const isSticker    = content.startsWith('__STICKER__') && !isPremium;
  const isAudio      = content.startsWith('__AUDIO__');
  const isMedia      = content.startsWith('__MEDIA__:');
  const isGif        = content.startsWith('[GIF]');
  const isLocation   = content.startsWith('[LOCATION]') || content.startsWith('[LIVELOCATION]');
  const isSystemMsg  = content.startsWith('__PIN__') || content.startsWith('__REVOKE__') || content.startsWith('__READ__') || content.startsWith('__DELIVERED__') || content.startsWith('__VOTE__') || content.startsWith('__EDIT__') || content.startsWith('__UNPIN__');
  const audioSrc     = isAudio ? content.slice('__AUDIO__'.length) : null;
  const gifUrl       = isGif ? content.slice('[GIF]'.length) : null;
  const locationCoords = isLocation
    ? (content.startsWith('[LIVELOCATION]') ? content.slice('[LIVELOCATION]'.length) : content.slice('[LOCATION]'.length))
    : null;

  let mediaObj: any = null;
  if (isMedia) {
    try { mediaObj = JSON.parse(content.slice('__MEDIA__:'.length)); } catch {}
  }

  const attachmentMatch = (!isAudio && !isGif && !isMedia) ? content.match(/^\[ATTACHMENT:([^\]]*)\](.*?)\|(.*)$/is) : null;
  const attachment = attachmentMatch ? { mime: attachmentMatch[1] || 'application/octet-stream', url: attachmentMatch[2], name: attachmentMatch[3] } : null;

  // ── Gestures ──
  const handleDragEnd = (_: any, info: PanInfo) => {
    if (info.offset.x < -50) {
      onReply(msg);
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(50);
    }
    controls.start({ x: 0, transition: { type: 'spring', stiffness: 400, damping: 30 } });
  };

  const handleLongPressStart = (e?: React.MouseEvent | React.TouchEvent) => {
    if (e && 'button' in e && (e as React.MouseEvent).button !== 0) return;
    pressTimer.current = setTimeout(() => {
      if (navigator.vibrate) navigator.vibrate(12);
      setShowTapback(true);
    }, 480);
  };

  const handleLongPressEnd = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
  };

  const handleDoubleTap = () => {
    onReact(msg.id, '❤️');
    if (navigator.vibrate) navigator.vibrate([10, 10, 10]);
  };

  const jumpToReply = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!replyMsg?.id) return;
    revealMessage(replyMsg.id, (el) => {
      el.classList.add('ring-2', 'ring-[#141900]/15', 'rounded-2xl', 'transition', 'duration-300');
      setTimeout(() => el.classList.remove('ring-2', 'ring-[#141900]/15', 'rounded-2xl', 'transition', 'duration-300'), 1500);
    });
  };

  const [mediaUrl, setMediaUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!showTapback) return;
    const handler = () => setShowTapback(false);
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [showTapback]);

  useEffect(() => {
    if (mediaObj && !mediaUrl) {
      import('@/lib/chat/media').then(m => {
        m.EncryptedMediaEngine.fetchAndDecrypt(mediaObj.cid, mediaObj.k, mediaObj.iv, mediaObj.mime)
          .then((url: string) => setMediaUrl(url))
          .catch((err: unknown) => console.error('[MessageBubble] Decrypt error:', err));
      });
    }
  }, [mediaObj, mediaUrl]);

  const [isBurned, setIsBurned] = useState(false);
  useEffect(() => {
    if (typeof window !== 'undefined' && (window as any).__ledger_burn_on_read && !isMe) {
      const seconds = (window as any).__ledger_burn_on_read_seconds || 10;
      const t = setTimeout(() => setIsBurned(true), seconds * 1000);
      return () => clearTimeout(t);
    }
  }, [isMe]);

  if (isSystemMsg) return null;

  const density = typeof window !== 'undefined' ? ((window as any).__ledger_bubble_style || bubbleStyle || 'default') : (bubbleStyle || 'default');
  const padding = density === 'compact' ? 'px-3 py-1.5' : density === 'wide' ? 'px-4 py-3' : 'px-3.5 py-2';

  // Bubble style variants live in lib/chat/bubbleStyles.ts (shared with the Appearance preview).
  const textBubble = bubbleClasses(density, isMe);

  const readReceipts = typeof window === 'undefined' || (window as any).__ledger_read_receipts !== false;

  const saveToVault = async (e: React.MouseEvent) => {
    e.stopPropagation(); e.preventDefault();
    if (!attachment) return;
    try {
      const fileId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const newFile = { id: fileId, name: attachment.name, type: attachment.mime, size: Math.round(attachment.url.length * 0.75), createdAt: Date.now(), encrypted: true };
      const { vault } = await import('@/lib/core/SecureVault');
      const stored = await vault.getItem('ledger_vault_files');
      const files = stored ? JSON.parse(stored) : [];
      files.push(newFile);
      await vault.setItem('ledger_vault_files', JSON.stringify(files));
      await vault.setItem(`ledger_vault_data_${fileId}`, attachment.url);
      toast.success(tr("Saved to your vault"));
    } catch {
      toast.error(tr("Could not save to your vault"));
    }
  };

  const fileExt = attachment ? (attachment.name.split('.').pop()?.toLowerCase() || '') : '';
  const isVideoFile = attachment ? (attachment.mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'ogg'].includes(fileExt)) : false;
  const isImageFile = attachment ? (attachment.mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(fileExt)) : false;

  // A plain text bubble carries its time, "edited" and the ticks inside, bottom right (designs 062,
  // 077). Cards, media and code keep them under the bubble, and so does any message with something
  // to warn about (not end to end, disappearing, not sent), which needs the room.
  // Design 082: no text and no fallback means this device could not read the message; say so as a
  // notice, not as a bubble that looks like something the person wrote.
  const unreadable = typeof msg.content !== 'string' && !msg.fallback;
  const isPlainText = !unreadable && !(isAgreement || meeting || remoteAttachment || largeFile || recordMessage || isSticker || isArticle || isPoll
    || isZkPayment || isZkEscrow || isZkTip || isZkStream || isZkInvoice || isPayment || isTip || isCallLog || isCallOffer
    || isGroupCall || isMissedCall || (isGif && gifUrl) || isPremium || (isAudio && audioSrc) || (isLocation && locationCoords)
    || isMedia || attachment || msg.senderInboxId === '__bot__' || isCodeBlock);
  const metaInside = isPlainText && !msg.viaServer && !isBurning && !msg.failed;
  // A call card already shows its time, and it is rebuilt on this device from the call signals
  // (lib/chat/callLog.ts), not a message the other person received: a second time and a tick
  // under it repeated the hour and claimed a delivery state it does not have (14 Dec 2026).
  const metaHidden = isCallLog && !msg.viaServer && !isBurning && !msg.failed;
  // Design 151: a reply to a story quotes the story, which the chat cannot open (lib/chat/story-reply.ts).
  const storyQuote = replyMsg ? parseStoryReplyId(replyMsg.id) : null;
  const storyOwner = storyQuote ? storyQuoteOwner(isMe, dmPeerName) : null;
  const quoted = replyMsg && !storyQuote ? (replySender?.(replyMsg.id) ?? null) : null;

  return (
    <React.Fragment>
      {showDate && (
        <div className="flex justify-center my-4" role="separator" aria-label={dateStr}>
          <span className="px-3 py-1 lg-pill rounded-full text-[12.5px] font-medium text-[#626554]">{dateStr}</span>
        </div>
      )}

      <AnimatePresence>
        {showTapback && (
          <motion.div
            key="overlay"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-40"
            onClick={() => setShowTapback(false)}
          />
        )}
      </AnimatePresence>

      {/* Entrance: one CSS animation of transform + opacity (globals.css, .hl-msg-in-*), no layout
          property, no spring overshoot. It used to be a Framer Motion `initial` that replayed each
          time the bubble remounted, which it did when the sent message took its real id. */}
      <div
        id={`msg-${msg.id}`}
        data-allow-context="true"
        className={`flex flex-col relative w-full ${isMe ? 'items-end' : 'items-start'}${entering ? (isMe ? ' hl-msg-in-me' : ' hl-msg-in-peer') : ''}`}
        style={{ marginBottom: 2 }}
        onAnimationEnd={entering ? (e) => { if (e.target === e.currentTarget) setEntering(false); } : undefined}
      >
        <motion.div
          drag="x"
          data-allow-context="true"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={{ left: 0.2, right: 0 }}
          onDragEnd={handleDragEnd}
          animate={controls}
          className={`flex flex-col relative ${isMe ? 'items-end' : 'items-start'} max-w-[85%] md:max-w-[65%] min-w-0 [overflow-wrap:anywhere]`}
          style={{ touchAction: 'pan-y', WebkitUserSelect: 'none' } as React.CSSProperties}
          onDoubleClick={handleDoubleTap}
          onTouchStart={handleLongPressStart}
          onTouchEnd={handleLongPressEnd}
          onMouseDown={handleLongPressStart}
          onMouseUp={handleLongPressEnd}
          onMouseLeave={handleLongPressEnd}
          onContextMenu={(e) => {
            e.preventDefault();
            if (pressTimer.current) clearTimeout(pressTimer.current);
            setShowTapback(false);
            onContextMenu(e, msg.id, content);
          }}
        >
          {forwarded && (
            <span className="flex items-center gap-1.5 text-[12.5px] text-[#626554] mb-1 px-1.5">
              <Forward size={12} strokeWidth={2} aria-hidden="true" />
              {forwardFrom ? tr("Forwarded from {shortAddress}", { shortAddress: shortAddress(forwardFrom) }) : tr("Forwarded")}
            </span>
          )}
          {!isMe && senderLabel && (
            <span className="text-[12px] font-semibold text-[#626554] mb-0.5 px-1.5 max-w-full inline-flex items-center gap-1 min-w-0">
              <span className="truncate">{senderLabel}</span>
              <GoldTickFor address={senderAddress} size={12} />
            </span>
          )}
          {isThread && (onOpenThread ? (
            <button type="button" onClick={(e) => { e.stopPropagation(); onOpenThread(); }} className={`flex items-center gap-1.5 mb-1 px-1.5 min-h-[28px] text-[12.5px] text-[#626554] ${isMe ? 'self-end' : 'self-start'}`}>
              <MessagesSquare size={12} strokeWidth={2} aria-hidden="true" />{" "}{tr("Reply in thread")}<span className="sr-only">{" · "}{tr("View thread")}</span>
            </button>
          ) : (
            <span className={`flex items-center gap-1.5 mb-1 px-1.5 text-[12.5px] text-[#626554] ${isMe ? 'justify-end' : 'justify-start'}`}>
              <MessagesSquare size={12} strokeWidth={2} aria-hidden="true" />{" "}{tr("Reply in thread")}
            </span>
          ))}

          <div className="relative">
            <AnimatePresence>
              {showTapback && (
                <TapbackPicker isMe={isMe} onReact={(e) => onReact(msg.id, e)} onClose={() => setShowTapback(false)} />
              )}
            </AnimatePresence>

            {unreadable ? (
              <div className={`${CARD} px-4 py-3 max-w-[320px]`} role="note" data-testid="unreadable-message">
                <p className="flex items-center gap-2 text-[14px] font-semibold text-[#141900]">
                  <LockOpen size={14} strokeWidth={2} className="text-[#c0362c] shrink-0" aria-hidden="true" />{tr("This message could not be shown")}
                </p>
                <p className="text-[13px] text-[#4b4f3b] leading-snug mt-1">{tr("This device could not read it. You can ask them to send it again.")}</p>
              </div>
            ) : agentLink && agentMessage ? (
              <AgentMessageCard message={agentMessage} linkName={agentLink.name} peerAddress={agentLink.agentAddress} />
            ) : isAgreement ? (
              <AgreementCard raw={content} isMe={isMe} dmPeerInboxId={dmPeerInboxId} senderInboxId={msg.senderInboxId} selfInboxId={clientInboxId} sentAtMs={typeof msg.sentAtNs === 'number' ? (msg.sentAtNs > 1e15 ? msg.sentAtNs / 1e6 : msg.sentAtNs) : undefined} />
            ) : meeting ? (
              <MeetingCard invite={meeting} isMe={isMe} />
            ) : remoteAttachment ? (
              <RemoteAttachmentBubble att={remoteAttachment} isMe={isMe} onOpenLightbox={onOpenLightbox} />
            ) : largeFile ? (
              <LargeFileBubble file={largeFile} isMe={isMe} />
            ) : recordMessage ? (
              <RecordCard message={recordMessage} members={recordMembers ?? []} arrive={enter} />
            ) : isSticker ? (
              <StickerBubble
                content={content}
                msgKey={typeof msg.id === 'string' ? msg.id : undefined}
                fresh={(() => {
                  const raw: any = typeof msg.sentAtNs === 'number' ? (msg.sentAtNs > 1e15 ? msg.sentAtNs / 1e6 : msg.sentAtNs) : (msg.sent || msg.sentAt || Date.now());
                  const t = new Date(raw).getTime();
                  return Number.isFinite(t) && Math.abs(Date.now() - t) < 15000;
                })()}
              />
            ) : isArticle ? (
              <ArticleBubble content={content} isMe={isMe} />
            ) : isPoll ? (
              <PollBubble content={content} msg={msg} isMe={isMe} onVotePoll={onVotePoll} clientInboxId={clientInboxId} />
            ) : isZkPayment ? (
              <ZkPaymentBubble content={content} isMe={isMe} />
            ) : isZkEscrow ? (
              <ZkEscrowBubble content={content} isMe={isMe} />
            ) : isZkTip ? (
              <ZkTipBubble content={content} isMe={isMe} />
            ) : isZkStream ? (
              <ZkStreamBubble content={content} isMe={isMe} />
            ) : isZkInvoice ? (
              <ZkInvoiceBubble content={content} isMe={isMe} />
            ) : isPayment ? (
              <PaymentBubble content={content} isMe={isMe} />
            ) : isTip ? (
              <TipBubble content={content} isMe={isMe} />
            ) : isCallLog ? (
              <CallLogBubble content={content} isMe={isMe} />
            ) : isCallOffer ? (
              <CallOfferBubble content={content} isMe={isMe} />
            ) : isGroupCall ? (
              <GroupCallBubble content={content} isMe={isMe} onJoinGroupCall={onJoinGroupCall} />
            ) : isMissedCall ? (
              <MissedCallBubble content={content} isMe={isMe} />
            ) : isGif && gifUrl ? (
              <button
                type="button"
                onClick={() => onOpenLightbox(gifUrl)}
                aria-label={tr("Open GIF")}
                className={`block rounded-2xl overflow-hidden border border-[#e8e8e6] ${isMe ? 'rounded-br-[6px]' : 'rounded-bl-[6px]'} active:scale-[0.99] transition-transform`}
              >
                <img decoding="async" src={gifUrl} alt="" className="max-w-[240px] max-h-[220px] object-cover block" loading="lazy" />
              </button>
            ) : isPremium ? (
              <RenderPremiumSticker
                code={content.replace('__STICKER__', '')}
                size="96px"
                fresh={(() => {
                  const raw: any = typeof msg.sentAtNs === 'number' ? (msg.sentAtNs > 1e15 ? msg.sentAtNs / 1e6 : msg.sentAtNs) : (msg.sent || msg.sentAt || Date.now());
                  const t = new Date(raw).getTime();
                  return Number.isFinite(t) && Math.abs(Date.now() - t) < 8000;
                })()}
              />
            ) : isAudio && audioSrc ? (
              <div className={`${CARD} px-3 py-2 ${isMe ? 'rounded-br-[6px]' : 'rounded-bl-[6px]'}`}>
                <CustomAudioPlayer src={audioSrc} isMe={isMe} />
              </div>
            ) : isLocation && locationCoords ? (
              <LocationBubble coords={locationCoords} isMe={isMe} isLive={content.startsWith('[LIVELOCATION]')} />
            ) : isMedia ? (
              mediaUrl ? (
                (mediaObj?.mime || '').startsWith('video/') ? (
                  <video src={mediaUrl} controls playsInline preload="metadata" className="max-w-[260px] max-h-[260px] rounded-2xl border border-[#e8e8e6] bg-[#141900] block" />
                ) : (
                  <button type="button" onClick={() => onOpenLightbox(mediaUrl)} aria-label={tr("Open photo")} className="block rounded-2xl overflow-hidden border border-[#e8e8e6]">
                    <img decoding="async" src={mediaUrl} alt="" className="max-w-[260px] max-h-[300px] object-cover block" />
                  </button>
                )
              ) : (
                <div className={`${CARD} w-[220px] h-[160px] flex items-center justify-center text-[13px] text-[#626554]`}>{tr("Loading photo")}</div>
              )
            ) : attachment ? (
              <div className={`relative group ${isImageFile || isVideoFile ? `rounded-2xl overflow-hidden border border-[#e8e8e6] bg-white ${isMe ? 'rounded-br-[6px]' : 'rounded-bl-[6px]'}` : ''}`}>
                {(isImageFile || isVideoFile) && (
                  <button
                    type="button"
                    onClick={saveToVault}
                    className="icon-btn absolute top-2 right-2 w-9 h-9 flex items-center justify-center bg-white/95 rounded-full text-[#141900] shadow-sm z-10"
                    aria-label={tr("Save to vault")}
                    title={tr("Save to vault")}
                  >
                    <Lock size={14} strokeWidth={2} />
                  </button>
                )}
                {isVideoFile ? (
                  <InlineVideo src={attachment.url} className="max-w-[260px] max-h-[240px] block bg-[#141900]" />
                ) : isImageFile ? (
                  <button type="button" onClick={() => onOpenLightbox(attachment.url)} aria-label={tr("Open {name}", { name: attachment.name })} className="block">
                    <img decoding="async" src={attachment.url} alt={attachment.name} className="max-w-[260px] max-h-[300px] object-cover block" />
                  </button>
                ) : (
                  <a
                    href={attachment.url}
                    download={attachment.name}
                    onClick={e => e.stopPropagation()}
                    className={`${CARD} flex items-center gap-3 px-3.5 py-3 min-w-[220px] max-w-[300px] hover:border-[#d3d4ce] transition-colors`}
                  >
                    <span className="w-10 h-10 rounded-xl lg-recessed text-[#141900] flex items-center justify-center shrink-0" aria-hidden="true">
                      <FileText size={18} strokeWidth={1.8} />
                    </span>
                    <span className="flex flex-col min-w-0 flex-1">
                      <span className="text-[14.5px] font-medium text-[#141900] truncate">{attachment.name}</span>
                      <span className="text-[13px] text-[#626554]">{fileExt ? fileExt.toUpperCase() : tr("File")}</span>
                    </span>
                    <Download size={16} strokeWidth={1.9} className="text-[#4b4f3b] shrink-0" aria-hidden="true" />
                  </a>
                )}
              </div>
            ) : msg.senderInboxId === '__bot__' ? (
              <div className={`${CARD} p-3.5 max-w-[340px]`}>
                <CardLabel icon={<Bot size={13} strokeWidth={2} />}>{tr("Ledger Chat assistant")}</CardLabel>
                <div className="text-[15px] text-[#141900] whitespace-pre-wrap [overflow-wrap:anywhere] mt-2 leading-relaxed">
                  {content.replace(/^🤖 /, '').split('\n').map((line: string, i: number) => (
                    <p key={i} className={line.startsWith('**') ? 'font-semibold' : ''}>
                      {line.replace(/\*\*/g, '')}
                    </p>
                  ))}
                </div>
              </div>
            ) : (
              <div className={`relative ledger-bubble-text ${textBubble} ${padding} ${isUrgent ? 'ring-2 ring-rose-500 shadow-md' : ''}`}>
                {isUrgent && (
                  <div className={`flex items-center gap-1.5 mb-1.5 font-mono text-[12px] font-bold uppercase tracking-wider ${isMe ? 'text-rose-300' : 'text-rose-600'}`}>
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                    <span>{tr("[URGENT] High Priority")}</span>
                  </div>
                )}
                {replyMsg && storyQuote && (
                  <StoryQuote
                    kind={storyQuote.kind}
                    snippet={replyMsg.content}
                    mine={storyOwner?.mine ?? false}
                    authorName={storyOwner && !storyOwner.mine ? storyOwner.name : null}
                    onDark={isMe}
                  />
                )}
                {replyMsg && !storyQuote && (
                  <button
                    type="button"
                    onClick={jumpToReply}
                    className={`flex items-stretch gap-2 mb-1.5 -mx-1 px-2 py-1.5 rounded-xl text-left max-w-[260px] transition-colors ${
                      isMe ? 'bg-white/10 hover:bg-white/15' : 'lg-recessed hover:bg-[#e8e8e6]'
                    }`}
                  >
                    <span className={`w-[3px] rounded-full shrink-0 ${isMe ? 'bg-white/60' : 'bg-[#141900]'}`} aria-hidden="true" />
                    <span className="flex flex-col min-w-0">
                      <span className={`text-[12.5px] font-semibold truncate ${isMe ? 'text-white/85' : 'text-[#141900]'}`}>{quoted ? (quoted.isMe ? tr("You") : quoted.name) : tr("Reply")}</span>
                      <span className={`text-[13px] truncate ${isMe ? 'text-white/70' : 'text-[#626554]'}`}>{formatMessagePreview(replyMsg.content)}</span>
                    </span>
                  </button>
                )}
                {isCodeBlock ? (
                  <div className="relative group my-1">
                    <pre className="font-mono text-[12.5px] bg-[#141900] text-[#ecffa8] p-3 rounded-xl overflow-x-auto leading-relaxed border border-white/10 select-text">
                      <code>{codeContent}</code>
                    </pre>
                    <button
                      type="button"
                      onClick={() => { navigator.clipboard.writeText(codeContent || ''); toast.success(tr("Code copied to clipboard")); }}
                      className="absolute top-2 right-2 px-2 py-0.5 rounded bg-white/20 hover:bg-white/30 text-white text-[12px] font-mono opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      {tr("Copy")}
                    </button>
                  </div>
                ) : (
                  <p
                    // flow-root: the time floats at the end; when it drops to its own line the
                    // paragraph must grow around it, or it hangs outside the bubble.
                    className={`whitespace-pre-wrap [overflow-wrap:anywhere] leading-[1.45] select-text${metaInside ? ' flow-root' : ''}`}
                    style={{ fontSize: `${fontSizePx}px`, fontFamily, WebkitUserSelect: 'text', userSelect: 'text' } as React.CSSProperties}
                  >
                    {isBurned
                      ? <span className={`italic ${isMe ? 'text-white/60' : 'text-[#626554]'}`}>{tr("This message was deleted")}</span>
                      : content}
                    {msg.edited && !isBurned && !metaInside && (
                      <span className={`text-[12px] ml-1.5 ${isMe ? 'text-white/75' : 'text-[#626554]'}`}>{tr("edited")}</span>
                    )}
                    {metaInside && (
                      // Floats to the bottom right of the last line; the empty span keeps room for it
                      // so a long last line wraps instead of running under the time.
                      <span className={`msg-inmeta float-right inline-flex items-center gap-1 ml-3 mt-1.5 -mb-0.5 translate-y-[3px] text-[12px] leading-none tabular-nums select-none opacity-[0.72]`}>
                        {msg.edited && !isBurned && <span>{tr("edited")}{' · '}</span>}
                        <time dateTime={new Date(sentTime).toISOString()}>{new Date(sentTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
                        {isMe && <MessageTicks status={msg.status} readReceipts={readReceipts} inBubble />}
                      </span>
                    )}
                  </p>
                )}
                {(() => {
                  const firstUrl = extractFirstUrl(content);
                  if (!firstUrl || isBurned || isCodeBlock) return null;
                  return <BubbleLinkPreview url={firstUrl} isMe={isMe} />;
                })()}
              </div>
            )}

            {msg.reactions && Object.keys(msg.reactions).length > 0 && (
              <div className={`flex flex-wrap gap-1 -mt-1.5 relative z-[1] ${isMe ? 'justify-end pr-2' : 'justify-start pl-2'}`}>
                {Object.entries(msg.reactions).map(([emoji, users]: [string, any]) => {
                  const mine = Array.isArray(users) && users.includes(clientInboxId || '');
                  return (
                    <button
                      type="button"
                      key={emoji}
                      onClick={() => onReact(msg.id, emoji)}
                      aria-pressed={mine}
                      aria-label={`${emoji} ${Array.isArray(users) ? users.length : ''}`}
                      className={`icon-btn lg-pill text-[13px] h-6 px-1.5 rounded-full flex items-center gap-1 transition-transform active:scale-95 ${
                        mine ? 'ring-1 ring-[#141900]' : ''
                      }`}
                    >
                      <span>{emoji}</span>
                      {Array.isArray(users) && users.length > 1 && <span className="text-[12px] tabular-nums text-[#4b4f3b]">{users.length}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Design 081: the thread this message starts, always visible (never only on hover). */}
          {threadCount > 0 && onOpenThread && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onOpenThread(); }}
              data-testid="thread-count"
              className={`mt-1 inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-full lg-pill text-[12.5px] font-medium text-[var(--ld-ink)] ${isMe ? 'self-end' : 'self-start'}`}
            >
              <MessagesSquare size={13} strokeWidth={1.9} aria-hidden="true" />
              {threadCount === 1 ? tr("1 reply") : tr("{count} replies", { count: threadCount })}
            </button>
          )}

          {/* Time and delivery */}
          {!metaInside && !metaHidden && <div className={`msg-meta flex items-center gap-1.5 mt-1 px-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
            {msg.viaServer && (
              <span className="inline-flex items-center gap-1 text-[12px] text-[#8f5b00]" title={tr("This message went through our server because an encrypted connection was not available. Our server could read it.")}>
                <LockOpen size={11} strokeWidth={2} aria-hidden="true" />{" "}{tr("Not end to end encrypted")}
              </span>
            )}
            {isBurning && secondsLeft !== null && (
              <span
                className={`text-[12px] tabular-nums font-medium ${secondsLeft < 60 ? 'text-[#c0362c]' : secondsLeft < 3600 ? 'text-[#8f5b00]' : 'text-[#626554]'}`}
                title={tr("This message disappears in {formatBurnRemaining}", { formatBurnRemaining: formatBurnRemaining(secondsLeft) })}
                aria-label={tr("Disappears in {formatBurnRemaining}", { formatBurnRemaining: formatBurnRemaining(secondsLeft) })}
              >
                <Flame size={11} strokeWidth={2} className="inline -mt-0.5 mr-0.5" aria-hidden="true" />{formatBurnRemaining(secondsLeft)}
              </span>
            )}
            <span className="msg-time text-[12px] tabular-nums text-[#626554]">
              {new Date(sentTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            {isMe && !msg.failed && <MessageTicks status={msg.status} readReceipts={readReceipts} />}
            {isMe && msg.failed && !failedReason(msg.error) && (
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#c0362c]" role="status">
                <XCircle size={13} strokeWidth={2} aria-hidden="true" />{tr("Not sent")}
              </span>
            )}
          </div>}
          {/* Design 084 (14 Dec 2026): what happened, that nothing was delivered, and two ways on. */}
          {isMe && msg.failed && !metaInside && (onRetry || onDiscard) && (
            <div className="flex flex-col items-end gap-1.5 mt-1 px-1" data-testid="send-failed">
              <span className={`text-[12.5px] leading-snug text-right max-w-[300px] ${failedReason(msg.error) ? 'text-[#c0362c] font-medium' : 'text-[#4b4f3b]'}`} role={failedReason(msg.error) ? 'status' : undefined}>
                {failedReason(msg.error) ? tr(failedReason(msg.error) as string) : tr("Nothing was delivered.")}
              </span>
              <span className="flex gap-2">
                {onDiscard && (
                  <button type="button" onClick={(e) => { e.stopPropagation(); onDiscard(msg); }} className="ld-btn ld-btn--secondary ld-btn--compact" style={{ width: 'auto' }}>
                    {tr("Delete")}
                  </button>
                )}
                {onRetry && (
                  <button type="button" onClick={(e) => { e.stopPropagation(); onRetry(msg); }} className="ld-btn ld-btn--primary" style={{ width: 'auto', minHeight: 36, padding: '0 16px' }} aria-label={tr("Send this message again")}>
                    {tr("Retry")}
                  </button>
                )}
              </span>
            </div>
          )}
        </motion.div>
      </div>
    </React.Fragment>
  );
});
MessageBubble.displayName = 'MessageBubble';
