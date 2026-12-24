"use client";
import dynamic from 'next/dynamic';
import { retryImport } from '@/lib/errors/retry-import';
import { TuringShieldGate } from '@/components/auth/TuringShieldGate';
import { useVisitBeacon } from '@/lib/stats/useVisitBeacon';
import { ChatEngineProvider } from '@/context/ChatEngineProvider';
import { KeyboardViewport } from '@/components/layout/KeyboardViewport';
import { BootWait } from '@/components/layout/BootWait';
import { useEffect, useState } from 'react';
import { DeviceChecks } from '@/components/system/DeviceChecks';

// /chat?debug=delivery shows this browser's delivery events (lib/xmtp/diag.ts), for a report.
const DeliveryDebugPanel = dynamic(() => import('@/components/chat/DeliveryDebugPanel'), { ssr: false });
function useDebugDelivery() {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(new URLSearchParams(window.location.search).get('debug') === 'delivery'); }, []);
  return on;
}

// Test builds only (NEXT_PUBLIC_E2E_HARNESS=1, inlined at build): /chat?e2e=settings mounts Settings
// alone for the WebKit and Chromium test (scripts/ui/settings-webkit.mjs). Absent from production.
const E2E = process.env.NEXT_PUBLIC_E2E_HARNESS === '1';
const SettingsHarness = E2E ? dynamic(() => import('@/components/chat/e2e/SettingsHarness'), { ssr: false }) : null;
// /chat?e2e=payments: the two-session payment flow (scripts/ui/payments-e2e.mjs).
const PaymentsHarness = E2E ? dynamic(() => import('@/components/chat/e2e/PaymentsHarness'), { ssr: false }) : null;
// /chat?e2e=r8: R8 between two real browsers on the test network (scripts/ui/r8-two-browser.mjs).
const R8Harness = E2E ? dynamic(() => import('@/components/chat/e2e/R8Harness'), { ssr: false }) : null;
// /chat?e2e=oxide: a payment of zero through Oxide with a live enclave (scripts/ui/oxide-browser.mjs).
const OxideHarness = E2E ? dynamic(() => import('@/components/chat/e2e/OxideHarness'), { ssr: false }) : null;
// /chat?e2e=chatlist and /chat?e2e=conversation: the Chats list and a conversation from fixtures, for
// the design pass and its screenshots (scripts/ui/screenshots.mjs).
const ChatListHarness = E2E ? dynamic(() => import('@/components/chat/e2e/ChatListHarness'), { ssr: false }) : null;
// /chat?e2e=group (&view=info): a group chat and its info sheet from fixtures (designs 106 and 107).
const GroupHarness = E2E ? dynamic(() => import('@/components/chat/e2e/GroupHarness'), { ssr: false }) : null;
// /chat?e2e=communities (&view=create-channels|channels|request-sent): create a community and ask to join one (119, 130, 131, 134).
const CommunitiesHarness = E2E ? dynamic(() => import('@/components/chat/e2e/CommunitiesHarness'), { ssr: false }) : null;
// /chat?e2e=support and /chat?e2e=operator: Support and the operator panel, API answered by the test (16 Dec 2026).
const GlassHarness = E2E ? dynamic(() => import('@/components/chat/e2e/GlassHarness'), { ssr: false }) : null;
// /chat?e2e=gifts&as=ana: the gifts between two people, on a chain in memory (scripts/ui/gifts-e2e.ts, 22 Dec 2026).
const GiftsHarness = E2E ? dynamic(() => import('@/components/chat/e2e/GiftsHarness'), { ssr: false }) : null;
// /chat?e2e=brand&scene=<name>: calls, the island and the wallet, for scripts/ui/brand-audit.mjs.
const BrandHarness = E2E ? dynamic(() => import('@/components/chat/e2e/BrandHarness'), { ssr: false }) : null;
const SupportHarness = E2E ? dynamic(() => import('@/components/chat/e2e/SupportHarness'), { ssr: false }) : null;
// Decided during render, not in an effect: TuringShieldGate's effect would run first and send a
// visitor without a session to /connect before an effect here could switch.
const harnessName = () => (E2E && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('e2e') : null);
const harnessOn = () => harnessName() === 'settings';

// The same mark as the PIN check before it and the channel screen after it (BootMark).
function ChatLoading() {
  // V04/V11: a chat that takes long to download says so after 12 s, with Reload (BootWait).
  return (
    <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center bg-white md:bg-[#f9f3ea]">
      <BootWait label="Opening Ledger Chat" />
    </div>
  );
}

const LedgerChat = dynamic(
  () => retryImport(() => import('@/components/terminal/LedgerChatV2')).then(m => ({ default: m.LedgerChat })),
  {
    ssr: false,
    loading: () => <ChatLoading />,
  }
);

/**
 * The chat surface: everything /chat used to render. ChatKeepAlive mounts it from the root layout
 * so a live call (its engine is inside LedgerChat) survives leaving /chat; off /chat it is hidden
 * and the call shows in the floating window or the island.
 */
export function ChatSurface({ visible, onRequestVisible }: { visible: boolean; onRequestVisible: () => void }) {
  // Counts this browser once a day for the live map on the landing page (lib/stats).
  useVisitBeacon();
  const debugDelivery = useDebugDelivery();
  if (SettingsHarness && harnessOn()) return <SettingsHarness />;
  if (PaymentsHarness && harnessName() === 'payments') return <PaymentsHarness />;
  if (R8Harness && harnessName() === 'r8') return <R8Harness />;
  if (OxideHarness && harnessName() === 'oxide') return <OxideHarness />;
  if (ChatListHarness && (harnessName() === 'chatlist' || harnessName() === 'conversation')) return <ChatListHarness view={harnessName() as 'chatlist' | 'conversation'} />;
  if (GiftsHarness && harnessName() === 'gifts') return <GiftsHarness />;
  if (GroupHarness && harnessName() === 'group') return <GroupHarness />;
  if (CommunitiesHarness && harnessName() === 'communities') return <CommunitiesHarness />;
  if (GlassHarness && harnessName() === 'glass') return <GlassHarness />;
  if (BrandHarness && harnessName() === 'brand') return <BrandHarness />;
  if (SupportHarness && (harnessName() === 'support' || harnessName() === 'operator')) return <SupportHarness view={harnessName() as 'support' | 'operator'} />;
  return (
    // Browser features, clock and storage (designs 294, 299, 300): components/system/DeviceChecks.
    <DeviceChecks active={visible}>
    <TuringShieldGate>
      {/* Only the chat on screen follows the keyboard; hidden, it must not resize other pages. */}
      {visible && <KeyboardViewport />}
      {debugDelivery && <DeliveryDebugPanel />}
      <ChatEngineProvider>
        {/* Ledger Chat is a workspace: it fills the window on every screen, edge to edge, with
            hairlines between its columns (21 November 2026). The floating rounded card on a grey
            field (18 November 2026) read as a consumer app; a full-bleed frame is what people who
            work in a messenger all day expect, and it gives the conversation the width. */}
        <div
          data-chat-page="true"
          className="relative flex flex-col w-full h-full flex-1 min-h-0 overflow-hidden bg-white"
          style={{ height: '100%', minHeight: '100%', flex: '1 1 0%' }}
        >
          <div data-glyph-anchor className="relative z-[1] flex flex-col w-full h-full flex-1 min-h-0">
            <LedgerChat forceAutoInit={true} surfaceVisible={visible} onRequestVisible={onRequestVisible} />
          </div>
        </div>
      </ChatEngineProvider>
    </TuringShieldGate>
    </DeviceChecks>
  );
}
