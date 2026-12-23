"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { WifiOff } from "lucide-react";
import { useDisconnect } from 'wagmi';
import { useRouter } from 'next/navigation';
import { useT } from '@/lib/i18n/client';

/** Shown over everything while the browser has no network, on ink with the cipher (docs/design/BRAND.md). It leaves by itself. */
export function OfflineScreen() {
  const t = useT();
  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="brand-cipher-ink fixed inset-0 z-[9999] flex flex-col items-center justify-center px-6 text-center select-none"
    >
      <span className="grid h-[72px] w-[72px] place-items-center rounded-[22px] bg-[#c8fa00] text-[#141900]" aria-hidden="true">
        <WifiOff size={30} strokeWidth={1.9} />
      </span>
      <h1 className="mt-7 text-[40px] md:text-[52px] text-[#fff9f2] font-display font-normal leading-[1.06] tracking-[-0.045em]">{t("You are offline")}</h1>
      <p className="mt-4 max-w-[360px] text-[16px] leading-relaxed text-[#d3d4ce]">{t("Ledger Chat comes back on its own when your connection does. Your wallet was disconnected in the meantime.")}</p>
    </motion.div>
  );
}

/**
 * Drop this anywhere in your tree (e.g. layout.tsx) to get automatic offline detection.
 */
export function OfflineDetector() {
    const [isOffline, setIsOffline] = useState(false);
    const { disconnect } = useDisconnect();
    const router = useRouter();

    useEffect(() => {
        const handleOffline = () => {
            setIsOffline(true);
            disconnect();
            router.push('/');
        };
        const handleOnline = () => setIsOffline(false);

        // Check initial state
        if (!navigator.onLine) {
            handleOffline();
        }

        window.addEventListener("offline", handleOffline);
        window.addEventListener("online", handleOnline);
        return () => {
            window.removeEventListener("offline", handleOffline);
            window.removeEventListener("online", handleOnline);
        };
    }, [disconnect, router]);

    return (
        <AnimatePresence>
            {isOffline && <OfflineScreen />}
        </AnimatePresence>
    );
}

