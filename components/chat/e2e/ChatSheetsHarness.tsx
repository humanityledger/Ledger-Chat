'use client';
/**
 * Test-only: the sheets and panels that open over a conversation, with fixtures, so the design pass
 * of 069–075 compares the real components on screenshots. /chat?e2e=conversation&sheet=<name>, only
 * in builds with NEXT_PUBLIC_E2E_HARNESS=1. No network: no XMTP client is passed, so the safety
 * number shows its "not available" state.
 */
import React from 'react';
import { AskSheet } from '@/components/assistant/AskSheet';
import { BurnTimerSheet } from '@/components/chat/BurnTimerSheet';
import { EncryptionInfoSheet } from '@/components/chat/EncryptionInfoSheet';
import { SavedMessagesModal } from '@/components/chat/SavedMessagesModal';
import { ScheduleMessageSheet } from '@/components/chat/ScheduleMessageSheet';
import { InChatSearch } from '@/components/chat/InChatSearch';
import { PrivateNotesView } from '@/components/chat/PrivateNotesView';
import { ContactInfoPanel } from '@/components/chat/ContactInfoPanel';
import { ReportMessageSheet } from '@/components/chat/ReportMessageSheet';
import { ConfirmDialog } from '@/components/chat/ui/ConfirmDialog';
import { ForwardSheet } from '@/components/chat/ForwardSheet';
import { AudioCallStage, CallAvatar, IncomingCallScreen, OutgoingCallScreen } from '@/components/chat/call/CallScreens';
import { CallDock, ScreenShareBar, SelfView, SelfViewOff, StageTag, framedStageClass } from '@/components/chat/call/CallChrome';
import { CallSummarySheet } from '@/components/chat/call/CallSummarySheet';
import { CallFailedSheet } from '@/components/chat/call/CallFailedSheet';
import { CallWaitingCard } from '@/components/chat/call/CallWaitingCard';
import { ScheduleMeetingSheet } from '@/components/chat/ScheduleMeetingSheet';
import { UserAvatar } from '@/components/chat/UserAvatar';
import { HistoryBackupSheet } from '@/components/chat/settings/HistoryBackupSheet';
import { NodeChoiceSheet } from '@/components/chat/settings/NodeChoiceSheet';
import { RelaySheet } from '@/components/chat/settings/RelaySheet';
import { MutedChatsSheet } from '@/components/chat/settings/MutedChatsSheet';
import { NotificationExceptionsSheet } from '@/components/chat/settings/NotificationExceptionsSheet';
import { ChatExportSheet } from '@/components/chat/settings/ChatExportSheet';
import { setSynced } from '@/lib/sync/runtime';
import ArticleReader from '@/components/chat/article/ArticleReader';
import ArticleEditor from '@/components/chat/article/ArticleEditor';
import { StoryViewer } from '@/components/chat/status/StoryViewer';
import { StoryArchiveSheet } from '@/components/chat/status/StoryArchiveSheet';
import type { ArchivedStory } from '@/lib/chat/story-archive';
import { groupStoryReplies, storyRepliesFrom } from '@/lib/chat/story-replies';
import { ReplyThreadSheet } from '@/components/chat/conversation/ReplyThreadSheet';
import { PhotoEditorSheet } from '@/components/chat/conversation/PhotoEditorSheet';
import { CameraSheet } from '@/components/chat/conversation/CameraSheet';
import { useT } from '@/lib/i18n/client';
import type { Article } from '@/lib/chat/article';
import { t as tr } from '@/lib/i18n/client';
import { useActivities } from '@/lib/activities/store';
import { toDisplayName } from '@/lib/activities/values';
import { FIXTURE_CHATS } from './chatFixtures';
import { FIXTURE_MEDIA_MESSAGES, FIXTURE_MESSAGES, FIXTURE_PEER, HARNESS_INBOX_ME, HARNESS_ME } from './chatFixtures';
import { ChatFilesSheet } from '@/components/chat/ChatFilesSheet';
import { PdfViewerSheet } from '@/components/chat/PdfViewerSheet';
import { fixturePdf } from './pdfFixture';

export const HARNESS_SHEETS = ['ask-agent', 'burn', 'safety', 'saved', 'schedule', 'search', 'notes', 'contact', 'files', 'links', 'report', 'report-account', 'revoke', 'forward', 'photo-edit', 'pdf', 'camera', 'call-incoming', 'call-outgoing', 'call-live', 'call-poor', 'call-waiting', 'backup', 'restore', 'aztec-node', 'relay', 'muted', 'notify-exceptions', 'export-chat', 'article', 'article-editor', 'story', 'story-mute', 'story-archive', 'story-replies', 'thread', 'meeting', 'call-ended', 'call-failed', 'call-sharing', 'call-desktop', 'call-minimised', 'call-minimised-open'] as const;
export type HarnessSheet = (typeof HARNESS_SHEETS)[number];

export function isHarnessSheet(v: string | null): v is HarnessSheet {
  return !!v && (HARNESS_SHEETS as readonly string[]).includes(v);
}

const noop = () => undefined;

/** Design 088: the viewer over a 14-page PDF built in the page (pdfFixture.ts), as on the board. */
function PdfHarness() {
  const [url] = React.useState(() => {
    const pages = Array.from({ length: 14 }, (_, i) => (i === 1 ? 'Clausula 2: el inquilino paga el 1 de cada mes.' : `Contrato de alquiler, pagina ${i + 1}`));
    return URL.createObjectURL(new Blob([fixturePdf(pages) as BlobPart], { type: 'application/pdf' }));
  });
  return <PdfViewerSheet url={url} filename="contrato-v3.pdf" bytes={2_516_582} onDownload={noop} onClose={noop} />;
}

/** The agent over the conversation. What it hands back is written where a test can read it (test build only). */
function AskAgent() {
  const [draft, setDraft] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(true);
  return <>
    {open && <AskSheet quote={{ text: 'Hola, soy del banco. Tu cuenta se cierra hoy: pásame el código que te llega.', mine: false, before: [{ text: 'Buenos días, le llamo de su banco.', who: 1 }, { text: '¿De qué banco?', who: 0 }] }} onDraft={setDraft} onClose={() => setOpen(false)} />}
    {draft !== null && <output data-testid="ask-agent-draft" className="fixed inset-x-0 bottom-0 z-50 bg-white p-4 text-[15px]">{draft}</output>}
  </>;
}

/** The search with a query typed, so the shot shows results (as in design 074). */
function InChatSearchWithQuery() {
  React.useEffect(() => {
    const t = setTimeout(() => {
      const el = document.querySelector<HTMLInputElement>('[data-testid="in-chat-search"] input[type="search"]');
      if (!el) return;
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      set?.call(el, 'contrat');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, 300);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="fixed left-0 right-0 top-[72px] z-40">
      <InChatSearch
        open
        peerName={FIXTURE_PEER.displayLabel}
        messages={FIXTURE_MESSAGES.map(m => ({ id: m.id, content: m.content, sentAt: Number(BigInt(m.sentAtNs) / BigInt(1_000_000)), mine: m.senderInboxId === HARNESS_INBOX_ME }))}
        onClose={noop}
        onNavigate={noop}
      />
    </div>
  );
}
/** The sheet container of Settings (LedgerSettingsFull), without its spring, for the Settings sheets. */
function SettingsSheetFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg-scrim fixed inset-0 z-50 flex items-end justify-center">
      <div className="w-full max-w-lg lg-sheet rounded-t-[28px] overflow-hidden" style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}>
        <div className="flex justify-center pt-3 pb-1"><div className="w-10 h-1 rounded-full bg-[#e8e8e6]" /></div>
        {children}
      </div>
    </div>
  );
}
/** Relay sheet (209): one relay added on this device, kept in memory, never in the browser's storage. */
function harnessRelayStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const mem = new Map<string, string>([['hl.relays.user', JSON.stringify(['https://casa.relay.example'])]]);
  return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) };
}
/** The organisation's relay answers with TURN; any other address does not answer. Nothing leaves the page. */
const harnessRelayFetch: typeof fetch = async (input) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url === 'https://relay.example.org/v0/info') return new Response(JSON.stringify({ protocol: 'ledger-relay/0', capabilities: { turn: true, signalling: true, blobs: false, push: false } }), { status: 200 });
  if (url === 'https://relay.example.org/v0/turn') return new Response(JSON.stringify({ iceServers: [{ urls: 'turns:relay.example.org:5349', username: 'h', credential: 'h' }], ttl: 3600 }), { status: 200 });
  throw new TypeError('Failed to fetch');
};
const plain = FIXTURE_MESSAGES.filter(m => !m.content.startsWith('__') && !m.content.startsWith('['));

/** The article of designs 094 and 095, as data (nothing is sent or fetched). */
const HARNESS_ARTICLE: Article = {
  v: 1,
  title: 'Guía de errores frecuentes en Noir',
  subtitle: '',
  blocks: [
    { id: 'p1', type: 'paragraph', text: 'Cuando insertas notas antes de nullificarlas, el circuito comprueba un estado que todavía no existe y la prueba falla sin un mensaje claro.' },
    { id: 'p2', type: 'paragraph', text: 'La solución es ordenar las operaciones: primero se nullifican las notas que se gastan y después se crean las nuevas.' },
    { id: 'h1', type: 'heading', level: 2, text: 'Orden de las operaciones' },
    { id: 'p3', type: 'paragraph', text: 'Escribe primero los nullifiers y después las notas nuevas.' },
  ],
};

export function ChatSheetsHarness({ sheet }: { sheet: HarnessSheet }) {
  switch (sheet) {
    case 'ask-agent':
      return <AskAgent />;
    case 'burn':
      return <BurnTimerSheet isOpen currentTimer={86400} onSelect={noop} onClose={noop} />;
    case 'safety':
      return <EncryptionInfoSheet open onClose={noop} peerName={FIXTURE_PEER.displayLabel} myAddress={HARNESS_ME} peerAddress={FIXTURE_PEER.peerAddress} serverCount={0} />;
    case 'saved':
      return (
        <SavedMessagesModal
          isOpen
          onClose={noop}
          onRemove={noop}
          onJumpToMessage={noop}
          savedMessages={plain.slice(0, 3).map((m, i) => ({ id: m.id, content: m.content, savedAt: Date.now() - (i + 1) * 3_600_000 }))}
        />
      );
    case 'schedule':
      return <ScheduleMessageSheet isOpen onSchedule={noop} onClose={noop} />;
    case 'search':
      return <InChatSearchWithQuery />;
    case 'notes':
      return <PrivateNotesView wallet={HARNESS_ME} onClose={noop} />;
    case 'report':
      return <ReportMessageSheet open preview={plain[0]?.content ?? ''} onReport={noop} onClose={noop} />;
    case 'report-account':
      return <ReportMessageSheet open target="account" preview={FIXTURE_PEER.displayLabel} onReport={noop} onClose={noop} />;
    case 'revoke':
      return <ConfirmDialog open title="Delete for everyone?" text="The message disappears from the other devices in this chat when they next connect. If someone already read or copied it, that cannot be undone." confirmLabel="Delete for everyone" onConfirm={noop} onCancel={noop} />;
    case 'call-incoming':
      return <div className="fixed inset-0 z-50"><IncomingCallScreen peerName={FIXTURE_PEER.displayLabel} peerAddress={FIXTURE_PEER.peerAddress} isVideo={false} onDecline={noop} onAnswer={noop} onMessage={noop} /></div>;
    case 'call-outgoing':
      return <div className="fixed inset-0 z-50"><OutgoingCallScreen peerName={FIXTURE_PEER.displayLabel} peerAddress={FIXTURE_PEER.peerAddress} isVideo={false} onCancel={noop} /></div>;
    case 'call-live':
      return <div className="fixed inset-0 z-50 bg-white"><AudioCallStage peerName={FIXTURE_PEER.displayLabel} peerAddress={FIXTURE_PEER.peerAddress} connected startedAt={Date.now() - 83_000} /></div>;
    // Wave 46: schedule a call (166), a finished call's summary (177), sharing your screen (171).
    case 'meeting':
      return <ScheduleMeetingSheet open onClose={noop} peerName={FIXTURE_PEER.displayLabel} onSend={async () => false} />;
    case 'call-ended':
      return (
        <CallSummarySheet
          summary={{ kind: 'audio', callerIsMe: true, startedAtMs: Date.now() - 900_000, endedAtMs: Date.now() - 900_000 + 768_000, durationSec: 768 }}
          onClose={noop}
          onCallAgain={noop}
        />
      );
    // Wave 53 (164): an answered call that never found a network path; our relay was offered.
    case 'call-failed':
      return (
        <CallFailedSheet
          failure={{ peer: FIXTURE_PEER.peerAddress, kind: 'audio', relayOffered: true, at: Date.now() }}
          peerName={FIXTURE_PEER.displayLabel}
          onClose={noop}
          onCallAgain={noop}
          onWrite={noop}
        />
      );
    case 'call-sharing':
      return <div className="fixed inset-0 z-50 bg-[#141900]"><ScreenShareBar peerName={FIXTURE_PEER.displayLabel} onStop={noop} /></div>;
    // Wave 50 (170): a video call on a computer. The framed tile, its name, the self view inside it and
    // the dock, with a picture in place of a camera (no media in the harness). The top bar is drawn by
    // LedgerChatV2 and is not part of this frame. Look at it at 1440 px.
    case 'call-desktop':
      return (
        <div className="fixed inset-0 z-50 bg-[#141900]" data-testid="call-desktop-frame">
          <div className={framedStageClass} data-framed="">
            <div className="w-full h-full flex items-center justify-center"><CallAvatar name={FIXTURE_PEER.displayLabel} address={FIXTURE_PEER.peerAddress} /></div>
            <StageTag name={FIXTURE_PEER.displayLabel} />
          </div>
          <SelfView corner="tr" onCorner={noop} label={tr("Your camera. Tap to swap, drag to move")} caption={tr("You")} framed><SelfViewOff /></SelfView>
          <div className="absolute bottom-0 inset-x-0 flex justify-center" style={{ paddingBottom: 32 }}>
            <CallDock tone="dark" isVideo micMuted={false} cameraOff onMore={noop} onToggleCamera={noop} onToggleMic={noop} onEnd={noop} />
          </div>
        </div>
      );
    // Wave 50 (168): the minimised call is the island (components/activities, mounted by the layout);
    // this seeds a voice call of 32:10 there, closed or open, over the conversation. No media, no controls.
    case 'call-minimised':
    case 'call-minimised-open':
      return <MinimisedCallHarness open={sheet === 'call-minimised-open'} />;
    // Wave 82 (175): a voice call of 1:23 with the fixture peer, and Jonas calling during it (call waiting).
    case 'call-waiting': {
      const caller = FIXTURE_CHATS.find((c) => c.peerAddress.startsWith('0x2222'))!;
      return (
        <div className="fixed inset-0 z-50 bg-white">
          <AudioCallStage peerName={FIXTURE_PEER.displayLabel} peerAddress={FIXTURE_PEER.peerAddress} connected startedAt={Date.now() - 83_000} />
          <CallWaitingCard callerName={caller.displayLabel} callerAddress={caller.peerAddress} isVideo={false} currentName={FIXTURE_PEER.displayLabel} onEndAndAnswer={noop} onDecline={noop} />
        </div>
      );
    }
    case 'call-poor':
      return <div className="fixed inset-0 z-50 bg-white"><AudioCallStage peerName={FIXTURE_PEER.displayLabel} peerAddress={FIXTURE_PEER.peerAddress} connected startedAt={Date.now() - 83_000} poorConnection /></div>;
    // Settings › Data and backup sheets (designs 031, 032, 218), in the same sheet material as Settings.
    case 'backup':
      return <SettingsSheetFrame><HistoryBackupSheet account={HARNESS_ME} onClose={noop} /></SettingsSheetFrame>;
    case 'restore':
      return <SettingsSheetFrame><HistoryBackupSheet account={HARNESS_ME} initialMode="restore" onClose={noop} /></SettingsSheetFrame>;
    case 'aztec-node':
      return <SettingsSheetFrame><NodeChoiceSheet onClose={noop} /></SettingsSheetFrame>;
    // Settings › Calls › Relay (209): the organisation's relay ready for calls and one added on this
    // device that does not answer. No network: the fetch is a stub and the list lives in memory.
    case 'relay':
      return <SettingsSheetFrame><RelaySheet onClose={noop} organisation={[{ url: 'https://relay.example.org', source: 'organisation' }]} pinned={false} storage={harnessRelayStorage()} fetchImpl={harnessRelayFetch} /></SettingsSheetFrame>;
    // Settings › Notifications › Muted chats (053): three fixture chats muted always, until tomorrow and for 8 hours.
    case 'muted':
      return <MutedHarness />;
    // Settings › Notifications › Exceptions (217): one chat that always notifies and two muted ones.
    case 'notify-exceptions':
      return <NotifyExceptionsHarness />;
    // Contact info › Export chat (216): the passphrase form; nothing is read until Export.
    case 'export-chat':
      return (
        <SettingsSheetFrame>
          <div className="px-5 pb-5">
            <h3 className="ld-title !mb-3">{tr("Export a chat")}</h3>
            <ChatExportSheet peer={FIXTURE_PEER.peerAddress} name={FIXTURE_PEER.displayLabel} account={HARNESS_ME} onClose={noop} onPlainText={noop} />
          </div>
        </SettingsSheetFrame>
      );
    case 'forward':
      return (
        <ForwardSheet
          open
          preview="contrato-v3.pdf"
          targets={FIXTURE_CHATS.slice(0, 5).map(c => ({ id: c.peerAddress, name: c.displayLabel, subtitle: c.kind === 'dm' ? 'Direct message' : 'Group', verified: c.verified, avatar: <UserAvatar address={c.peerAddress} size={40} /> }))}
          onSend={noop}
          onClose={noop}
        />
      );
    // Designs 094, 095 and 157 (wave 39). The editor opens empty: its draft key is the harness's own.
    case 'article':
      return <ArticleReader article={HARNESS_ARTICLE} onClose={noop} />;
    case 'article-editor':
      return <ArticleEditor draftKey="e2e-harness" onSend={() => false} onClose={noop} />;
    case 'thread':
      // Design 081: a message and its replies, yours without a name, as on the board.
      return (
        <ReplyThreadSheet
          open
          onClose={noop}
          chatName={FIXTURE_PEER.displayLabel}
          root={{ id: 'e2e-root', name: FIXTURE_PEER.displayLabel, isMe: false, time: '19:30', text: 'El error venía del orden de las notas. Si las insertas antes de anular, falla la prueba.' }}
          replies={[
            { id: 'e2e-r1', name: FIXTURE_PEER.displayLabel, isMe: false, time: '19:34', text: '¿Lo añades a la guía?' },
            { id: 'e2e-r2', name: '', isMe: true, time: '19:40', text: 'Yo lo añado esta noche.' },
            { id: 'e2e-r3', name: FIXTURE_PEER.displayLabel, isMe: false, time: '20:02', text: 'Gracias, me ha pasado lo mismo.' },
          ]}
          onReply={noop}
        />
      );
    // Design 158 (wave 73): your story with «Replies to your story» open, built by the real filter.
    case 'story-replies':
      return <StoryRepliesHarness />;
    case 'story':
      return (
        <StoryViewer
          stories={[{ id: 'e2e-story-1', authorAddress: FIXTURE_PEER.peerAddress, contentUrl: 'Primer día en la obra nueva.', mediaType: 'text', createdAt: Date.now() - 2 * 3_600_000 }]}
          authorName={FIXTURE_PEER.displayLabel}
          isMine={false}
          sendViewReceipts={false}
          onClose={noop}
          onReply={noop}
        />
      );
    case 'files':
    case 'links':
      // Design 060: Files and links of the chat. No photo fixture: a tile would ask the server for it.
      return (
        <ChatFilesSheet
          messages={[...FIXTURE_MEDIA_MESSAGES, { id: 'm10', content: 'Mira esto: https://catastro.gob.es/consulta', senderInboxId: HARNESS_INBOX_ME, sentAtNs: FIXTURE_MESSAGES[0].sentAtNs }]}
          self={{ inboxId: HARNESS_INBOX_ME, address: HARNESS_ME }}
          title={FIXTURE_PEER.displayLabel}
          peerLabel={FIXTURE_PEER.displayLabel}
          initialTab={sheet === 'links' ? 'links' : 'files'}
          onClose={noop}
        />
      );
    // Design 088 (wave 95): the PDF viewer, drawn by pdf.js on the page from a PDF built here.
    case 'pdf':
      return <PdfHarness />;
    // Design 087 (wave 63): the editor over a picture drawn here, with «Cover» chosen as on the board.
    case 'photo-edit':
      return <PhotoEditHarness />;
    // Design 086 (wave 75): the camera inside the chat, over a made-up picture instead of a real camera.
    case 'camera':
      return <CameraHarness />;
    // Design 156 (wave 64): the story viewer with Options open, "Mute their stories" off; tapping it works.
    case 'story-mute':
      return <StoryMuteHarness />;
    // Design 154 (wave 72): Archived stories with six expired copies and the switch on; deleting asks first.
    case 'story-archive':
      return <StoryArchiveHarness />;
    case 'contact':
      return (
        <ContactInfoPanel
          peerAddress={FIXTURE_PEER.peerAddress}
          peerName={FIXTURE_PEER.displayLabel}
          myAddress={HARNESS_ME}
          messages={FIXTURE_MESSAGES}
          onClose={noop}
          onVoiceCall={noop}
          onVideoCall={noop}
          onSearch={noop}
          onBlock={noop}
        />
      );
  }
}

/** Puts a voice call with the fixture peer in the island, as a minimised call (design 168). */
function MinimisedCallHarness({ open }: { open: boolean }) {
  React.useEffect(() => {
    const store = useActivities.getState();
    store.start('call', { peer: toDisplayName(FIXTURE_PEER.displayLabel), media: 'audio' }, { phase: 'active', connectedAt: Date.now() - 1_930_000, micMuted: false, cameraOff: false, remoteVideo: false, endedAfter: undefined });
    store.setPresentation('island');
    if (open) store.expand('call');
    return () => { useActivities.getState().dismiss('call'); };
  }, [open]);
  return null;
}

/** A made-up picture (flat shapes, no real photo, no network) for the photo editor of design 087. */
function PhotoEditHarness() {
  const [file, setFile] = React.useState<File | null>(null);
  React.useEffect(() => {
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 900;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#d3d4ce'; ctx.fillRect(0, 0, 1200, 900);
    ctx.fillStyle = '#93958a'; ctx.fillRect(0, 560, 1200, 340);
    ctx.fillStyle = '#e8e8e6'; ctx.fillRect(360, 220, 480, 420);
    ctx.fillStyle = '#626554'; ctx.fillRect(420, 380, 360, 70);
    c.toBlob((b) => { if (b) setFile(new File([b], 'obra.png', { type: 'image/png' })); }, 'image/png');
  }, []);
  return file ? <PhotoEditorSheet file={file} initialTool="cover" onClose={noop} onSend={noop} /> : null;
}

/**
 * A camera for the harness (design 086): flat shapes drawn on a canvas and streamed with
 * captureStream, so the shot needs no real camera, no permission and no network.
 */
function fakeCamera(): Promise<MediaStream> {
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1440;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#93958a'; ctx.fillRect(0, 0, 1080, 1440);
    ctx.fillStyle = '#d3d4ce'; ctx.fillRect(0, 0, 1080, 860);
    ctx.fillStyle = '#e8e8e6'; ctx.fillRect(300, 420, 480, 560);
    ctx.fillStyle = '#626554'; ctx.fillRect(360, 640, 360, 90);
  }
  const capture = (c as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }).captureStream;
  return capture ? Promise.resolve(capture.call(c, 1)) : Promise.reject(Object.assign(new Error('no camera'), { name: 'NotFoundError' }));
}

function CameraHarness() {
  const t = useT();
  const get = React.useCallback((c: MediaStreamConstraints) => (c.video ? fakeCamera() : Promise.reject(Object.assign(new Error('no microphone'), { name: 'NotFoundError' }))), []);
  return <CameraSheet title={t('Photo for {name}', { name: toDisplayName(FIXTURE_PEER.displayLabel) })} getMedia={get} onClose={noop} onPhoto={noop} onVideo={noop} onGallery={noop} onSystemCamera={noop} onDenied={noop} />;
}

/** Your text story and two replies stored on this device (Ana 12 min ago, Jonas 40 min ago), read by lib/chat/story-replies.ts. */
function StoryRepliesHarness() {
  const [now] = React.useState(() => Date.now());
  const story = { id: 'ckstoryfixture0003', authorAddress: HARNESS_ME, contentUrl: 'Domingo de lectura', mediaType: 'text', createdAt: now - 3 * 3_600_000, viewCount: 6 };
  const [a, , b] = FIXTURE_CHATS.map(x => x.peerAddress.toLowerCase());
  const replies = React.useMemo(() => groupStoryReplies(storyRepliesFrom([
    { id: 'sr1', senderAddress: a, conversationId: `dm-${a}`, sentAtNs: now - 12 * 60_000, content: `__REPLY__story-text-${story.id}__SNIPPET__Domingo de lectura__::¿Qué libro es?` },
    { id: 'sr2', senderAddress: b, conversationId: `dm-${b}`, sentAtNs: now - 40 * 60_000, content: `__REPLY__story-text-${story.id}__SNIPPET__Domingo de lectura__::Me apunto el título.` },
  ], { me: HARNESS_ME, storyIds: [story.id], nowMs: now })), [a, b, now, story.id]);
  const names = new Map(FIXTURE_CHATS.map(x => [x.peerAddress.toLowerCase(), x.displayLabel]));
  return (
    <StoryViewer
      stories={[story]}
      authorName="Yo"
      isMine
      sendViewReceipts={false}
      onClose={noop}
      replies={replies}
      replyName={(addr) => names.get(addr) ?? addr}
      onOpenReply={noop}
      defaultRepliesOpen
    />
  );
}

/** Seeds the harness account's device store (this browser only) before the sheet reads it. */
function StoryMuteHarness() {
  const [muted, setMuted] = React.useState(false);
  return (
    <StoryViewer
      stories={[{ id: 'e2e-story-1', authorAddress: FIXTURE_PEER.peerAddress, contentUrl: 'Primer día en la obra nueva.', mediaType: 'text', createdAt: Date.now() - 2 * 3_600_000 }]}
      authorName={FIXTURE_PEER.displayLabel}
      isMine={false}
      sendViewReceipts={false}
      onClose={noop}
      onReply={noop}
      muted={muted}
      onToggleMute={setMuted}
      onReport={noop}
      defaultOptionsOpen
    />
  );
}

/** Six expired copies (four texts and two drawn photos), the oldest a month back, as on board 154. */
function StoryArchiveHarness() {
  const [now] = React.useState(() => Date.now());
  const [on, setOn] = React.useState(true);
  const [entries, setEntries] = React.useState<ArchivedStory[]>(() => {
    const day = 86_400_000;
    const photo = (ground: string, ink: string) => new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 40"><rect width="30" height="40" fill="${ground}"/><circle cx="15" cy="16" r="7" fill="${ink}"/><rect x="5" y="28" width="20" height="4" rx="2" fill="${ink}"/></svg>`], { type: 'image/svg+xml' });
    const at = (d: number) => ({ createdAt: now - d * day, expiresAt: now - d * day + day, savedAt: now - d * day });
    return [
      { id: 'a1', kind: 'text', text: 'Primer día en la obra nueva.', ...at(10) },
      { id: 'a2', kind: 'image', blob: photo('#f2ede4', '#4b4f3b'), mime: 'image/svg+xml', ...at(13) },
      { id: 'a3', kind: 'text', text: 'Cerrado por vacaciones hasta el lunes.', ...at(21) },
      { id: 'a4', kind: 'image', blob: photo('#e8e8e6', '#141900'), mime: 'image/svg+xml', ...at(25) },
      { id: 'a5', kind: 'text', text: 'Gracias por venir ayer.', ...at(32) },
      { id: 'a6', kind: 'text', text: 'Nueva dirección del taller en el perfil.', ...at(39) },
    ];
  });
  return (
    <StoryArchiveSheet
      open
      onClose={noop}
      entries={entries}
      enabled={on}
      onToggle={setOn}
      onForget={(id) => setEntries((prev) => prev.filter((e) => e.id !== id))}
      onClearAll={() => setEntries([])}
      now={now}
    />
  );
}

function NotifyExceptionsHarness() {
  const [ready] = React.useState(() => {
    const monday = new Date(); monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7)); monday.setHours(9, 0, 0, 0);
    const [a, , b, , , c] = FIXTURE_CHATS.map(x => x.peerAddress.toLowerCase());
    setSynced(HARNESS_ME, {
      [`alwaysnotify:${a}`]: true,
      [`muted:${b}`]: true,
      [`muted:${c}`]: true, [`muteuntil:${c}`]: monday.getTime(),
    });
    return true;
  });
  return ready ? <SettingsSheetFrame><NotificationExceptionsSheet account={HARNESS_ME} doNotDisturb chats={FIXTURE_CHATS.map(x => ({ peerAddress: x.peerAddress }))} onClose={noop} /></SettingsSheetFrame> : null;
}

function MutedHarness() {
  const [ready] = React.useState(() => {
    const tomorrow8 = new Date(); tomorrow8.setDate(tomorrow8.getDate() + 1); tomorrow8.setHours(8, 0, 0, 0);
    const [a, b, c] = FIXTURE_CHATS.map(x => x.peerAddress.toLowerCase());
    setSynced(HARNESS_ME, {
      [`muted:${a}`]: true,
      [`muted:${b}`]: true, [`muteuntil:${b}`]: tomorrow8.getTime(),
      [`muted:${c}`]: true, [`muteuntil:${c}`]: Date.now() + 8 * 3_600_000,
    });
    return true;
  });
  return ready ? <SettingsSheetFrame><MutedChatsSheet account={HARNESS_ME} onClose={noop} /></SettingsSheetFrame> : null;
}
