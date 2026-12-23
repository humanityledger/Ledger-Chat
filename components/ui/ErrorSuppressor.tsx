"use client";

import { useEffect } from "react";
import { installErrorCapture } from "@/lib/support/diagnostics";

export function ErrorSuppressor() {
    // The last errors of this tab, redacted and kept only in this tab, for «Add technical data» when the
    // person reports a problem (design 282, lib/support/diagnostics.ts). Nothing is sent from here.
    useEffect(() => installErrorCapture(), []);

    useEffect(() => {
        // Suppress WalletConnect Origin Error 3000 in Next.js Dev Overlay
        const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
            if (
                event.reason?.message?.includes("WebSocket connection closed abnormally") ||
                event.reason?.message?.includes("origin not allowed")
            ) {
                // Prevent the Next.js development overlay from hijacking the screen
                event.preventDefault();
                console.warn("[AppKit] Suppressed Origin Error: Ensure localhost is whitelisted in Reown Dashboard.");
            }
        };

        window.addEventListener("unhandledrejection", handleUnhandledRejection);
        return () => window.removeEventListener("unhandledrejection", handleUnhandledRejection);
    }, []);

    return null;
}

