'use client';
/** The edition of this tab (lib/edition/play.ts) in React. The server draws the web edition; the browser corrects it before it is seen. */
import React, { useState, useSyncExternalStore } from 'react';
import { insideApp, moneyInApp, onEdition } from '@/lib/edition/play';

export const useMoneyInApp = (): boolean => useSyncExternalStore(onEdition, moneyInApp, () => true);
/** True only in the Android app. In a country with the chat only, a browser still reads the whole site. */
export const useInsideApp = (): boolean => useSyncExternalStore(onEdition, insideApp, () => false);

/** A money screen that is never drawn in the messaging edition, whoever asks for it. */
export function moneyOnly<P extends object>(Screen: React.ComponentType<P>): React.ComponentType<P> {
  return function MoneyOnly(props: P) { return useMoneyInApp() ? <Screen {...props} /> : null; };
}

/** useState for "is this money sheet open?". In the messaging edition it stays closed. */
export function useMoneySheet(): [boolean, React.Dispatch<React.SetStateAction<boolean>>] {
  const [open, setOpen] = useState(false);
  return [useMoneyInApp() && open, setOpen];
}
