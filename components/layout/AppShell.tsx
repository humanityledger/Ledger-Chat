'use client';
/**
 * The app's shell: providers (account, wallet, settings, language), the gates and the fixed layers. It
 * lives apart from app/layout.tsx since 22 Dec 2026 so that the phone landing, which does not draw it,
 * does not download it either: 434 KB of wallet connection alone. Loaded by AppShellLoader.
 */
import type { ReactNode } from 'react';
import Providers from '@/components/Providers';
import { ClientLayout } from '@/components/layout/ClientLayout';
import { PlayWords } from '@/components/layout/PlayGate';
import { CookieProvider } from '@/components/privacy/CookieContext';
import { ErrorSuppressor } from '@/components/ui/ErrorSuppressor';
import LiquidGlassFx from '@/components/ui/LiquidGlassFx';
import { MobileEnforcer } from '@/components/layout/MobileEnforcer';
import { LiveActivityLayer } from '@/components/activities/LiveActivityLayer';
import { ClientOverlays } from '@/components/layout/ClientOverlays';
import { GlobalErrorBoundary } from '@/components/ui/GlobalErrorBoundary';

export default function AppShell({ cookies, children }: { cookies: string | null; children: ReactNode }) {
  return (
    <PlayWords>
      {/* 29 Nov 2026: no scroll progress line anywhere on the domain, by the owner's decision. */}
      <LiveActivityLayer />
      <Providers cookies={cookies}>
        <GlobalErrorBoundary>
          <MobileEnforcer>
            <ClientLayout>
              <CookieProvider>
                <ErrorSuppressor />
                <LiquidGlassFx />
                {children}
                {/* Toasts are drawn by the island (components/activities/ToastBridge.tsx). */}
                <ClientOverlays />
              </CookieProvider>
            </ClientLayout>
          </MobileEnforcer>
        </GlobalErrorBoundary>
      </Providers>
    </PlayWords>
  );
}
