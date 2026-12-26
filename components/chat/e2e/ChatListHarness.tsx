'use client';
/**
 * Test-only: the Chats list and a conversation, mounted from the same pure pieces that
 * LedgerChatV2 draws (ChatListRow, ChatListChrome, ChatListHeader, ConversationHeader,
 * MessageBubble), with fixtures and no network, wallet or XMTP client. It exists because
 * LedgerChatV2 (11k lines) cannot be mounted alone and `next dev` of the whole app runs out of
 * memory in an 8 GB sandbox, so the design pass (040–103) had nothing to compare against.
 *
 * Reachable only in builds with NEXT_PUBLIC_E2E_HARNESS=1:
 *   /chat?e2e=chatlist                 the list, with the filters working
 *   /chat?e2e=chatlist&state=empty     no conversation yet
 *   /chat?e2e=chatlist&state=loading   the message client is still opening
 *   /chat?e2e=chatlist&state=archived  the archived chats (044): Back, title, count and the note
 *   /chat?e2e=chatlist&state=contacts  the Contacts tab (188): how many, verified people, the rest
 *   /chat?e2e=chatlist&q=planos        the search on this device with results (045)
 *   /chat?e2e=chatlist&q=presupuesto%20obra  the search with no result (046)
 *   /chat?e2e=chatlist&state=scan      «Scan a code» open over the list (049); with no camera it shows its error state
 *   /chat?e2e=chatlist&state=stories   the stories row above the list (040): yours, unseen, seen
 *   /chat?e2e=chatlist&state=in-common  communities in common with someone who asked to talk to you (196)
 *   /chat?e2e=chatlist&state=select    two chats selected (056): Stop selecting, how many, the bar
 *   /chat?e2e=chatlist&state=folders  the folder chips and the Folders sheet (052)
 *   /chat?e2e=chatlist&state=folder-edit  editing a folder: its name and its chats (052)
 *   /chat?e2e=chatlist&state=first-sync   a new device opening its chats, in the wide content column (030);
 *                                         &state=first-sync-partial when some could not be opened yet
 *   /chat?e2e=conversation             a conversation with every message kind (and, from 1400 px,
 *                                      the details column, design 061)
 *   /chat?e2e=conversation&theme=<id>  the same under a chat theme (lib/chat/themes.ts); a dark one
 *                                      also darkens the bar (design 230, chromeTone)
 *   /chat?e2e=conversation&sheet=<n>   with a sheet open over it (ChatSheetsHarness: burn, safety,
 *                                      saved, schedule, search, notes, contact, …, article,
 *                                      article-editor, story)
 * scripts/ui/screenshots.mjs captures them at 390×844, 412×915 and 1440×900, light and dark.
 */
import React, { useMemo, useState } from 'react';
// The bubble styles (.bs-*): LedgerChatV2 imports them, and the harness does not mount it.
import '@/app/ledger-chat-settings.css';
import { MediaViewer } from '@/components/chat/MediaViewer';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { StoryReplyBanner } from '@/components/chat/status/StoryQuote';
import SwipeableConversationRow from '@/components/chat/SwipeableConversationRow';
import { canvasStyle, canvasTone, chatThemeStyle } from '@/components/chat/ThemePickerSheet';
import { DEFAULT_CHAT_THEME_ID, chromeTone, findChatTheme, isChatThemeId } from '@/lib/chat/themes';
import { ChatListRow, formatRowTime } from '@/components/chat/list/ChatListRow';
import { ChatListFilterEmpty, ChatListFilters, ChatListInboxEmpty, ChatListLoading, ChatListSection, type ListFilter } from '@/components/chat/list/ChatListChrome';
import { ChatFolderEditor, ChatFoldersSheet } from '@/components/chat/list/ChatFolders';
import { ScanCodeSheet } from '@/components/scan/ScanCodeSheet';
import { CommunitiesInCommonList, InCommonRow } from '@/components/chat/CommunitiesInCommon';
import { LdCard } from '@/components/ledger-ds';
import { folderIdOfFilter, inFolder, type ChatFolder } from '@/lib/chat/chat-folders';
import { ArchivedHeader, ArchivedNote } from '@/components/chat/list/ArchivedChats';
import { ContactsList } from '@/components/chat/list/ContactsList';
import { ChatListDesktopTitle, ChatListMobileBar, ChatListSearch } from '@/components/chat/list/ChatListHeader';
import { ChatPickPane } from '@/components/chat/list/ChatPickPane';
import type { DeviceSetup } from '@/lib/sync/device-setup';
import { LocalSearchResults } from '@/components/chat/list/LocalSearchResults';
import { localSearch, type SearchKind } from '@/lib/chat/local-search';
import { formatBytes } from '@/lib/chat/large-file';
import { StoriesRowView } from '@/components/chat/list/StoriesRow';
import { ChatSelectionActions, ChatSelectionHeader } from '@/components/chat/list/ChatSelection';
import { liveSelection, planSelection, toggleChatSelection } from '@/lib/chat/list-selection';
import { buildStoryStrip } from '@/lib/chat/story-strip';
import { ChatDetailsPanel } from '@/components/chat/ChatDetailsPanel';
import { ConversationHeader } from '@/components/chat/conversation/ConversationHeader';
import { DeviceChangeLine } from '@/components/chat/conversation/DeviceChangeLine';
import { NewDeviceNoticeSheet } from '@/components/link/NewDeviceNotice';
import { isDeviceNotice, withDeviceNotices } from '@/lib/chat/device-change';
import type { Status as SamePersonStatus } from '@/lib/same-person/core';
import { CheckPersonSheet, MyNewDeviceSheet } from '@/components/chat/same-person/SamePersonSheets';
import { PassportLink } from '@/components/link/PassportLink';
import { LdSheet } from '@/components/ledger-ds';
import { PeerTypingBubble } from '@/components/chat/PresenceLine';
import { useMoneyInApp } from '@/components/edition/useMoneyInApp';
import { useT } from '@/lib/i18n/client';
import { ChatSheetsHarness, isHarnessSheet } from './ChatSheetsHarness';
import { NewChatSheet } from '@/components/chat/list/NewChatSheet';
import { FIXTURE_CHATS, FIXTURE_CONTACTS, FIXTURE_SEARCH_CHATS, FIXTURE_SEARCH_ITEMS, FIXTURE_MEDIA_MESSAGES, FIXTURE_MESSAGES, FIXTURE_PEER, FIXTURE_SEEN_STORIES, FIXTURE_STORIES, FIXTURE_STORY_MESSAGES, HARNESS_INBOX_ME, HARNESS_ME, fixtureDeviceChange, fixtureVerifiedName, type FixtureChat } from './chatFixtures';

const param = (k: string) => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : null);

/** Design 052: two folders, as LedgerChatV2 reads them from the sync store. */
/** &state=first-sync | first-sync-partial (030): the device-setup state of a new installation. */
const harnessFirstSync = (): DeviceSetup | undefined => {
  const st = param('state');
  if (st === 'first-sync') return { phase: 'opening', total: 26, opened: 0, at: 1, history: false };
  if (st === 'first-sync-partial') return { phase: 'partial', total: 26, opened: 18, at: 1, history: false };
  return undefined;
};

const HARNESS_FOLDERS: ChatFolder[] = [
  { id: 'harnesswork1', name: 'Work', peers: ['0x1111111111111111111111111111111111111111', '0x2222222222222222222222222222222222222222'] },
  { id: 'harnessfam01', name: 'Family', peers: ['group-harness-family'] },
];

function passes(c: FixtureChat, f: ListFilter) {
  const folderId = folderIdOfFilter(f);
  if (folderId) return inFolder(HARNESS_FOLDERS.find(x => x.id === folderId), c.peerAddress);
  if (f === 'unread') return c.unread > 0;
  if (f === 'groups') return c.kind !== 'dm';
  if (f === 'payments') return /payment/i.test(c.preview || '');
  return true;
}

/** Design 040: the stories row from fixtures (the app's StoriesRow reads /api/chat/stories). */
function HarnessStories() {
  const strip = useMemo(() => buildStoryStrip(
    FIXTURE_STORIES.map(s => ({ ...s, createdAt: Date.now() - s.minutesAgo * 60_000 })),
    HARNESS_ME,
    new Set(FIXTURE_SEEN_STORIES),
  ), []);
  const nameOf = (a: string) => FIXTURE_CHATS.find(c => c.peerAddress.toLowerCase() === a)?.displayLabel || a;
  return <StoriesRowView me={HARNESS_ME} myName="Harness" mineCount={0} authors={strip.authors} nameOf={nameOf} onOpenMine={() => undefined} onOpenAuthor={() => undefined} />;
}

/** &state=in-common (196): the row of a contact request and the list it opens, from fixtures. */
const HARNESS_IN_COMMON = [
  { id: 'harness-c1', name: 'Builders Madrid', membersCount: 1284 },
  { id: 'harness-c2', name: 'Lectores de Vallecas', membersCount: 86 },
];
function HarnessInCommon() {
  const t = useT();
  return (
    <LdSheet open title={t('In common')} onClose={() => undefined}>
      <div className="flex flex-col gap-3" data-harness-ready="in-common">
        <p className="ld-meta">{t('With {name}', { name: 'Óscar Méndez' })}</p>
        <LdCard><InCommonRow state={{ status: 'ready', list: HARNESS_IN_COMMON }} onOpen={() => undefined} /></LdCard>
        <CommunitiesInCommonList list={HARNESS_IN_COMMON} />
      </div>
    </LdSheet>
  );
}

/** &state=select (056): two chats marked, one of them with an unread message. */
const HARNESS_SELECTED = ['0x2222222222222222222222222222222222222222', '0x3333333333333333333333333333333333333333'];

function ChatList({ empty, loading, archived = false, stories = false, select = false, activePeer, onOpen }: { empty: boolean; loading?: boolean; archived?: boolean; stories?: boolean; select?: boolean; activePeer: string | null; onOpen: (p: string) => void }) {
  const [filter, setFilter] = useState<ListFilter>('all');
  // &q=…: the search on this device (045, 046), as LedgerChatV2 draws it while the field has text.
  const [query, setQuery] = useState(() => param('q') ?? '');
  const [kind, setKind] = useState<SearchKind>('all');
  const [selection, setSelection] = useState<Set<string> | null>(() => (select ? new Set(HARNESS_SELECTED) : null));
  // &state=folders | folder-edit (052): the folder chips, with the sheet or the editor open.
  const folderState = param('state') === 'folders' || param('state') === 'folder-edit';
  const [foldersOpen, setFoldersOpen] = useState(param('state') === 'folders');
  const [folderEdit, setFolderEdit] = useState<string | null>(param('state') === 'folder-edit' ? HARNESS_FOLDERS[0].id : null);
  // &state=archived: the chats that are not pinned stand in for the archived ones.
  const chats = empty ? [] : archived ? FIXTURE_CHATS.filter(c => !c.pinned) : FIXTURE_CHATS;
  const list = useMemo(
    () => chats
      .filter(c => passes(c, filter))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
    [chats, filter],
  );
  return (
    <div className="flex w-full min-[900px]:w-96 flex-col border-r border-black/[0.06] bg-transparent shrink-0 h-full overflow-hidden" data-hl-list-col="" data-harness="chatlist">
      <div className="lg-bar relative z-20 px-4 py-3 md:px-5 md:pt-5 md:pb-3 flex flex-col gap-3 md:gap-4" style={{ paddingTop: 'max(12px, env(safe-area-inset-top, 12px))' }}>
        {selection ? (
          <ChatSelectionHeader count={liveSelection(selection, k => chats.some(c => c.peerAddress.toLowerCase() === k)).length} onClose={() => setSelection(null)} />
        ) : (<>
        <ChatListDesktopTitle title="Chats" showActions pendingRequestCount={3} onRequests={() => undefined} onNewChat={() => document.getElementById('ledger-new-chat-input')?.focus()} />
        <ChatListMobileBar
          avatar={<UserAvatar address={HARNESS_ME} isMe size={36} />}
          name="Harness"
          verified={false}
          subtitle="0x0000…00e2"
          pendingRequestCount={3}
          moreOpen={false}
          menu={null}
          onProfile={() => undefined}
          onRequests={() => undefined}
          onToggleMore={() => undefined}
        />
        <ChatListSearch value={query} onChange={setQuery} onEnter={() => undefined} />
        {chats.length > 0 && !query.trim() && <ChatListFilters value={filter} onChange={setFilter} unreadChats={chats.filter(c => c.unread > 0).length} folders={folderState ? HARNESS_FOLDERS : undefined} onFolders={folderState ? () => setFoldersOpen(true) : undefined} />}
        </>)}
      </div>
      <div className="flex-1 overflow-y-auto flex flex-col bg-transparent">
        {archived && <ArchivedHeader count={chats.length} onBack={() => undefined} />}
        {stories && filter === 'all' && !query.trim() && <HarnessStories />}
        {chats.length > 0 && query.trim() ? (
          <LocalSearchResults
            query={query}
            result={localSearch(FIXTURE_SEARCH_CHATS, FIXTURE_SEARCH_ITEMS, query)}
            kind={kind}
            onKind={setKind}
            onOpenChat={(id) => onOpen(id)}
            onOpenMessage={(id) => onOpen(id)}
            onSearchFirstWord={setQuery}
            onFindUsername={() => undefined}
            avatar={(id) => <UserAvatar address={id} size={40} />}
            timeOf={(ms) => formatRowTime(ms)}
            bytesOf={formatBytes}
          />
        ) : chats.length === 0 && loading ? <ChatListLoading /> : chats.length === 0 ? (
          <ChatListInboxEmpty onSearch={() => document.getElementById('ledger-new-chat-input')?.focus()} onShowCode={() => undefined} />
        ) : list.length === 0 ? <ChatListFilterEmpty filter={filter} /> : (() => {
          // Inside the same swipe wrapper as the app (it draws the dividers and the swipe actions, 043).
          const renderRow = (c: FixtureChat) => (
            <SwipeableConversationRow key={c.peerAddress} peerAddress={c.peerAddress} displayName={c.displayLabel} isPinned={c.pinned} isMuted={c.muted} isArchived={archived}
              onArchive={() => undefined} onPin={() => undefined} onMute={() => undefined} onMarkAsRead={() => undefined} onDelete={() => undefined} disabled={!!selection}>
            <ChatListRow
              peerAddress={c.peerAddress}
              displayLabel={c.displayLabel}
              verified={c.verified}
              isMuted={c.muted}
              isPinned={c.pinned}
              isActive={activePeer === c.peerAddress}
              online={activePeer === c.peerAddress}
              timeLabel={c.minutesAgo === null ? null : formatRowTime(Date.now() - c.minutesAgo * 60_000)}
              preview={c.preview}
              isDm={c.kind === 'dm'}
              lastMine={c.lastMine ? { status: c.lastMine } : null}
              readReceipts
              unreadCount={c.unread}
              avatar={<UserAvatar address={c.peerAddress} size={48} />}
              selected={selection ? selection.has(c.peerAddress.toLowerCase()) : undefined}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => (selection ? setSelection(prev => toggleChatSelection(prev, c.peerAddress)) : onOpen(c.peerAddress))}
            />
            </SwipeableConversationRow>
          );
          const pinned = list.filter(c => c.pinned);
          const others = list.filter(c => !c.pinned);
          return (
            <>
              {pinned.length > 0 && <ChatListSection label="Pinned" count={pinned.length}>{pinned.map(renderRow)}</ChatListSection>}
              {others.length > 0 && <ChatListSection label={pinned.length > 0 ? 'Chats' : null}>{others.map(renderRow)}</ChatListSection>}
            </>
          );
        })()}
        {archived && chats.length > 0 && <ArchivedNote />}
      </div>
      {selection && (
        <ChatSelectionActions
          plan={planSelection(liveSelection(selection, k => chats.some(c => c.peerAddress.toLowerCase() === k)), {
            muted: new Set(chats.filter(c => c.muted).map(c => c.peerAddress.toLowerCase())),
            unreadOf: k => chats.find(c => c.peerAddress.toLowerCase() === k)?.unread || 0,
            archivedView: archived,
          })}
          onArchive={() => setSelection(null)}
          onMute={() => setSelection(null)}
          onRead={() => setSelection(null)}
          onDelete={() => setSelection(null)}
        />
      )}
      {/* &state=scan (049): the chat's scanner, as LedgerChatV2 opens it from «Scan a code». */}
      {param('state') === 'scan' && <ScanCodeSheet onClose={() => undefined} onScan={() => undefined} />}
      {param('state') === 'in-common' && <HarnessInCommon />}
      {folderState && (
        <>
          <ChatFoldersSheet
            open={foldersOpen}
            folders={HARNESS_FOLDERS}
            countOf={f => f.peers.length}
            onClose={() => setFoldersOpen(false)}
            onOpenFolder={id => { setFilter(`folder:${id}`); setFoldersOpen(false); }}
            onEditFolder={id => { setFoldersOpen(false); setFolderEdit(id); }}
            onPayments={() => { setFilter('payments'); setFoldersOpen(false); }}
            onNewFolder={() => { setFoldersOpen(false); setFolderEdit('new'); }}
          />
          {folderEdit && (
            <ChatFolderEditor
              key={folderEdit}
              open
              folder={HARNESS_FOLDERS.find(f => f.id === folderEdit) ?? null}
              folders={HARNESS_FOLDERS}
              chats={FIXTURE_CHATS.filter(c => c.kind !== 'community').map(c => ({ peer: c.peerAddress, label: c.displayLabel, avatar: <UserAvatar address={c.peerAddress} size={40} /> }))}
              onSave={() => setFolderEdit(null)}
              onDelete={() => setFolderEdit(null)}
              onClose={() => setFolderEdit(null)}
            />
          )}
        </>
      )}
    </div>
  );
}

function fixturePerson(state: string | null): SamePersonStatus | null {
  const at = Date.now() - 3_600_000, by = ['Lucía', 'Marco P.'];
  if (state === 'same') return { state: 'same', pending: [], last: { how: 'device', at } };
  if (state === 'contacts') return { state: 'same', pending: [], last: { how: 'contacts', at, by } };
  if (state === 'passport') return { state: 'same', pending: [], last: { how: 'passport', at } };
  if (state === 'otherdoc') return { state: 'unconfirmed', pending: ['x'], otherDoc: true };
  if (state === 'waiting') return { state: 'waiting', pending: ['x'], by, until: at + 12 * 3_600_000 };
  return state === 'unconfirmed' || state === 'denied' ? { state, pending: ['x'] } : null;
}

function Conversation() {
  const money = useMoneyInApp();
  const [menuOpen, setMenuOpen] = useState(false);
  // &theme=<id>: a chat theme, as Settings › Appearance sets it; unknown ids fall back to Classic.
  const themeParam = param('theme');
  const THEME = findChatTheme(isChatThemeId(themeParam) ? themeParam : DEFAULT_CHAT_THEME_ID);
  const sheet = param('sheet');
  const tr = useT();
  // &state=typing: the other person is writing (103), in the header and at the end of the thread.
  const typing = param('state') === 'typing';
  // &state=media: the thread ends with a file sent in encrypted pieces (059).
  // &state=story: replies to stories with their quote (151), and the line over the composer.
  const storyReplies = param('state') === 'story';
  const messages = storyReplies ? FIXTURE_STORY_MESSAGES : param('state') === 'media' ? FIXTURE_MEDIA_MESSAGES : FIXTURE_MESSAGES;
  // &person=unconfirmed|waiting|denied|same: whether somebody has vouched for that device (docs/design/SAME_PERSON.md);
  // &sheet=pay opens the question before a payment and &sheet=mine the one about a device of your own.
  const person = fixturePerson(param('person'));
  // &state=devices: the other person added a device, as a line in the thread (083).
  const [deviceChanges] = useState(() => (param('state') === 'devices' || person ? [fixtureDeviceChange()] : []));
  const timeline = withDeviceNotices(messages, deviceChanges, `dm-${FIXTURE_PEER.peerAddress.toLowerCase()}`);
  // &state=viewer: the photo viewer (067) open over the thread, with a drawn placeholder (no network).
  const [viewer, setViewer] = useState<string | null>(() => (param('state') === 'viewer' ? HARNESS_PHOTO : null));
  return (
    <div className="relative flex flex-col flex-1 min-h-0 min-w-0" data-harness="conversation">
      {sheet === 'pay' && person ? <CheckPersonSheet name={FIXTURE_PEER.displayLabel} status={person} paying onConfirm={() => undefined} onCompare={() => undefined} onClose={() => undefined} /> : null}
      {sheet === 'passport' ? <LdSheet open title="" onClose={() => undefined}><PassportLink linked={param('linked') === '1'} first /></LdSheet> : null}
      {sheet === 'mine' ? <MyNewDeviceSheet at={Date.now() - 3_600_000} busy={false} onYes={() => undefined} onNo={() => undefined} onClose={() => undefined} /> : null}
      <ConversationHeader
        displayName={FIXTURE_PEER.displayLabel}
        avatar={<UserAvatar address={FIXTURE_PEER.peerAddress} size={42} />}
        verified={FIXTURE_PEER.verified}
        online
        typing={typing}
        idle=""
        disappearing={false}
        secret={false}
        tone={chromeTone(THEME)}
        verifiedE2E
        // As LedgerChatV2: none in the Android app (lib/edition/play.ts).
        pay={money ? { title: 'Private payment', onPay: () => undefined } : null}
        menuOpen={menuOpen}
        menu={null}
        onBack={() => undefined}
        onOpenContactInfo={() => undefined}
        onVerify={() => undefined}
        onVoiceCall={() => undefined}
        onVideoCall={() => undefined}
        onToggleMenu={() => setMenuOpen(v => !v)}
      />
      {/* The same container as LedgerChatV2's thread (the theme of &theme=, Classic by default; recessed glass). */}
      <div data-chat-theme={THEME.id} className="ledger-chat-container flex-1 overflow-hidden flex flex-col min-h-0 relative lg-recessed" data-wallpaper-tone={canvasTone(THEME, null)} style={{ ...chatThemeStyle(THEME), ...canvasStyle(THEME, null) }}>
      <div className="flex-1 overflow-y-auto px-3 md:px-8 py-4 flex flex-col gap-1.5" role="log" aria-label="Messages">
        {timeline.map(m => {
          if (isDeviceNotice(m)) return <DeviceChangeLine key={m.id} name={FIXTURE_PEER.displayLabel} change={m} onCompare={() => undefined} person={person} onCheck={() => undefined} />;
          const isMe = m.senderInboxId === HARNESS_INBOX_ME;
          return (
            <MessageBubble
              key={m.id}
              msg={m}
              isMe={isMe}
              showDate={false}
              dateStr=""
              isSecretChat={false}
              fontFamily="inherit"
              fontSizePx={15}
              clientInboxId={HARNESS_INBOX_ME}
              onReply={() => undefined}
              onReact={() => undefined}
              onContextMenu={() => undefined}
              onOpenLightbox={(url: string) => setViewer(url)}
              formatMessagePreview={(c: string) => c}
              senderAddress={isMe ? HARNESS_ME : FIXTURE_PEER.peerAddress}
              dmPeerName={FIXTURE_PEER.displayLabel}
              replySender={(id: string) => {
                const q = messages.find(x => x.id === id);
                return q ? { name: FIXTURE_PEER.displayLabel, isMe: q.senderInboxId === HARNESS_INBOX_ME } : null;
              }}
            />
          );
        })}
        {typing && <PeerTypingBubble label={tr("{name} is typing…", { name: FIXTURE_PEER.displayLabel })} />}
      </div>
      {storyReplies && (
        <StoryReplyBanner kind="text" snippet="Primer día en la obra nueva" authorName={FIXTURE_PEER.displayLabel} onCancel={() => undefined} />
      )}
      </div>
      {isHarnessSheet(sheet) && <ChatSheetsHarness sheet={sheet} />}
      {viewer && <MediaViewer url={viewer} title={FIXTURE_PEER.displayLabel} meta={new Date(Date.UTC(2026, 11, 11, 17, 4)).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} onClose={() => setViewer(null)} onReply={() => setViewer(null)} />}
    </div>
  );
}

/** A grey 3:4 placeholder for the viewer shot, drawn inline so nothing is fetched. */
const HARNESS_PHOTO = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="#292e17"/><rect x="150" y="420" width="600" height="360" rx="24" fill="#4b4f3b"/></svg>')}`;

export default function ChatListHarness({ view }: { view: 'chatlist' | 'conversation' }) {
  const [activePeer, setActivePeer] = useState<string | null>(view === 'conversation' ? FIXTURE_PEER.peerAddress : null);
  const empty = param('state') === 'empty' || param('state') === 'loading';
  const loading = param('state') === 'loading';
  const archived = param('state') === 'archived';
  const contacts = param('state') === 'contacts';
  const stories = param('state') === 'stories';
  const select = param('state') === 'select';
  // Design 037: the sheet a device that holds the account shows for a computer linked from another one.
  const [newDevice, setNewDevice] = useState(() => param('state') === 'new-device');
  // Design 054: the New chat sheet over the list (state=new-chat), from the fixture contacts.
  const [newChat, setNewChat] = useState(() => param('state') === 'new-chat');
  return (
    <div data-chat-page="true" className="relative flex flex-col w-full h-full flex-1 min-h-0 overflow-hidden bg-white" style={{ height: '100%', minHeight: '100%', flex: '1 1 0%' }}>
      <div data-glyph-anchor className="relative z-[1] flex flex-col w-full h-full flex-1 min-h-0">
        <div className="flex flex-row flex-1 min-h-0 w-full h-full overflow-hidden" data-harness-ready="true">
          {view === 'conversation' ? (
            <>
              <div className="hidden min-[900px]:flex"><ChatList empty={false} activePeer={activePeer} onOpen={setActivePeer} /></div>
              <Conversation />
              {/* The details column, shown from 1400 px as in LedgerChatV2 (design 061). */}
              <ChatDetailsPanel
                peerAddress={FIXTURE_PEER.peerAddress}
                peerName={FIXTURE_PEER.displayLabel}
                client={null}
                messages={FIXTURE_MESSAGES}
                myAddress={HARNESS_ME}
                isMuted={false}
                onCall={() => undefined}
                onPay={() => undefined}
                onToggleMute={() => undefined}
                onBlock={() => undefined}
              />
            </>
          ) : (
            <>
              {contacts ? (
                // The Contacts tab as LedgerChatV2 draws it under the same title bar (design 188).
                <div className="flex w-full min-[900px]:w-96 flex-col border-r border-black/[0.06] bg-transparent shrink-0 h-full overflow-hidden" data-hl-list-col="" data-harness="contacts">
                  <div className="lg-bar relative z-20 px-4 py-3 md:px-5 md:pt-5 md:pb-3" style={{ paddingTop: 'max(12px, env(safe-area-inset-top, 12px))' }}>
                    <ChatListDesktopTitle title="Contacts" showActions pendingRequestCount={0} onRequests={() => undefined} onNewChat={() => undefined} />
                    <ChatListMobileBar
                      avatar={<UserAvatar address={HARNESS_ME} isMe size={36} />}
                      name="Harness"
                      verified={false}
                      subtitle="0x0000…00e2"
                      pendingRequestCount={0}
                      moreOpen={false}
                      menu={null}
                      onProfile={() => undefined}
                      onRequests={() => undefined}
                      onToggleMore={() => undefined}
                    />
                  </div>
                  <ContactsList contacts={FIXTURE_CONTACTS} onOpen={setActivePeer} verifiedName={fixtureVerifiedName} />
                </div>
              ) : (
                <ChatList empty={empty} loading={loading} archived={archived} stories={stories} select={select} activePeer={activePeer} onOpen={setActivePeer} />
              )}
              {/* The same pane LedgerChatV2 shows on a wide screen with no chat open (design 041). */}
              <div className="hidden min-[900px]:flex flex-1 min-w-0">
                <ChatPickPane onNewChat={() => setNewChat(true)} onShowShortcuts={() => undefined} setup={harnessFirstSync()} />
              </div>
            </>
          )}
        </div>
      </div>
      {newChat ? (
        <NewChatSheet
          contacts={FIXTURE_CONTACTS}
          verifiedName={fixtureVerifiedName}
          onOpenContact={(peer) => { setNewChat(false); setActivePeer(peer); }}
          onStart={() => setNewChat(false)}
          onSearchNetwork={() => setNewChat(false)}
          onNewCommunity={() => setNewChat(false)}
          onScan={() => setNewChat(false)}
          onClose={() => setNewChat(false)}
        />
      ) : null}
      {newDevice ? (
        <NewDeviceNoticeSheet
          device={{ id: 'dev_0000000000000000000000e2', label: 'Safari on macOS', createdAt: Date.parse('2026-12-23T22:40:00Z') }}
          busy={false}
          onItWasMe={() => setNewDevice(false)}
          onUnlink={() => setNewDevice(false)}
          onClose={() => setNewDevice(false)}
        />
      ) : null}
    </div>
  );
}
