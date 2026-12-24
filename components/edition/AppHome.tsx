'use client';
import { useEffect } from 'react';

/**
 * The front page is about the whole site, payments included, and phones get it without the app's shell, so EditionGuard is not
 * there. Inside the Android app it opens the chat (lib/edition/play.ts). Only Android downloads the question.
 */
export function AppHome() {
  useEffect(() => {
    if (!/Android/i.test(navigator.userAgent)) return;
    void import('@/lib/edition/play').then(({ insideApp }) => { if (insideApp()) window.location.replace('/chat'); });
  }, []);
  return null;
}
