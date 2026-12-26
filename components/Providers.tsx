"use client";


import { LanguageProvider } from "@/lib/i18n/LanguageContext";
import { State } from "wagmi";
import { SettingsProvider } from "@/context/SettingsContext";
import { AppProvider } from "@/components/AppContext";
import ClientWeb3Provider from '@/components/ClientWeb3Provider';

import { SessionProvider } from "next-auth/react";
import { WalletConnectionBridge } from "@/components/providers/WalletConnectionBridge";
import { WalletWindowNotice } from "@/components/providers/WalletWindowNotice";
import { MotionConfig } from "framer-motion";

export default function Providers({ children, initialState, cookies }: { children: React.ReactNode, initialState?: State, cookies?: string | null }) {
    return (
        <SessionProvider refetchOnWindowFocus={false}>
            <AppProvider>
                <ClientWeb3Provider cookies={cookies || null}>
                    <SettingsProvider>
                        <LanguageProvider>
                            {/* Only Ledger Chat ships: no market websocket (it opened a Binance stream for every visitor), World ID or BSV providers. */}
                            <WalletConnectionBridge />
                            <WalletWindowNotice />
                            {/* Every framer-motion animation follows the system's Reduce Motion setting:
                                movement (transform, layout) is skipped and fades stay. */}
                            <MotionConfig reducedMotion="user">{children}</MotionConfig>
                        </LanguageProvider>
                    </SettingsProvider>
                </ClientWeb3Provider>
            </AppProvider>
        </SessionProvider>
    );
}

