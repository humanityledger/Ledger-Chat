'use client';
/**
 * The body of one community post, rendered the way private chats render the same formats:
 * encrypted photos, videos, voice notes and files (decrypted on this device), files above 20 MB,
 * GIFs, polls with one vote per member and live results, and text with tappable links, mentions,
 * wallets and transaction hashes (lib/communities/daily.ts).
 * Text is never rendered as markup.
 */
import React, { useMemo, useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { isAttachmentMessage, parseAttachmentMessage } from '@/lib/chat/remote-attachment';
import { gifUrl } from '@/lib/chat/outside-media';
import { parseLargeFileMessage } from '@/lib/chat/large-file';
import { RemoteAttachmentBubble } from '@/components/chat/RemoteAttachmentBubble';
import { LargeFileBubble } from '@/components/chat/LargeFileBubble';
import { encodePoll, encodeVote, parsePoll, tallyVotes, type IndexInput } from '@/lib/communities/media-index';
import { encodePollClose, isPollClosed } from '@/lib/communities/interactions';
import { isArticleMessage } from '@/lib/chat/article';
import { ArticleBubble } from '@/components/chat/article/ArticleBubble';
import { MessageBoundary } from '@/components/chat/MessageBoundary';
import { toast } from 'sonner';
import { AZTECSCAN_TX, ETHERSCAN_TX, richSegments, shortHex } from '@/lib/communities/daily';

const INK = '#141900';

/**
 * Post text: links open in a new tab; "@0x<wallet>" shows as @Name (gold when it is you); a wallet
 * shows as the member's name when known; a 32-byte hash gets Etherscan and Aztecscan links.
 */
function RichText({ text, me, nameFor, onMember }: { text: string; me: string; nameFor?: (a: string) => string | undefined; onMember?: (a: string) => void }) {
  const t = useT();
  const segs = useMemo(() => richSegments(text), [text]);
  const copy = (v: string) => {
    void navigator.clipboard?.writeText(v).then(() => toast.success(t('Copied.')), () => toast.error(t('Could not copy on this device.')));
  };
  const who = (a: string) => (onMember ? onMember(a) : copy(a));
  return (
    <p className="text-[18px] leading-relaxed mt-2 whitespace-pre-wrap break-words" style={{ color: INK }}>
      {segs.map((s, i) => {
        if (s.t === 'text') return <React.Fragment key={i}>{s.v}</React.Fragment>;
        if (s.t === 'link') return <a key={i} href={s.v} target="_blank" rel="noopener noreferrer nofollow" className="text-[#141900] underline underline-offset-2 break-all">{s.v}</a>;
        if (s.t === 'mention') {
          const mine = s.a === me.toLowerCase();
          return (
            <button key={i} type="button" onClick={() => who(s.a)} title={s.a} data-mention={s.a}
              className={`inline rounded-md px-1 font-semibold ${mine ? 'bg-[#ecffa8] text-[#141900]' : 'text-[#141900] hover:underline underline-offset-2'}`}>
              @{nameFor?.(s.a)?.trim() || shortHex(s.a)}
            </button>
          );
        }
        if (s.t === 'wallet') {
          const n = nameFor?.(s.a)?.trim();
          return (
            <button key={i} type="button" onClick={() => who(s.a)} title={s.a}
              className="lg-recessed inline rounded-md px-1 bg-[#f2ede4] hover:bg-[#e8e8e6] text-[0.92em]">
              {n ? <><span className="font-semibold">{n}</span> <span className="font-mono">{shortHex(s.a)}</span></> : <span className="font-mono">{shortHex(s.a)}</span>}
            </button>
          );
        }
        return (
          <span key={i} className="inline-flex flex-wrap items-baseline gap-x-1.5">
            <button type="button" onClick={() => copy(s.h)} title={s.h} aria-label={t('Copy {value}', { value: s.h })} className="lg-recessed font-mono text-[0.88em] rounded-md px-1 bg-[#f2ede4] hover:bg-[#e8e8e6]">{shortHex(s.h)}</button>
            <a href={ETHERSCAN_TX(s.h)} target="_blank" rel="noopener noreferrer nofollow" className="text-[14px] text-[#141900] underline underline-offset-2">Etherscan</a>
            <a href={AZTECSCAN_TX(s.h)} target="_blank" rel="noopener noreferrer nofollow" className="text-[14px] text-[#141900] underline underline-offset-2">Aztecscan</a>
          </span>
        );
      })}
    </p>
  );
}

function Lightbox({ url, onClose }: { url: string; onClose: () => void }) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-[260] bg-black/95 grid place-items-center p-3" role="dialog" aria-modal="true" onClick={onClose}>
      <button type="button" onClick={onClose} className="absolute right-3 top-[max(10px,env(safe-area-inset-top))] w-11 h-11 grid place-items-center rounded-full text-white hover:bg-white/10" aria-label={t('Close')}><X size={22} /></button>
      <img decoding="async" src={url} alt="" className="max-w-full max-h-full object-contain" onClick={(e) => e.stopPropagation()} />
    </div>
  );
}

export function PollCard({ pollId, question, options, hideResults, author, messages, me, onVote }: {
  pollId: string; question: string; options: string[]; hideResults?: boolean; author?: string; messages: IndexInput[]; me: string; onVote?: (encodedMessage: string) => Promise<unknown>;
}) {
  const t = useT();
  const { counts: rawCounts, voters } = useMemo(() => tallyVotes(messages, pollId, options.length), [messages, pollId, options.length]);
  const closed = useMemo(() => isPollClosed(messages, pollId, author), [messages, pollId, author]);
  const isAuthor = !!author && author.toLowerCase() === me.toLowerCase();
  // "Hide results until closed": everyone but the author sees only their own choice until then.
  const hidden = !!hideResults && !closed && !isAuthor;
  const counts = rawCounts;
  const mine = voters.get(me.toLowerCase());
  const [pending, setPending] = useState<number | null>(null);
  const shown = pending ?? mine;
  const total = counts.reduce((a, b) => a + b, 0) + (pending !== null && pending !== mine ? (mine === undefined ? 1 : 0) : 0);
  const vote = async (k: number) => {
    if (!onVote || k === shown || closed) return;
    setPending(k);
    try { await onVote(encodeVote(pollId, k)); } finally { setPending(null); }
  };
  return (
    <div className="mt-2 rounded-2xl p-3.5 lg-card">
      <p className="text-[12.5px] font-semibold uppercase tracking-wide text-[#626554]">{t('Poll')}</p>
      <p className="text-[17px] font-semibold mt-0.5 mb-2.5" style={{ color: INK }}>{question}</p>
      <div role="radiogroup" aria-label={question}>
        {options.map((o, k) => {
          const c = counts[k] + (pending === k && mine !== k ? 1 : 0) - (pending !== null && mine === k && pending !== k ? 1 : 0);
          const pct = total ? Math.round((Math.max(0, c) / total) * 100) : 0;
          const chosen = shown === k;
          return (
            <button key={k} type="button" role="radio" aria-checked={chosen} disabled={!onVote || closed} onClick={() => void vote(k)}
              className={`lg-recessed relative w-full min-h-[46px] rounded-xl mb-1.5 overflow-hidden text-left border ${chosen ? 'border-[#141900]' : 'border-transparent'} bg-[#f2ede4] disabled:cursor-default`}>
              {(shown !== undefined || closed) && !hidden && <span className="absolute inset-y-0 left-0 bg-[#d3d4ce] transition-[width] duration-300" style={{ width: `${pct}%` }} aria-hidden="true" />}
              <span className="relative flex items-center gap-2 px-3 py-2 text-[15.5px]" style={{ color: INK }}>
                {chosen && <Check size={16} strokeWidth={2.6} aria-hidden="true" />}
                <span className="flex-1 min-w-0 break-words">{o}</span>
                {(shown !== undefined || closed) && !hidden && <span className="tabular-nums font-semibold text-[14px]">{pct}%</span>}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-[13px] text-[#626554] mt-1">
        {hidden ? t('Results are shown when the poll closes') : total === 1 ? t('1 vote') : t('{count} votes', { count: total })}
        {closed ? ` · ${t('Closed')}` : shown === undefined && onVote ? ` · ${t('Tap an option to vote')}` : ''}
      </p>
      {/* Design 140 says "anonymous vote"; it is not: each vote is a post the members can read. */}
      <p className="text-[13px] text-[#626554]">{t('Not anonymous: members see who voted for what.')}</p>
      {isAuthor && !closed && onVote && (
        <button type="button" onClick={() => void onVote(encodePollClose(pollId))} className="mt-2 min-h-[40px] px-3 rounded-xl text-[13.5px] font-semibold text-[#141900] border border-[#d3d4ce] hover:bg-[#f2ede4]">{t('Close poll')}</button>
      )}
    </div>
  );
}

function PostBodyContent({ content, author, messages, me, onVote, nameFor, onMember }: { content: string; author?: string; messages: IndexInput[]; me: string; onVote?: (encodedMessage: string) => Promise<unknown>; nameFor?: (a: string) => string | undefined; onMember?: (a: string) => void }) {
  const t = useT();
  const [light, setLight] = useState<string | null>(null);
  const c = content.trim();
  // Articles (lib/chat/article.ts): the same card as in a chat, opening the article full screen.
  // `as unknown`: isArticleMessage is a `content is string` guard, so its false branch would narrow
  // the string c to never for every check below.
  if (isArticleMessage(c as unknown)) return <div className="mt-2"><ArticleBubble content={c} isMe={false} /></div>;
  const att = parseAttachmentMessage(c);
  if (att) {
    return (
      <div className="mt-2 max-w-[340px]">
        <RemoteAttachmentBubble att={att} isMe={false} onOpenLightbox={setLight} />
        {light && <Lightbox url={light} onClose={() => setLight(null)} />}
      </div>
    );
  }
  const large = parseLargeFileMessage(c);
  if (large) return <div className="mt-2 max-w-[340px]"><LargeFileBubble file={large} isMe={false} /></div>;
  if (isAttachmentMessage(c)) return <p className="mt-2 text-[14px] text-[#4b4f3b]">{t('This message cannot be opened in this version of the app.')}</p>;
  const gif = gifUrl(c);
  if (gif) {
    return <img decoding="async" src={gif} alt="GIF" loading="lazy" referrerPolicy="no-referrer" className="mt-2 rounded-2xl max-w-[280px] w-full" />;
  }
  if (c.startsWith('__AUDIO__data:audio/')) return <audio src={c.slice(9)} controls preload="none" className="mt-2 w-full max-w-[340px]" />;
  const poll = parsePoll(c);
  if (poll) return <PollCard {...poll} author={author} messages={messages} me={me} onVote={onVote} />;
  return <RichText text={c} me={me} nameFor={nameFor} onMember={onMember} />;
}

/** One post. If this one cannot be drawn, only this one says so: the rest of the community goes on. */
export function PostBody(props: React.ComponentProps<typeof PostBodyContent>) {
  return <MessageBoundary messageKey={props.content}><PostBodyContent {...props} /></MessageBoundary>;
}

/** Question + 2–10 options; sends one __POLL__ post (the same format as private chats). */
export function PollComposer({ onSend, onClose }: { onSend: (encoded: string) => void; onClose: () => void }) {
  const t = useT();
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState(['', '']);
  const [hide, setHide] = useState(false);
  const valid = q.trim() && opts.filter((o) => o.trim()).length >= 2;
  const field = 'w-full px-4 py-3 rounded-2xl bg-[#f2ede4] border border-transparent text-[16px] text-[#141900] placeholder:text-[#626554] outline-none focus:bg-white focus:border-[#141900]';
  return (
    <div className="lg-scrim fixed inset-0 z-[250] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={t('Create a poll')} onClick={onClose}>
      <div className="w-full sm:max-w-[440px] max-h-[92dvh] overflow-y-auto lg-sheet rounded-t-[28px] sm:rounded-[28px] p-5 pb-[max(18px,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[20px] font-semibold text-[#141900]">{t('Create a poll')}</h2>
          <button type="button" onClick={onClose} className="w-11 h-11 grid place-items-center rounded-full hover:bg-[#f2ede4]" aria-label={t('Close')}><X size={20} /></button>
        </div>
        <input autoFocus value={q} maxLength={300} onChange={(e) => setQ(e.target.value)} placeholder={t('Ask a question')} className={field} />
        <p className="text-[13px] font-semibold text-[#4b4f3b] mt-4 mb-1.5">{t('Options')}</p>
        {opts.map((o, i) => (
          <div key={i} className="flex gap-2 mb-2">
            <input value={o} maxLength={100} onChange={(e) => setOpts(opts.map((x, k) => (k === i ? e.target.value : x)))} placeholder={t('Option {n}', { n: i + 1 })} className={field} />
            {opts.length > 2 && <button type="button" onClick={() => setOpts(opts.filter((_, k) => k !== i))} className="w-12 shrink-0 grid place-items-center rounded-2xl hover:bg-[#f2ede4] text-[#626554]" aria-label={t('Remove option')}><Trash2 size={18} /></button>}
          </div>
        ))}
        {opts.length < 10 && <button type="button" onClick={() => setOpts([...opts, ''])} className="min-h-[44px] px-3 rounded-xl text-[14.5px] font-semibold text-[#141900] hover:bg-[#f2ede4] inline-flex items-center gap-1.5"><Plus size={17} />{t('Add an option')}</button>}
        <label className="mt-3 flex items-start gap-3 cursor-pointer select-none">
          <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} className="mt-1 w-5 h-5 accent-[#141900]" />
          <span><span className="block text-[14.5px] font-medium text-[#141900]">{t('Hide results until I close the poll')}</span><span className="block text-[12.5px] text-[#626554]">{t('Members still see each other’s votes in the group; this only hides the totals on screen.')}</span></span>
        </label>
        <p className="text-[12.5px] text-[#626554] mt-2">{t('Members see who voted for what: votes are posts in this encrypted community.')}</p>
        <button type="button" disabled={!valid} onClick={() => onSend(encodePoll(q, opts.filter((o) => o.trim()), undefined, { hideResults: hide }))} className="mt-4 w-full min-h-[52px] rounded-2xl bg-[#141900] lg-ink text-white text-[16px] font-semibold disabled:opacity-40">{t('Send poll')}</button>
      </div>
    </div>
  );
}
