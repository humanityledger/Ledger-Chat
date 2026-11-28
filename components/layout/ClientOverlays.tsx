"use client";

/**
 * ClientOverlays  thin "use client" wrapper so we can use dynamic({ ssr: false })
 * for decorative / utility components without polluting the Server Component layout.
 *
 * Rules:
 *  - This file MUST stay "use client"
 *  - No state, no hooks, just lazy-loaded overlays
 */

import dynamic from 'next/dynamic';

const ClientFortress  = dynamic(() => import("@/components/ui/ClientFortress").then(m => m.ClientFortress),   { ssr: false });
const OfflineDetector = dynamic(() => import("@/components/ui/OfflineScreen").then(m => m.OfflineDetector),  { ssr: false });
const GlobalSettingsModal = dynamic(() => import("@/components/shared/GlobalSettingsModal").then(m => m.GlobalSettingsModal), { ssr: false });
const SettingsEnforcer = dynamic(() => import("@/components/providers/SettingsEnforcer").then(m => m.SettingsEnforcer), { ssr: false });
const PWAInstallBanner = dynamic(() => import("@/components/mobile/PWAInstallBanner").then(m => m.PWAInstallBanner), { ssr: false });

// 29 Nov 2026: the AztecNoise grain overlay is gone. It was a fixed full-screen layer with
// mix-blend-mode: overlay over an animated SVG feTurbulence texture three times the viewport (desktop
// only, md:animate). At 4% opacity it was invisible, but it made the browser re-blend the whole page
// on every scroll and every animation step: the "ledgerchat.org is very slow on PC" report.
export function ClientOverlays() {
  return (
    <>
      <SettingsEnforcer />
      <OfflineDetector />
      <ClientFortress />
      <GlobalSettingsModal />
      <PWAInstallBanner />
    </>
  );
}
