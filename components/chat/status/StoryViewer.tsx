'use client';

/**
 * StoryViewer: one person's Status, full screen, as in Signal (1 Dec 2026).
 *
 * Progress bars, 5 s per text or photo and the length of a video, hold to pause, tap the left
 * third for the previous one and the rest for the next, Esc or the cross to close. Opening someone
 * else's Status records a view (unless read receipts are off); on your own you see how many people
 * saw each one and who, newest first (lib/chat/story-views.ts, app/api/chat/stories/[id]/views).
 *
 * Design 156 (23 Dec 2026): on someone else's stories, Options opens "Stories from <name>" with
 * "Mute their stories" (lib/chat/story-mute.ts, synced only between your own devices). The story
 * pauses while it is open. Muting hides the person from the stories row and moves them to "Muted"
 * in the Stories tab; it changes nothing in the chat and nothing the other person can see.
 *
 * 25 Dec 2026: Options also has "Report a story". The parent closes the viewer and opens StoryReport.tsx.
 *
 * Design 158 (23 Dec 2026): on your own story, "N replies" beside the views opens "Replies to your
 * story": who replied and what, newest first, worked out from the messages this device keeps
 * (lib/chat/story-replies.ts). Tapping one opens your private chat with that person.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { loadStatusMedia, parseStatusMedia } from '@/lib/chat/status-media';
import { hoursLeft, isExpired } from '@/lib/chat/story-expiry';
import { useT } from '@/lib/i18n/client';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { PeerAvatar } from '@/components/chat/ui/kit';
import { viewerName, type ViewerRow } from '@/lib/chat/story-views';
import type { StoryReply } from '@/lib/chat/story-replies';
import { storyQuoteKind, storyQuoteSnippet } from '@/lib/chat/story-reply';
import { LdToggleRow } from '@/components/ledger-ds';
import s from './StoryViewer.module.css';

export interface ViewerStory {
  id: string;
  authorAddress: string;
  contentUrl: string;
  mediaType: string;
  createdAt: string | number;
  viewCount?: number;
}

const PHOTO_MS = 5000;

/* In-house glyphs, like the rest of Status (no icon library). */
const Cross = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);
const EyeGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M1.8 10S5 4.5 10 4.5 18.2 10 18.2 10 15 15.5 10 15.5 1.8 10 1.8 10z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><circle cx="10" cy="10" r="2.6" stroke="currentColor" strokeWidth="1.6" /></svg>
);
const ClockGlyph = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" /><path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const ChevronGlyph = ({ dir }: { dir: 'left' | 'right' }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d={dir === 'left' ? 'M12.5 4.5L7 10l5.5 5.5' : 'M7.5 4.5L13 10l-5.5 5.5'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const MoreGlyph = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="4.5" cy="10" r="1.6" fill="currentColor" /><circle cx="10" cy="10" r="1.6" fill="currentColor" /><circle cx="15.5" cy="10" r="1.6" fill="currentColor" /></svg>
);
const ReplyGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3.5 15.5l1.1-3.3A6.5 6.5 0 1 1 7.8 15l-4.3.5z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
);

function since(ts: string | number, t: ReturnType<typeof useT>): string {
  const d = Date.now() - new Date(ts).getTime();
  if (d < 60_000) return t('Just now');
  if (d < 3_600_000) return t('{n} min ago', { n: Math.floor(d / 60_000) });
  return t('{n} h ago', { n: Math.floor(d / 3_600_000) });
}

function Media({ story, onDuration, paused }: { story: ViewerStory; onDuration: (ms: number) => void; paused: boolean }) {
  const t = useT();
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const media = story.mediaType === 'text' ? null : parseStatusMedia(story.contentUrl);
  const { mediaType, contentUrl } = story;
  useEffect(() => {
    setSrc(null);
    setFailed(false);
    const m = mediaType === 'text' ? null : parseStatusMedia(contentUrl);
    if (!m) return;
    let url: string | null = null;
    let live = true;
    loadStatusMedia(m).then(u => { url = u; if (live) setSrc(u); else URL.revokeObjectURL(u); }).catch(() => live && setFailed(true));
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [mediaType, contentUrl]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused) v.pause(); else v.play().catch(() => {});
  }, [paused, src]);
  if (story.mediaType === 'text') return <div className={s.text}>{story.contentUrl}</div>;
  if (!media || failed) return <div className={s.text}>{t('This status is not available.')}</div>;
  if (!src) return <div className={s.text} aria-label={t('Loading')} />;
  return story.mediaType === 'video'
    ? <video ref={videoRef} src={src} className={s.media} autoPlay playsInline muted={false} onLoadedMetadata={e => onDuration(Math.min(30_000, Math.max(1000, (e.currentTarget.duration || 5) * 1000)))} />
    : <img decoding="async" src={src} alt={t('Status photo')} className={s.media} />;
}

export function StoryViewer({ stories, authorName, isMine, sendViewReceipts, onClose, onReply, onSeen, onDelete, muted = false, onToggleMute, onReport, defaultOptionsOpen = false, replies, replyName, onOpenReply, defaultRepliesOpen = false }: {
  stories: ViewerStory[];
  authorName: string;
  isMine: boolean;
  /** Off when the person turned read receipts off: no view is recorded (Signal's rule). */
  sendViewReceipts: boolean;
  onClose: () => void;
  /** Design 151: the reply opens the private chat quoting this story (lib/chat/story-reply.ts). */
  onReply?: (story: ViewerStory) => void;
  onSeen?: (storyId: string) => void;
  /** Your own story: delete it for everyone (DELETE /api/chat/stories). */
  onDelete?: (storyId: string) => void;
  /** Design 156: this person's stories are muted on your devices. */
  muted?: boolean;
  /** Design 156: mute or unmute this person's stories. Without it there is no Options button. */
  onToggleMute?: (muted: boolean) => void;
  /** Reports the story on screen. Without it, and without onToggleMute, there is no Options button. */
  onReport?: (story: ViewerStory) => void;
  /** The e2e harness opens Options straight away (design 156). */
  defaultOptionsOpen?: boolean;
  /** Design 158, your own story: the replies on this device by story id; null while counting. Without it there is no Replies button. */
  replies?: ReadonlyMap<string, StoryReply[]> | null;
  /** The name you see for whoever replied or saw the story. */
  replyName?: (address: string) => string;
  /** Design 158: opens your private chat with whoever replied. */
  onOpenReply?: (address: string) => void;
  /** The e2e harness opens Replies straight away (design 158). */
  defaultRepliesOpen?: boolean;
}) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [held, setHeld] = useState(false);
  const [durationMs, setDurationMs] = useState(PHOTO_MS);
  const [viewers, setViewers] = useState<ViewerRow[] | null>(null);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canMute = !isMine && Boolean(onToggleMute);
  const canReport = !isMine && Boolean(onReport);
  const hasOptions = canMute || canReport;
  const [optionsOpen, setOptionsOpen] = useState(defaultOptionsOpen && hasOptions);
  const canListReplies = isMine && replies !== undefined;
  const [repliesOpen, setRepliesOpen] = useState(defaultRepliesOpen && canListReplies);
  const recorded = useRef<Set<string>>(new Set());
  const story = stories[index];
  // Checked on every render: the progress ticks re-render, so a story that runs out while open turns into 153.
  const expired = story ? isExpired(story.createdAt) : false;
  const paused = held || viewersOpen || optionsOpen || repliesOpen || expired;

  const next = useCallback(() => {
    setProgress(0);
    setDurationMs(PHOTO_MS);
    setIndex(i => {
      if (i + 1 >= stories.length) { onClose(); return i; }
      return i + 1;
    });
  }, [stories.length, onClose]);
  const prev = useCallback(() => { setProgress(0); setDurationMs(PHOTO_MS); setIndex(i => Math.max(0, i - 1)); }, []);

  // Progress, paused while held or while the viewers list is open.
  useEffect(() => {
    if (!story || paused) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      setProgress(p => {
        const n = p + dt / durationMs;
        if (n >= 1) { queueMicrotask(next); return 1; }
        return n;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [story, paused, durationMs, next]);

  // A view for someone else's Status, once per Status.
  useEffect(() => {
    if (!story) return;
    onSeen?.(story.id);
    if (isMine || !sendViewReceipts || recorded.current.has(story.id)) return;
    recorded.current.add(story.id);
    fetch(`/api/chat/stories/${encodeURIComponent(story.id)}/views`, { method: 'POST', credentials: 'include' }).catch(() => {});
  }, [story, isMine, sendViewReceipts, onSeen]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (optionsOpen) setOptionsOpen(false); else if (viewersOpen) setViewersOpen(false); else if (repliesOpen) setRepliesOpen(false); else onClose(); }
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [next, prev, onClose, viewersOpen, optionsOpen, repliesOpen]);

  const openViewers = async () => {
    if (!story) return;
    setViewersOpen(true);
    setConfirmDelete(false);
    setViewers(null);
    try {
      const res = await fetch(`/api/chat/stories/${encodeURIComponent(story.id)}/views`, { credentials: 'include', cache: 'no-store' });
      const j = res.ok ? await res.json() : { viewers: [] };
      setViewers(Array.isArray(j.viewers) ? j.viewers : []);
    } catch {
      setViewers([]);
    }
  };

  if (!story) return null;
  const count = viewers?.length ?? story.viewCount;
  // Design 158: this story's replies on this device (null while counting).
  const storyReplies = canListReplies ? (replies ? (replies.get(story.id) ?? []) : null) : null;
  const storySubject = storyQuoteKind(story.mediaType) === 'text'
    ? storyQuoteSnippet(story)
    : storyQuoteKind(story.mediaType) === 'image' ? t('Photo') : t('Video');

  return (
    <div className={s.root} role="dialog" aria-modal="true" aria-label={t('Status from {name}', { name: authorName })}>
      {/* Design 157: the screen's title, for screen readers (the frame shows the name). */}
      <h1 className={s.srOnly}>{t('Status from {name}', { name: authorName })}</h1>
      {/* Design 157, on a computer: visible buttons beside the frame (the tap halves stay). Hidden on a phone. */}
      <button type="button" className={`${s.deskNav} ${s.deskPrev}`} onClick={prev} disabled={index === 0} aria-label={t('Previous status')} data-testid="story-desk-prev"><ChevronGlyph dir="left" /></button>
      <button type="button" className={`${s.deskNav} ${s.deskNext}`} onClick={next} aria-label={t('Next status')} data-testid="story-desk-next"><ChevronGlyph dir="right" /></button>
      <div className={s.frame}>
      <div className={s.bars} aria-hidden="true">
        {stories.map((st, i) => (
          <div key={st.id} className={s.bar}>
            <div className={s.barFill} style={{ transform: `scaleX(${i < index ? 1 : i === index ? progress : 0})` }} />
          </div>
        ))}
      </div>

      <div className={s.head}>
        <PeerAvatar address={story.authorAddress} name={authorName} size={36} />
        <div className={s.who}>
          <div className={s.name}><span className={s.nameText}>{isMine ? t('My status') : authorName}</span><GoldTickFor address={story.authorAddress} size={14} /></div>
          <div className={s.time}>{since(story.createdAt, t)}</div>
        </div>
        {hasOptions && (
          <button
            type="button"
            className={s.iconBtn}
            onClick={() => setOptionsOpen(true)}
            aria-label={t('Options for stories from {name}', { name: authorName })}
            aria-haspopup="dialog"
            aria-expanded={optionsOpen}
            data-testid="story-options"
          >
            <MoreGlyph />
          </button>
        )}
        <button type="button" className={s.iconBtn} onClick={onClose} aria-label={t('Close')}><Cross size={20} /></button>
      </div>

      <div
        className={s.stage}
        onPointerDown={() => setHeld(true)}
        onPointerUp={() => setHeld(false)}
        onPointerLeave={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
      >
        {expired ? (
          // Design 153: the story is gone; say so and why, with one way out. Nothing is fetched.
          <div className={s.expired} role="status" data-testid="story-expired">
            <ClockGlyph />
            <h2 className={s.expiredTitle}>{t('This story is no longer here')}</h2>
            <p className={s.expiredText}>
              {isMine
                ? t('Stories last 24 hours. You can share a new one at any time.')
                : t('Stories last 24 hours. {name} can share a new one at any time.', { name: authorName })}
            </p>
            <button type="button" className={s.expiredBtn} onClick={onClose}>{t('Close')}</button>
          </div>
        ) : (
          <Media story={story} paused={paused} onDuration={setDurationMs} />
        )}
        <button type="button" className={s.tapPrev} onClick={prev} aria-label={t('Previous status')} />
        <button type="button" className={s.tapNext} onClick={next} aria-label={t('Next status')} />
      </div>

      <div className={s.foot}>
        {expired ? null : isMine ? (
          <div className={s.pillRow}>
            <button type="button" className={s.pill} onClick={openViewers}>
              <EyeGlyph />
              {typeof count === 'number' ? t('{n} views', { n: count }) : t('Views')}
            </button>
            {canListReplies && (
              <button
                type="button"
                className={s.pill}
                onClick={() => { setViewersOpen(false); setRepliesOpen(true); }}
                aria-haspopup="dialog"
                aria-expanded={repliesOpen}
                data-testid="story-replies"
              >
                <ReplyGlyph />
                {storyReplies === null ? t('Replies') : storyReplies.length === 1 ? t('1 reply') : t('{count} replies', { count: storyReplies.length })}
              </button>
            )}
          </div>
        ) : onReply ? (
          <div className={s.replyWrap}>
            <button type="button" className={s.pill} onClick={() => { const replied = story; onClose(); onReply(replied); }}>
              <ReplyGlyph />
              {t('Reply in chat')}
            </button>
            {/* Design 147: where the reply goes, said before it is written. */}
            <p className={s.footNote}>{t('Your reply goes to your private chat with {name}.', { name: authorName })}</p>
          </div>
        ) : null}
      </div>

      {viewersOpen && (
        <div className={s.viewers} role="dialog" aria-label={t('Viewed by')}>
          <div className={s.viewersHead}>
            <h2 className={s.viewersTitle}>{viewers ? t('Viewed by {n}', { n: viewers.length }) : t('Viewed by')}</h2>
            <button type="button" className={s.closeDark} onClick={() => setViewersOpen(false)} aria-label={t('Close')}><Cross size={18} /></button>
          </div>
          {/* Design 150: when it was published and how long it stays. */}
          <p className={s.viewersMeta}>{t('Published {ago} · {h} h left', { ago: since(story.createdAt, t), h: hoursLeft(story.createdAt) })}</p>
          <p className={s.viewersNote}>{t('Only you see this list. People who turned read receipts off are not counted. Status is stored on our server, so the server sees who viewed it too.')}</p>
          {viewers === null ? (
            <p className={s.empty}>{t('Loading')}</p>
          ) : viewers.length === 0 ? (
            <p className={s.empty}>{t('No views yet.')}</p>
          ) : (
            <ul className={s.viewersList}>
              {viewers.map(v => {
                const name = viewerName(v, replyName?.(v.address));
                return (
                <li key={v.address} className={s.viewer}>
                  <PeerAvatar address={v.address} name={name} size={40} />
                  <span className={s.viewerName}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span><GoldTickFor address={v.address} size={14} /></span>
                  <span className={s.viewerTime}>{since(v.viewedAt, t)}</span>
                </li>
                );
              })}
            </ul>
          )}
          {onDelete ? (
            <div className={s.viewersActions} data-testid="story-delete">
              {confirmDelete ? (
                <>
                  <p className={s.viewersNote} role="alert">{t('Delete this story? It disappears for everyone who can see it.')}</p>
                  <div className={s.actionRow}>
                    <button type="button" className={s.btnSecondary} onClick={() => setConfirmDelete(false)}>{t('Cancel')}</button>
                    <button type="button" className={`${s.btnSecondary} ${s.btnDanger}`} onClick={() => { onDelete(story.id); onClose(); }}>{t('Delete story')}</button>
                  </div>
                </>
              ) : (
                <button type="button" className={`${s.btnSecondary} ${s.btnDanger}`} onClick={() => setConfirmDelete(true)}>{t('Delete story')}</button>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* Design 158: the replies to this story, from the chats on this device. White, like the viewers list. */}
      {repliesOpen && canListReplies && (
        <div className={s.viewers} role="dialog" aria-modal="true" aria-labelledby="story-replies-title" data-testid="story-replies-sheet">
          <div className={s.viewersHead}>
            <h2 id="story-replies-title" className={s.viewersTitle}>{t('Replies to your story')}</h2>
            <button type="button" className={s.closeDark} onClick={() => setRepliesOpen(false)} aria-label={t('Close')}><Cross size={18} /></button>
          </div>
          {storySubject ? <p className={s.viewersMeta} data-testid="story-replies-subject">{storySubject}</p> : null}
          {storyReplies === null ? (
            <p className={s.empty}>{t('Loading')}</p>
          ) : storyReplies.length === 0 ? (
            <p className={s.empty}>{t('No replies yet.')}</p>
          ) : (
            <ul className={s.viewersList}>
              {storyReplies.map(r => {
                const name = replyName ? replyName(r.from) : r.from;
                const line = r.body.kind === 'text' ? r.body.text : r.body.kind === 'voice' ? t('Voice message') : t('Message');
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      className={`${s.viewer} ${s.replyRow}`}
                      onClick={() => { if (onOpenReply) { onClose(); onOpenReply(r.from); } }}
                      disabled={!onOpenReply}
                      aria-label={t('Open your chat with {name}', { name })}
                      data-testid="story-reply-row"
                    >
                      <PeerAvatar address={r.from} name={name} size={40} />
                      <span className={s.replyText}>
                        <span className={s.viewerName}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span><GoldTickFor address={r.from} size={14} /></span>
                        <span className={s.replyLine}>{line}</span>
                      </span>
                      <span className={s.viewerTime}>{r.atMs > 0 ? since(r.atMs, t) : ''}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="ld-note" style={{ margin: '4px 22px 18px' }} data-testid="story-replies-note">
            <span style={{ flex: 'none', marginTop: 1 }}><ReplyGlyph /></span>
            <span>{t('Each reply arrives in your private chat. Nobody else sees it.')} {t('Only the replies in the chats on this device are listed.')}</span>
          </p>
        </div>
      )}

      {/* Design 156: the board's sheet. White, like the viewers list, over the paused story. */}
      {optionsOpen && hasOptions && (
        <div className={s.viewers} role="dialog" aria-modal="true" aria-labelledby="story-options-title" data-testid="story-options-sheet">
          <div className={s.viewersHead}>
            <h2 id="story-options-title" className={s.viewersTitle}>{t('Stories from {name}', { name: authorName })}</h2>
            <button type="button" className={s.closeDark} onClick={() => setOptionsOpen(false)} aria-label={t('Close')}><Cross size={18} /></button>
          </div>
          <div className={s.optionsBody}>
            {canMute && <>
            <div className="ld-card" data-testid="story-mute-toggle">
              <LdToggleRow
                title={t('Mute their stories')}
                subtitle={t("They won't appear at the top of your chats")}
                checked={muted}
                onChange={(on) => onToggleMute?.(on)}
              />
            </div>
            <p className="ld-note" data-testid="story-mute-note">
              <span style={{ flex: 'none', marginTop: 1 }}><EyeGlyph /></span>
              <span>{t("{name} isn't told that you muted their stories. Your chat doesn't change.", { name: authorName })}</span>
            </p>
            </>}
            {canReport && <button type="button" className={`${s.btnSecondary} ${s.btnDanger}`} onClick={() => onReport?.(story)} data-testid="story-report">{t('Report a story')}</button>}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
