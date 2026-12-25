'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { PeerAvatar, SectionLabel, EmptyState, PrimaryButton, SecondaryButton, IconButton, Sheet, SearchField, shortAddr } from './ui/kit';
import { LdRadioGroup, LdSegmented } from '@/components/ledger-ds';
import { loadStatusMedia, parseStatusMedia, STATUS_VIDEO_MAX_SECONDS, StatusMediaError, uploadStatusMedia } from '@/lib/chat/status-media';
import { useStoryReplies } from './status/useStoryReplies';
import { t, useT } from '@/lib/i18n/client';
import { GoldTickFor } from '@/components/personhood/GoldTick';
import { prefetchVerifiedNames, useVerifiedNamesVersion, verifiedNameOf } from '@/lib/personhood/verified-names';
import { StoryViewer, type ViewerStory } from './status/StoryViewer';
import { StoryReport } from './status/StoryReport';
import { addSeenStory, readSeenStories } from '@/lib/chat/story-strip';
import { splitByStoryMute } from '@/lib/chat/story-mute';
import { useStoryMutes } from './status/useStoryMutes';
import { useStoryArchive } from './status/useStoryArchive';
import { StoryArchiveSheet } from './status/StoryArchiveSheet';
import { expiredArchive } from '@/lib/chat/story-archive';
import { useLedgerSettings } from '@/lib/hooks/useLedgerSettings';
import { LdIcon } from '@/components/ledger-ds';

/*
 * Status: a short text, a photo or a video of up to 30 seconds, for 24 hours.
 *
 * Server rules live in app/api/chat/stories/route.ts: you see your own
 * statuses and those of people who saved you as a contact, narrowed to the
 * contacts the author picked. Statuses are stored on our server; photos and
 * videos are encrypted at rest with a key kept in the status record, so the
 * server can read them. The composer says Status is not end-to-end encrypted.
 */

/* In-house glyphs (no icon library). */
const G = {
  plus: <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>,
  trash: <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>,
  info: <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.4" /><path d="M8 7.2v4M8 4.9v.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>,
  ring: <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2.4" /><circle cx="10" cy="10" r="2.5" fill="currentColor" /></svg>,
  chev: <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>,
};

type Mode = 'text' | 'image' | 'video';

/** Decrypts and shows one photo or video status; text otherwise. */
function StatusBody({ story, compact = false }: { story: Story; compact?: boolean }) {
  const t = useT();
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const media = story.mediaType === 'text' ? null : parseStatusMedia(story.contentUrl);
  useEffect(() => {
    if (!media) return;
    let url: string | null = null;
    let live = true;
    loadStatusMedia(media).then(u => { url = u; if (live) setSrc(u); else URL.revokeObjectURL(u); }).catch(() => live && setFailed(true));
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.contentUrl]);
  if (story.mediaType === 'text') return <span className="block text-[14.5px] text-[#141900] whitespace-pre-wrap break-words">{story.contentUrl}</span>;
  if (!media || failed) return <span className="block text-[13.5px] text-[#626554]">{t("This {value} is not available.", { value: story.mediaType === 'video' ? 'video' : 'photo' })}</span>;
  if (!src) return <span className={`block rounded-xl lg-card ${compact ? 'h-24 w-24' : 'h-48 w-full'}`} aria-label={t("Loading")} />;
  const cls = `block rounded-xl lg-card object-cover ${compact ? 'h-24 w-24' : 'max-h-[60vh] w-full object-contain'}`;
  return story.mediaType === 'video'
    ? <video src={src} className={cls} controls={!compact} muted playsInline preload="metadata" />
    : <img decoding="async" loading="lazy" src={src} alt={t("Status photo")} className={cls} />;
}

interface Story {
  id: string;
  authorAddress: string;
  contentUrl: string;
  mediaType: string;
  createdAt: string | number;
  expiresAt: string | number;
  /** Own statuses only: how many contacts were picked (0 = all contacts). */
  audienceSize?: number;
  /** Own statuses only: how many people saw it (lib/chat/story-views.ts). */
  viewCount?: number;
}

interface LedgerUpdatesTabProps {
  myAddress: string;
  myName: string;
  contacts: Array<{ peerAddress: string; name?: string }>;
  onOpenChat: (address: string) => void;
  /** Design 151: «Reply in chat» from a story opens the chat with the story quoted. Without it, the chat opens as before. */
  onReplyToStory?: (address: string, story: { id: string; mediaType: string; contentUrl: string }) => void;
  /** Off when read receipts are off: opening a Status records no view (Signal's rule). */
  sendViewReceipts?: boolean;
  /** "Your story" in the chat list's stories row (design 040) asked for the composer. */
  startComposer?: boolean;
  onComposerStarted?: () => void;
}

/* Status ids this device has opened, so seen and unseen rings differ, as in Signal. The list lives
 * in lib/chat/story-strip.ts, shared with the stories row above the chat list (design 040). */

const MAX = 700;

const ago = (ts: string | number) => {
  const diff = Date.now() - new Date(ts).getTime();
  // Translated (lib/i18n/messages): it was always English.
  if (diff < 60_000) return t('Just now');
  if (diff < 3_600_000) return t('{n} min ago', { n: Math.floor(diff / 60_000) });
  return t('{n} h ago', { n: Math.floor(diff / 3_600_000) });
};

export const LedgerUpdatesTab: React.FC<LedgerUpdatesTabProps> = ({ myAddress, myName, contacts, onOpenChat, onReplyToStory, sendViewReceipts = true, startComposer = false, onComposerStarted }) => {
  const t = useT();
  const [seen, setSeen] = useState<Set<string>>(() => (typeof window === 'undefined' ? new Set() : readSeenStories(myAddress)));
  const [viewingMine, setViewingMine] = useState(false);
  const markSeen = useCallback((id: string) => {
    setSeen(prev => addSeenStory(myAddress, prev, id));
  }, [myAddress]);
  const [mine, setMine] = useState<Story[]>([]);
  const [others, setOthers] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [composer, setComposer] = useState(false);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [mode, setMode] = useState<Mode>('text');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string> | null>(null); // null = all contacts
  const [audienceQuery, setAudienceQuery] = useState('');
  // Designs 148 and 149: the composer, and who sees the story as a step of its own.
  const [step, setStep] = useState<'compose' | 'audience'>('compose');
  const [viewing, setViewing] = useState<string | null>(null);
  const [reporting, setReporting] = useState<ViewerStory | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Design 154: with story_archive on, this device keeps a copy of your stories (lib/chat/story-archive.ts).
  const { settings: ledgerSettings, updateSetting } = useLedgerSettings(myAddress);
  const archiveOn = Boolean(ledgerSettings.story_archive);
  const archive = useStoryArchive(myAddress, mine, archiveOn);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const archivedCount = expiredArchive(archive.entries, Date.now()).length;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // Design 040: "Your story" in the chat list opens this tab with the composer.
  useEffect(() => {
    if (!startComposer) return;
    setComposer(true);
    onComposerStarted?.();
  }, [startComposer, onComposerStarted]);

  const resetComposer = () => {
    setComposer(false); setDraft(''); setMode('text'); setFile(null); setPreview(null); setPicked(null); setAudienceQuery(''); setStep('compose');
  };

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  // Verified people (ZKPassport) show the name of their document and the gold tick, here as everywhere.
  useVerifiedNamesVersion();
  useEffect(() => { prefetchVerifiedNames([myAddress, ...contacts.map((c) => c.peerAddress)]); }, [myAddress, contacts]);
  const nameOf = (addr: string) => verifiedNameOf(addr) || contacts.find(c => c.peerAddress.toLowerCase() === addr.toLowerCase())?.name || shortAddr(addr);

  const load = useCallback(async () => {
    if (!myAddress) return;
    setLoading(true);
    try {
      const res = await fetch('/api/chat/stories', {
        credentials: 'include',
        cache: 'no-store',
        headers: { ...(myAddress ? { 'x-web3-address': myAddress } : {}) },
      });
      if (res.ok) {
        const { stories } = await res.json();
        const me = myAddress.toLowerCase();
        setMine((stories || []).filter((s: Story) => s.authorAddress?.toLowerCase() === me));
        setOthers((stories || []).filter((s: Story) => s.authorAddress?.toLowerCase() !== me));
      }
    } catch {
      /* the empty state covers it */
    }
    setLoading(false);
  }, [myAddress]);

  useEffect(() => { load(); }, [load]);

  const canPost = mode === 'text' ? Boolean(draft.trim()) : Boolean(file);
  const post = async () => {
    if (!canPost || posting) return;
    if (picked && picked.size === 0) { toast.error(t("Pick at least one contact, or choose All my contacts.")); return; }
    setPosting(true);
    try {
      let contentUrl = draft.trim();
      let mediaType: Mode = 'text';
      if (mode !== 'text' && file) {
        const up = await uploadStatusMedia(file);
        contentUrl = up.url;
        mediaType = up.kind;
      }
      const res = await fetch('/api/chat/stories', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(myAddress ? { 'x-web3-address': myAddress } : {}),
        },
        body: JSON.stringify({ contentUrl, mediaType, audience: picked ? Array.from(picked) : [] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new StatusMediaError(
          res.status === 401 ? 'Your session has expired. Sign in again to post.'
          : data?.error === 'Too many active statuses' ? 'You have 30 active statuses. Delete one first.'
          : typeof data?.error === 'string' && /characters|Ledger Chat attachment/.test(data.error) ? data.error
          : 'Could not post your status. Try again.');
      }
      setMine(prev => [data.story, ...prev]);
      resetComposer();
      toast.success(t("Status posted"));
    } catch (e: any) {
      // Say what went wrong (size, length, type, session, storage), not only "try again".
      toast.error(e instanceof StatusMediaError ? e.message : t("Could not post your status. Check your connection and try again."));
    }
    setPosting(false);
  };

  const remove = async (id: string) => {
    const before = mine;
    setMine(prev => prev.filter(s => s.id !== id));
    try {
      const res = await fetch(`/api/chat/stories?id=${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error();
      void archive.forget(id); // design 154: a deleted story leaves the archive too
    } catch {
      setMine(before);
      toast.error(t("Could not delete the status"));
    }
  };

  // Group other people's statuses by author, newest first.
  const byAuthor = others.reduce<Record<string, Story[]>>((acc, s) => {
    const k = s.authorAddress.toLowerCase();
    (acc[k] ||= []).push(s);
    return acc;
  }, {});
  // Design 156: people whose stories you muted move from Recent to Muted, at the end (synced only
  // between your own devices). They open the same way, and their viewer unmutes them.
  const { muted: mutedAuthors, setMuted } = useStoryMutes(myAddress);
  const groups = splitByStoryMute(Object.entries(byAuthor), mutedAuthors, ([author]) => author);
  // Design 158: replies to your stories, from the chats on this device, while your Status is open.
  const storyReplies = useStoryReplies(myAddress, mine, viewingMine);
  const authorRow = ([author, list]: [string, Story[]], dim: boolean) => (
    <li key={author}>
      <button
        type="button"
        onClick={() => setViewing(author)}
        className="w-full flex items-start gap-3 px-2 py-2.5 rounded-xl hover:bg-[#f9f3ea] text-left transition-colors"
        data-muted={dim ? '1' : undefined}
      >
        <span className={`inline-flex items-center justify-center leading-none p-[2px] ring-2 shrink-0 ${dim || list.every(st => seen.has(st.id)) ? 'ring-[#d3d4ce]' : 'ring-[#141900]'}`} style={{ borderRadius: '14.5px' }}>
          <PeerAvatar address={author} name={nameOf(author)} size={42} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`flex items-center gap-1 min-w-0 text-[15.5px] font-medium ${dim ? 'text-[#626554]' : 'text-[#141900]'}`}><span className="truncate">{nameOf(author)}</span><GoldTickFor address={author} size={15} /></span>
            <span className="text-[12.5px] text-[#626554] shrink-0">{ago(list[0].createdAt)}</span>
          </span>
          <span className="block text-[14px] text-[#4b4f3b] mt-0.5 line-clamp-2">
            {list[0].mediaType === 'text' ? list[0].contentUrl : list[0].mediaType === 'video' ? t("Video") : t("Photo")}
          </span>
          {list.length > 1 && <span className="block text-[12.5px] text-[#626554] mt-0.5">{t("and {value} more", { value: list.length - 1 })}</span>}
        </span>
      </button>
    </li>
  );

  return (
    <div className="flex-1 overflow-y-auto flex flex-col bg-transparent">
      <div className="px-2 pt-3">
        <div className="flex items-center gap-3 px-2 py-2 rounded-xl">
          <span className="relative">
            <PeerAvatar address={myAddress} name={myName} size={48} />
            <button
              type="button"
              onClick={() => setComposer(true)}
              aria-label={t("New status")}
              className="icon-btn absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#141900] lg-ink text-white ring-2 ring-white flex items-center justify-center"
            >
              {G.plus}
            </button>
          </span>
          <button type="button" onClick={() => (mine.length ? setViewingMine(true) : setComposer(true))} className="flex-1 min-w-0 text-left">
            <span className="flex items-center gap-1 text-[15.5px] font-medium text-[#141900]">{t("My status")}<GoldTickFor address={myAddress} size={15} /></span>
            <span className="block text-[13.5px] text-[#626554]">
              {mine.length === 0 ? t("Share a text, photo or short video for 24 hours") : (mine.length === 1 ? t("1 active status") : t("{count} active statuses", { count: mine.length }))}
            </span>
          </button>
        </div>
        {mine.length > 0 && (
          <ul className="pl-[68px] pr-2 pb-1">
            {mine.map(s => (
              <li key={s.id} className="flex items-start gap-2 py-2 border-t border-[#e8e8e6] first:border-t-0">
                <span className="flex-1 min-w-0">
                  <StatusBody story={s} compact />
                  <span className="block text-[12.5px] text-[#626554] mt-0.5">
                    {ago(s.createdAt)} · {s.audienceSize ? t(s.audienceSize === 1 ? '{count} contact' : '{count} contacts', { count: s.audienceSize }) : t("All my contacts")}
                    {typeof s.viewCount === 'number' && (
                      <button type="button" onClick={() => setViewingMine(true)} className="ml-1 font-medium text-[#4b4f3b] underline-offset-2 hover:underline">
                        · {t("{n} views", { n: s.viewCount })}
                      </button>
                    )}
                  </span>
                </span>
                <IconButton label={t("Delete status")} onClick={() => remove(s.id)} className="text-[#626554] hover:text-[#C0362C]">
                  {G.trash}
                </IconButton>
              </li>
            ))}
          </ul>
        )}
        {/* Design 154: Archived stories, under My status. */}
        <button
          type="button"
          onClick={() => setArchiveOpen(true)}
          data-testid="story-archive-row"
          className="w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left"
          style={{ minHeight: 56 }}
        >
          <span className="w-12 h-12 shrink-0 rounded-[14px] lg-tile flex items-center justify-center" style={{ color: 'var(--ld-text-2)' }} aria-hidden="true">
            <LdIcon name="clock" size={20} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block ld-body" style={{ fontWeight: 500 }}>{t('Archived stories')}</span>
            <span className="block ld-small">
              {[
                archiveOn ? (archivedCount ? '' : t('On: none has expired yet')) : t('Off: no new copies are kept'),
                archivedCount ? (archivedCount === 1 ? t('1 story') : t('{count} stories', { count: archivedCount })) : '',
              ].filter(Boolean).join(' · ')}
            </span>
          </span>
          <LdIcon name="chevron" size={18} color="var(--ld-text-3)" />
        </button>
      </div>

      {(loading || groups.shown.length > 0 || groups.muted.length === 0) && <SectionLabel>{t("Recent")}</SectionLabel>}
      {loading ? (
        <p className="px-4 py-6 text-[14px] text-[#626554]">{t("Loading")}</p>
      ) : Object.keys(byAuthor).length === 0 ? (
        <EmptyState
          icon={G.ring}
          title={t("No updates yet")}
          text={t("When people who saved you as a contact share a status, it shows up here for 24 hours.")}
        />
      ) : (
        <>
          {groups.shown.length > 0 && <ul className="px-2">{groups.shown.map((g) => authorRow(g, false))}</ul>}
          {groups.muted.length > 0 && (
            <section aria-labelledby="stories-muted-title" data-testid="stories-muted">
              <SectionLabel><span id="stories-muted-title">{t("Muted stories")}</span></SectionLabel>
              <ul className="px-2">{groups.muted.map((g) => authorRow(g, true))}</ul>
            </section>
          )}
        </>
      )}

      {viewing && (byAuthor[viewing] || []).length > 0 && (
        <StoryViewer
          // Oldest first, as in Signal: the newest plays last.
          stories={[...(byAuthor[viewing] || [])].reverse()}
          authorName={nameOf(viewing)}
          isMine={false}
          sendViewReceipts={sendViewReceipts}
          onClose={() => setViewing(null)}
          onReply={(story) => (onReplyToStory ? onReplyToStory(viewing, story) : onOpenChat(viewing))}
          onSeen={markSeen}
          muted={mutedAuthors.has(viewing)}
          onToggleMute={(on) => setMuted(viewing, on)}
          onReport={(story) => { setViewing(null); setReporting(story); }}
        />
      )}
      <StoryReport story={reporting} authorName={reporting ? nameOf(reporting.authorAddress) : ''} onClose={() => setReporting(null)} />
      <StoryArchiveSheet
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        entries={archive.entries}
        enabled={archiveOn}
        onToggle={(next) => { void updateSetting('story_archive', next); }}
        onForget={(id) => { void archive.forget(id); }}
        onClearAll={() => { void archive.clearAll(); }}
        saveFailed={archive.saveFailed}
      />
      {viewingMine && mine.length > 0 && (
        <StoryViewer
          stories={[...mine].reverse()}
          authorName={myName}
          isMine
          sendViewReceipts={sendViewReceipts}
          onClose={() => { setViewingMine(false); load(); }}
          onDelete={(id) => void remove(id)}
          replies={storyReplies}
          replyName={nameOf}
          onOpenReply={onOpenChat}
        />
      )}

      <Sheet
        open={composer}
        onClose={step === 'audience' ? () => setStep('compose') : resetComposer}
        title={step === 'audience' ? t("Who sees your story") : t("New story")}
        subtitle={step === 'audience' ? undefined : t("Visible for 24 hours")}
        footer={step === 'audience' ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <PrimaryButton onClick={() => setStep('compose')} disabled={picked !== null && picked.size === 0}>{t("Done")}</PrimaryButton>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <SecondaryButton onClick={resetComposer}>{t("Cancel")}</SecondaryButton>
            <PrimaryButton onClick={post} disabled={!canPost || posting}>{posting ? t("Posting") : t("Post for 24 hours")}</PrimaryButton>
          </div>
        )}
      >
        <div className="px-5 pb-4">
          {step === 'audience' ? (
            /* Design 149 (and 155): who sees it, and the list you choose, searchable. The API takes
               everyone or a list; "except…", replies and screenshot alerts do not exist, so they are not shown. */
            <div className="flex flex-col gap-2" data-testid="story-audience">
              <LdRadioGroup
                label={t("Who can see it")}
                value={picked === null ? 'all' : 'some'}
                onChange={(v) => { if (v === 'all') setPicked(null); else if (contacts.length > 0) setPicked(prev => prev ?? new Set()); }}
                options={[
                  { value: 'all', label: t("My contacts"), hint: t("Everyone who saved you as a contact") },
                  { value: 'some', label: t("Only share with…"), hint: picked !== null ? t("{count} chosen", { count: picked.size }) : contacts.length === 0 ? t("You have no contacts yet") : t("A list you choose") },
                ]}
              />
              {picked !== null && (
                <>
                  <SearchField value={audienceQuery} onChange={setAudienceQuery} placeholder={t("Search contacts")} />
                  <ul className="ld-card max-h-56 overflow-y-auto list-none m-0 p-0" aria-label={t("Only share with…")}>
                    {contacts
                      .filter(c => { const q = audienceQuery.trim().toLowerCase(); return !q || nameOf(c.peerAddress).toLowerCase().includes(q) || c.peerAddress.toLowerCase().includes(q); })
                      .map(c => {
                        const a = c.peerAddress.toLowerCase();
                        const on = picked.has(a);
                        return (
                          <li key={a}>
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={on}
                              className="ld-row"
                              onClick={() => setPicked(prev => { const n = new Set(prev || []); if (on) n.delete(a); else n.add(a); return n; })}
                            >
                              <span className="ld-row__icon"><PeerAvatar address={c.peerAddress} name={nameOf(c.peerAddress)} size={36} /></span>
                              <span className="ld-row__text"><span className="ld-body flex items-center gap-1 min-w-0" style={{ fontWeight: 500 }}><span className="truncate">{nameOf(c.peerAddress)}</span><GoldTickFor address={c.peerAddress} size={14} /></span></span>
                              <span className="ld-radio" data-checked={on} aria-hidden="true" />
                            </button>
                          </li>
                        );
                      })}
                  </ul>
                </>
              )}
              <p className="ld-small">{t("Only people who saved you as a contact can ever see your status.")}</p>
            </div>
          ) : (<>
          {/* Designs 148 and 152: the kind of story, one segmented control. */}
          <div className="mb-3">
            <LdSegmented
              label={t("Status type")}
              value={mode}
              onChange={(id) => { setMode(id); setFile(null); setPreview(null); }}
              options={[{ value: 'text', label: t("Text") }, { value: 'image', label: t("Photo") }, { value: 'video', label: t("Video") }]}
            />
          </div>
          {mode !== 'text' ? (
            <>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept={mode === 'image' ? 'image/jpeg,image/png,image/webp,image/gif,image/avif' : 'video/mp4,video/webm,video/quicktime'}
                onChange={e => pickFile(e.target.files?.[0])}
              />
              {preview ? (
                <div className="ld-card mb-2">
                  {mode === 'video'
                    ? <video src={preview} className="block w-full max-h-64 object-contain" controls muted playsInline />
                    : <img decoding="async" src={preview} alt={t("Selected photo")} className="block w-full max-h-64 object-contain" />}
                </div>
              ) : null}
              <button type="button" onClick={() => fileRef.current?.click()} className="ld-btn ld-btn--secondary w-full" style={{ minHeight: 44 }}>
                {file ? t("Choose another") : mode === 'image' ? t("Choose a photo") : t("Choose a video (up to {STATUS_VIDEO_MAX_SECONDS} s)", { STATUS_VIDEO_MAX_SECONDS })}
              </button>
              <p className="ld-small !mt-1">{t("Up to 20 MB.")}</p>
              {/* Design 152: where the photo goes and for how long (app/api/chat/stories/media: 24 h, then 404). */}
              <p className="ld-note mt-3" data-testid="story-media-note">
                <span className="mt-[2px] shrink-0" aria-hidden="true">{G.info}</span>
                <span>{mode === 'video'
                  ? t("The video is stored on our server, encrypted at rest, and stops being available after 24 hours.")
                  : t("The photo is stored on our server, encrypted at rest, and stops being available after 24 hours.")}</span>
              </p>
            </>
          ) : (<>
          <textarea
            autoFocus
            value={draft}
            onChange={e => setDraft(e.target.value.slice(0, MAX))}
            placeholder={t("What would you like to share?")}
            aria-label={t("What would you like to share?")}
            rows={5}
            className="ld-body w-full resize-none outline-none rounded-[10px] border p-3 bg-[var(--ld-surface)] border-[var(--ld-control-line)] placeholder:text-[var(--ld-text-3)] focus:border-[var(--ld-ink)]"
          />
          <p className="ld-small text-right tabular-nums !mt-1">{draft.length} / {MAX}</p>
          </>)}

          {/* Design 148: who will see it, one row that opens 149. */}
          <div className="ld-card mt-4">
            <button type="button" className="ld-row" onClick={() => setStep('audience')} data-testid="story-audience-row">
              <span className="ld-row__text">
                <span className="ld-label block">{t("Who can see it")}</span>
                <span className="ld-body block truncate" style={{ fontWeight: 500 }}>
                  {picked === null ? t("My contacts") : t("{count} chosen", { count: picked.size })}
                </span>
              </span>
              <span style={{ color: 'var(--ld-text-3)' }}>{G.chev}</span>
            </button>
          </div>

          <p className="ld-note mt-3">
            {t("{0}Status is stored on our server and is not end-to-end encrypted. Photos and videos are encrypted at rest, but the server holds their key.", { 0: <span className="mt-[2px] shrink-0" aria-hidden="true">{G.info}</span> })}</p>
          </>)}
        </div>
      </Sheet>
    </div>
  );
};
