'use client';
/**
 * Test-only: the screens nobody reaches without an account, a call or a payment (calls, the island, the wallet, the
 * lock, a story), one at a time, so scripts/ui/brand-audit.mjs can read the colours and letters they paint. Reachable
 * only in builds with NEXT_PUBLIC_E2E_HARNESS=1, at /chat?e2e=brand&scene=<name>. Every name and figure is made up.
 */
import React, { useEffect } from 'react';
import { ArrowDownLeft, ArrowUpRight, ShieldCheck } from 'lucide-react';
import { LiveActivityLayer } from '@/components/activities/LiveActivityLayer';
import { AudioCallStage, IncomingCallScreen, OutgoingCallScreen } from '@/components/chat/call/CallScreens';
import { CallDock } from '@/components/chat/call/CallChrome';
import ChatError from '@/app/chat/error';
import { GlobalErrorBoundary } from '@/components/ui/GlobalErrorBoundary';
import { ExpressionPicker } from '@/components/chat/ExpressionPicker';
import { LedgerCallsTab } from '@/components/chat/LedgerCallsTab';
import { LedgerChatOnboarding } from '@/components/chat/LedgerChatOnboarding';
import { LedgerUpdatesTab } from '@/components/chat/LedgerUpdatesTab';
import { MeetingCard } from '@/components/chat/MeetingCard';
import { PinPrompt } from '@/components/chat/pin/PinPrompt';
import { HumanGateCard } from '@/components/connect/HumanGateCard';
import { LinkedDevicesPanel } from '@/components/link/LinkedDevicesPanel';
import { PhoneLinkScreen } from '@/components/link/PhoneLinkScreen';
import { IdentityCard } from '@/components/personhood/IdentityCard';
import { OfflineScreen } from '@/components/ui/OfflineScreen';
import { PaymentProgress, type PaymentStage } from '@/components/zk/PaymentProgress';
import { WalletCreation } from '@/components/zk/WalletCreation';
import { ActivityList } from '@/components/zk/wallet/WalletActivity';
import { ReceiveIdentityCard, WalletCard, WalletDock } from '@/components/zk/wallet/WalletCard';
import { AmountInput, Card, CardHead, KV, NetworkChip, Notice, Pill, PrimaryButton, SecondaryButton, Segmented, TextButton, TokenChips } from '@/components/zk/wallet/WalletUI';
import { useActivities } from '@/lib/activities/store';
import { toAmount, toDisplayName, toNoticeText } from '@/lib/activities/values';
import type { Activity } from '@/lib/aztec/wallet/history';

const ANA = '0x1111111111111111111111111111111111111111';
const LUIS = '0x2222222222222222222222222222222222222222';
const HASH = `0x${'2a'.repeat(32)}`;
const no = () => {};
const DAY = 86_400_000;

const MOVES: Activity[] = [
  { id: 'a', kind: 'receive', token: 'CUSDC', amount: '2500000', counterparty: HASH, status: 'settled', createdAt: Date.now() - 60_000 },
  { id: 'b', kind: 'send', token: 'CUSDC', amount: '1200000', counterparty: HASH, status: 'proving', createdAt: Date.now() - 120_000 },
  { id: 'c', kind: 'send', token: 'CUSDC', amount: '900000', counterparty: HASH, status: 'failed', error: 'Not enough Fee Juice', createdAt: Date.now() - DAY },
];

function Wallet() {
  const [tab, setTab] = React.useState<'a' | 'b'>('a');
  const [chip, setChip] = React.useState('cusdc');
  const [amount, setAmount] = React.useState('1.20');
  return (
    <div className="max-w-[460px] mx-auto p-4 space-y-4">
      <WalletCard whole="12" frac=".50" symbol="cUSDC" hidden={false} onToggleHidden={no} refreshing={false} onRefresh={no} status="Synced" synced aztecAddress={HASH} holder="Ana G." verified testNote="Closed beta" />
      <WalletDock label="Actions" actions={[{ id: 's', label: 'Send', icon: <ArrowUpRight size={20} />, onClick: no, primary: true }, { id: 'r', label: 'Receive', icon: <ArrowDownLeft size={20} />, onClick: no }, { id: 'p', label: 'Shield', icon: <ShieldCheck size={20} />, onClick: no }]} />
      <Card label="Pieces"><CardHead title="Assets" sub="Private" action={<TextButton onClick={no}>All</TextButton>} />
        <div className="p-4 space-y-3">
          <NetworkChip label="Aztec Alpha" live /><Pill tone="wait">Waiting</Pill><Pill>Neutral</Pill>
          <Segmented label="Kind" value={tab} onChange={setTab} options={[{ value: 'a', label: 'Send' }, { value: 'b', label: 'Request' }]} />
          <TokenChips tokens={[{ key: 'cusdc', symbol: 'cUSDC' }, { key: 'eth', symbol: 'ETH' }]} value={chip} onChange={setChip} />
          <AmountInput value={amount} onChange={setAmount} symbol="cUSDC" decimals={6} available="12.50" onMax={no} />
          <AmountInput value="99" onChange={no} symbol="cUSDC" decimals={6} available="12.50" onMax={no} invalid="More than you have" />
          <KV k="Network fee" v="0.02" /><KV k="Address" v={HASH.slice(0, 18)} mono hint="Yours" />
          <Notice>For your information.</Notice><Notice tone="warn">Wait a moment.</Notice><Notice tone="bad">It did not go through.</Notice>
          <PrimaryButton onClick={no}>Send 1.20 cUSDC</PrimaryButton><SecondaryButton onClick={no}>Cancel</SecondaryButton>
        </div>
      </Card>
      <ActivityList items={MOVES} emptyHint="Nothing yet" />
      <ReceiveIdentityCard holder="Ana G." verified note="Only you see what arrives."><div className="h-40" /></ReceiveIdentityCard>
    </div>
  );
}

function Pay({ stage }: { stage: PaymentStage }) {
  return <PaymentProgress stage={stage} amount="1.20" symbol="cUSDC" recipient="Ana" network="Aztec Alpha" startedAt={Date.now() - 9000} txHash={stage === 'settled' ? HASH : undefined} blockNumber={stage === 'settled' ? 123456 : undefined} error={stage === 'failed' ? 'The node did not answer.' : undefined} onDone={no} onRetry={no} />;
}

/** The island and the floating call window, in each state they have. */
function Island({ what }: { what: string }) {
  useEffect(() => {
    const s = useActivities.getState();
    const ana = toDisplayName('Ana'), amount = toAmount('1.20', 'cUSDC');
    const call = (phase: 'incoming' | 'outgoing' | 'active' | 'reconnecting') => { s.setPresentation('island'); return s.start('call', { peer: ana, media: 'audio' }, { phase, connectedAt: phase === 'active' ? Date.now() - 65_000 : undefined, micMuted: false, cameraOff: true, remoteVideo: false }); };
    const id = what === 'incoming' || what === 'outgoing' || what === 'active' || what === 'reconnecting' ? call(what)
      : what === 'proof' ? s.start('paymentProof', { to: ana, amount: amount! }, { step: 'proving', updatedAt: Date.now() })
        : what === 'prooffail' ? s.start('paymentProof', { to: ana, amount: amount! }, { step: 'failed', updatedAt: Date.now() })
          : what === 'received' ? s.start('paymentReceived', { from: ana, amount: amount! }, { receivedAt: Date.now() })
            : what === 'recording' ? s.start('recording', { peer: ana }, { startedAt: Date.now() - 8000 })
              : what === 'message' ? s.start('message', { from: ana }, { count: 3 })
                : what === 'missed' ? s.start('missedCall', { peer: ana, media: 'audio' }, { count: 2, at: Date.now() })
                  : what === 'session' ? s.start('session', {}, { status: 'syncing' })
                    : s.start('notice', { source: 'toast' }, { tone: (what as 'success'), title: toNoticeText('Saved on this device')!, detail: toNoticeText('Nothing left it')!, action: toNoticeText('Undo')! });
    s.expand(id);
  }, [what]);
  return <div className="min-h-[100dvh]" />;
}

function Broken(): never { throw new Error('example'); }

const SCENES: Record<string, () => React.ReactNode> = {
  incoming: () => <IncomingCallScreen peerName="Ana" peerAddress={ANA} isVideo={false} onDecline={no} onAnswer={no} onMessage={no} onQuickReply={no} />,
  incomingvideo: () => <IncomingCallScreen peerName="Luis" peerAddress={LUIS} isVideo onDecline={no} onAnswer={no} onMessage={no} />,
  outgoing: () => <OutgoingCallScreen peerName="Ana" peerAddress={ANA} isVideo={false} onCancel={no} />,
  audio: () => <div className="fixed inset-0 bg-[#141900]"><AudioCallStage peerName="Ana" peerAddress={ANA} connected startedAt={Date.now() - 65_000} poorConnection /><CallDock tone="dark" isVideo={false} micMuted={false} onMore={no} onAudioOutput={no} onToggleMic={no} onEnd={no} /></div>,
  wallet: () => <Wallet />,
  preparing: () => <Pay stage="preparing" />, proving: () => <Pay stage="proving" />, sending: () => <Pay stage="sending" />, settled: () => <Pay stage="settled" />, failed: () => <Pay stage="failed" />,
  creating: () => <WalletCreation phase="deploying" step="Making the proof" blocked={null} alpha networkName="Aztec Alpha" onOpen={no} />,
  createfail: () => <WalletCreation phase="error" error="The node did not answer." blocked={null} alpha networkName="Aztec Alpha" onOpen={no} onCopyDetails={no} />,
  pin: () => <PinPrompt variant="overlay" onUnlock={no} onCancel={no} onCreatePin={no} />,
  onboarding: () => <LedgerChatOnboarding address={ANA} onComplete={no} />,
  picker: () => <div className="p-3 pt-10"><ExpressionPicker onEmoji={no} onSend={no} onClose={no} /></div>,
  stickers: () => <div className="p-3 pt-10"><ExpressionPicker initialTab="sticker" onEmoji={no} onSend={no} onClose={no} /></div>,
  callstab: () => <LedgerCallsTab callHistory={[{ id: '1', peerAddress: ANA, peerName: 'Ana', direction: 'incoming', missed: true, type: 'voice', timestamp: Date.now() - 60_000 }, { id: '2', peerAddress: LUIS, peerName: 'Luis', direction: 'outgoing', type: 'video', timestamp: Date.now() - DAY, duration: 65 }]} myAddress={HASH} contacts={[{ peerAddress: ANA, name: 'Ana' }]} onStartCall={no} onOpenChat={no} onNew={no} onSchedule={no} onKeypad={no} onFavorites={no} onScheduleCall={no} />,
  updates: () => <LedgerUpdatesTab myAddress={HASH} myName="Me" contacts={[{ peerAddress: ANA, name: 'Ana' }]} onOpenChat={no} />,
  composer: () => <LedgerUpdatesTab myAddress={HASH} myName="Me" contacts={[{ peerAddress: ANA, name: 'Ana' }]} onOpenChat={no} startComposer onComposerStarted={no} />,
  meeting: () => <div className="p-6 space-y-4">{[60, -1, -120].map((m) => <MeetingCard key={m} invite={{ v: 1, id: `m${m}`, title: 'Weekly call', startsAt: Date.now() + m * 60_000, durationMin: 30, kind: 'video' }} isMe={m > 0} peerName="Ana" />)}</div>,
  human: () => <div className="p-6"><HumanGateCard onPassed={no} /></div>,
  devices: () => <LinkedDevicesPanel address={ANA} onClose={no} />,
  phonelink: () => <PhoneLinkScreen invite={null as never} busy={false} onRoot={no as never} onCancel={no} onScanAgain={no} />,
  identity: () => <div className="p-6"><IdentityCard identity={null} wallet={ANA} verifiedSince="2026-12-01T00:00:00Z" large /></div>,
  offline: () => <OfflineScreen />,
  chaterror: () => <ChatError error={Object.assign(new Error('example'), { digest: '2a2a2a2a' })} reset={no} />,
  boundary: () => <GlobalErrorBoundary><Broken /></GlobalErrorBoundary>,
};

export default function BrandHarness() {
  const scene = new URLSearchParams(window.location.search).get('scene') ?? '';
  const island = scene.startsWith('island-') ? scene.slice(7) : null;
  return (
    <div className="min-h-[100dvh] w-full" style={{ background: 'var(--ld-canvas)' }} data-harness-ready="true">
      {island ? <Island what={island} /> : SCENES[scene]?.() ?? <p>{Object.keys(SCENES).join(' ')}</p>}
      <LiveActivityLayer />
    </div>
  );
}
