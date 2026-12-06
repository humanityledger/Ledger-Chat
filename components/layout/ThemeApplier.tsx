"use client";

import { useEffect } from "react";

/**
 * Keeps the page in the light base the whole app is designed on.
 *
 * It used to read a `theme` setting ('brutalist', 'monochrome', 'neon_void', 'terminal') and add a
 * theme-<name> class to <html>. No screen could change that setting and no stylesheet styled those
 * classes, so the setting was retired with the other settings that did nothing (6 Dec 2026,
 * scripts/settings/audit.mjs). What it really did, keep <html> light and never dark, stays.
 */
export function ThemeApplier() {
    useEffect(() => {
        const html = document.documentElement;
        html.classList.remove('theme-brutalist', 'theme-monochrome', 'theme-neon_void', 'theme-terminal', 'dark');
        html.classList.add('light');
    }, []);

    return null;
}
