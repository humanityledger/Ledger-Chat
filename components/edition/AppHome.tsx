'use client';
import { useEffect } from 'react';
import { insideApp } from '@/lib/edition/play';

/**
 * The front page is about the whole site, payments included, and phones get it without the app's shell, so EditionGuard is not
 * there. Inside the Android app it opens the chat (lib/edition/play.ts).
 * A plain import on purpose: the texts of every page (lib/i18n/client.tsx) already bring that file, and asking for it with
 * import() made the browser download all of it, 0.5 KB more, on a page with 60 KB in total (scripts/ui/mobile-budget.mjs).
 */
export function AppHome() {
  useEffect(() => { if (insideApp()) window.location.replace('/chat'); }, []);
  return null;
}
