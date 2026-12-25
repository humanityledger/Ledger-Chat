'use client';
/**
 * Design 040 (22 Dec 2026): the stories row above the chat list, on the board structure
 * (HistoriasLista): a card titled Stories, "Your story" first and then one entry per person with
 * an active story, and the note that says where stories live.
 *
 *   StoriesRowView  the markup, pure (the chat list harness mounts it with fixtures)
 *   StoriesRow      what LedgerChatV2 mounts: reads GET /api/chat/stories (the same request as the
 *                   Stories tab, with the session cookie) and opens a person's stories in the same
 *                   viewer as the Stories tab (StoryViewer)
 *
 * What the code does, and so what the row says:
 *   - Stories are stored on our server and are not end-to-end encrypted (app/api/chat/stories);
 *     they last 24 hours (lib/chat/story-expiry.ts). The note says exactly that.
 *   - You see your own stories and those of people who saved you as a contact. Nobody else's.
 *   - A person whose stories you have not opened on this device has a solid ink ring; once seen,
 *     a light one. The state is also in words for screen readers. Seen is the Stories tab's list.
 *   - "Your story" starts a new story (in the Stories tab) when you have none, and opens the
 *     Stories tab, with your stories, their views and Delete, when you have some.
 *   - No row at all while it loads, offline, signed out, or with no story to show: the list starts
 *     with the chats, as before.
 *
 * Design 156 (23 Dec 2026): people whose stories you muted (useStoryMutes, synced only between your
 * own devices) are left out of the row; with nobody else, there is no row. A viewer opened from the
 * row stays open after you mute that person, until you close it.
 *
 * Not from the board: "Who sees yours". There is no standing audience setting; who sees a story is
 * picked for each story in the composer (design 149), so the link would lead nowhere new.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import { useT } from '@/lib/i18n/client';
import { PeerAvatar } from '@/components/chat/ui/kit';
import { StoryViewer, type ViewerStory } from '@/components/chat/status/StoryViewer';
import { StoryReport } from '@/components/chat/status/StoryReport';
import { prefetchVerifiedNames, useVerifiedNamesVersion } from '@/lib/personhood/verified-names';
import { addSeenStory, buildStoryStrip, readSeenStories, showStoryStrip, type StripAuthor, type StripStory } from '@/lib/chat/story-strip';
import { splitByStoryMute } from '@/lib/chat/story-mute';
import { useStoryMutes } from '@/components/chat/status/useStoryMutes';

const ITEM_W = 68;

function Ring({ kind, children }: { kind: 'unseen' | 'seen' | 'add'; children: React.ReactNode }) {
  return (
    <span
      className="relative flex items-center justify-center shrink-0"
      data-ring={kind}
      style={{
        width: 64,
        height: 64,
        boxSizing: 'border-box',
        borderRadius: 20,
        border: kind === 'unseen' ? '2px solid var(--ld-ink)' : kind === 'add' ? '2px dashed var(--ld-text-3)' : '2px solid var(--ld-line)',
      }}
    >
      {children}
    </span>
  );
}

export function StoriesRowView({ me, myName, mineCount, authors, nameOf, onOpenMine, onOpenAuthor }: {
  me: string;
  myName: string;
  mineCount: number;
  authors: StripAuthor[];
  nameOf: (address: string) => string;
  onOpenMine: () => void;
  onOpenAuthor: (address: string) => void;
}) {
  const tr = useT();
  const mineState = mineCount === 0 ? tr("New story") : mineCount === 1 ? tr("1 active status") : tr("{count} active statuses", { count: mineCount });
  return (
    <section className="px-4 md:px-3 pt-3" aria-labelledby="stories-row-title" data-testid="stories-row">
      <div className="ld-card" style={{ padding: '12px 8px' }}>
        <h2 id="stories-row-title" className="ld-body px-2 pb-2" style={{ fontWeight: 600, color: 'var(--ld-ink)' }}>{tr("Stories")}</h2>
        <ul className="flex gap-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          <li className="shrink-0">
            <button
              type="button"
              onClick={onOpenMine}
              aria-label={`${tr("Your story")}, ${mineState}`}
              data-testid="stories-row-mine"
              className="flex flex-col items-center gap-1.5 min-h-[44px]"
              style={{ width: ITEM_W }}
            >
              <Ring kind={mineCount === 0 ? 'add' : 'seen'}>
                <PeerAvatar address={me} name={myName} size={56} />
                {mineCount === 0 && (
                  <span
                    className="absolute flex items-center justify-center"
                    style={{ right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, background: 'var(--ld-ink)', color: 'var(--ld-surface)', border: '2px solid var(--ld-surface)' }}
                    aria-hidden="true"
                  >
                    <Plus size={12} strokeWidth={3} />
                  </span>
                )}
              </Ring>
              <span className="ld-small block truncate" style={{ maxWidth: ITEM_W, color: 'var(--ld-ink)' }}>{tr("Your story")}</span>
            </button>
          </li>
          {authors.map((a) => {
            const name = nameOf(a.address);
            return (
              <li key={a.address} className="shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAuthor(a.address)}
                  aria-label={a.unseen ? tr("{name}: story not seen yet", { name }) : tr("{name}: story seen", { name })}
                  data-testid="stories-row-author"
                  data-unseen={a.unseen ? '1' : '0'}
                  className="flex flex-col items-center gap-1.5 min-h-[44px]"
                  style={{ width: ITEM_W }}
                >
                  <Ring kind={a.unseen ? 'unseen' : 'seen'}>
                    <PeerAvatar address={a.address} name={name} size={56} />
                  </Ring>
                  <span className="ld-small block truncate" style={{ maxWidth: ITEM_W, color: a.unseen ? 'var(--ld-ink)' : 'var(--ld-text-3)' }}>{name}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="ld-note mx-1 mt-2" data-testid="stories-row-note">
          <span style={{ flex: 'none', marginTop: 2 }}><Lock size={16} aria-hidden="true" /></span>
          <span>{tr("Stories are stored on our server and are not end-to-end encrypted. They disappear after 24 hours.")}</span>
        </p>
      </div>
    </section>
  );
}

export function StoriesRow({ me, myName, nameOf, sendViewReceipts, onReply, onOpenStories, onNewStory }: {
  me: string;
  myName: string;
  nameOf: (address: string) => string;
  /** Off when read receipts are off: opening a story records no view (as in the Stories tab). */
  sendViewReceipts: boolean;
  /** Reply from the viewer: the private chat with that person. */
  onReply: (address: string) => void;
  onOpenStories: () => void;
  onNewStory: () => void;
}) {
  const [stories, setStories] = useState<StripStory[] | null>(null);
  const [seen, setSeen] = useState<Set<string>>(() => (typeof window === 'undefined' || !me ? new Set() : readSeenStories(me)));
  const [viewing, setViewing] = useState<string | null>(null);
  const [reporting, setReporting] = useState<ViewerStory | null>(null);

  useEffect(() => {
    if (!me) return;
    setSeen(readSeenStories(me));
    let live = true;
    fetch('/api/chat/stories', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d && Array.isArray(d.stories)) setStories(d.stories as StripStory[]); })
      .catch(() => { /* offline or signed out: no row */ });
    return () => { live = false; };
  }, [me]);

  const strip = useMemo(() => buildStoryStrip(stories, me, seen), [stories, me, seen]);
  // Design 156: muted people leave the row; the open viewer still finds them in `strip`.
  const { muted, setMuted } = useStoryMutes(me);
  const shown = useMemo(() => ({ mine: strip.mine, authors: splitByStoryMute(strip.authors, muted, (a) => a.address).shown }), [strip, muted]);
  // Verified people show the name of their document, as in the Stories tab. The authors are people
  // who saved you as a contact, so they may not be in your own contacts yet.
  useVerifiedNamesVersion();
  const authorKey = strip.authors.map((a) => a.address).join(',');
  useEffect(() => { if (authorKey) prefetchVerifiedNames(authorKey.split(',')); }, [authorKey]);
  const markSeen = useCallback((id: string) => setSeen((prev) => addSeenStory(me, prev, id)), [me]);

  const open = viewing ? strip.authors.find((a) => a.address === viewing) : undefined;
  if (!me || !stories || (!showStoryStrip(shown) && !open)) return null;
  return (
    <>
      {showStoryStrip(shown) && (
        <StoriesRowView
          me={me}
          myName={myName}
          mineCount={shown.mine.length}
          authors={shown.authors}
          nameOf={nameOf}
          onOpenMine={shown.mine.length ? onOpenStories : onNewStory}
          onOpenAuthor={setViewing}
        />
      )}
      {open && (
        <StoryViewer
          // Oldest first, as in the Stories tab: the newest plays last.
          stories={[...open.stories].reverse()}
          authorName={nameOf(open.address)}
          isMine={false}
          sendViewReceipts={sendViewReceipts}
          onClose={() => setViewing(null)}
          onReply={() => { const to = open.address; setViewing(null); onReply(to); }}
          onSeen={markSeen}
          muted={muted.has(open.address)}
          onToggleMute={(on) => setMuted(open.address, on)}
          onReport={(story) => { setViewing(null); setReporting(story); }}
        />
      )}
      <StoryReport story={reporting} authorName={reporting ? nameOf(reporting.authorAddress) : ''} onClose={() => setReporting(null)} />
    </>
  );
}
