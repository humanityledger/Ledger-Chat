'use client';
import { useSyncExternalStore } from 'react';
import { chatOnlyHere, currentEdition, onEdition } from './play';

/** True where nothing about money is shown: the Android app of Google Play, and a country with the chat only (lib/edition/play.ts). */
export function usePlayEdition(): boolean {
  return useSyncExternalStore(onEdition, () => currentEdition() === 'play', () => false);
}

/** True only in the app: its pages are fewer. In a browser the whole site can be read, whatever the country. */
export function useInsidePlayApp(): boolean {
  return usePlayEdition() && !chatOnlyHere();
}
