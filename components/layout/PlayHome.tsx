'use client';
import { useEffect } from 'react';
import { chatOnlyHere, currentEdition, knownEdition, onEdition } from '@/lib/platform/play-edition';

/** The front page of the site is about the site. Inside the Android app it opens the chat (lib/platform/play-edition.ts). */
export function PlayHome() {
  useEffect(() => {
    const go = () => { if (knownEdition() === 'play' && !chatOnlyHere()) window.location.replace('/chat'); };
    const off = onEdition(go);
    currentEdition(); go();
    return off;
  }, []);
  return null;
}
