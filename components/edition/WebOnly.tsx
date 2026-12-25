'use client';
/** What the Android app leaves out: the site's footer and links to pages it does not open (lib/edition/pages.ts). A browser in a country with the chat only still reads the whole site. A server component can use it. */
import React from 'react';
import { useInsideApp } from './useMoneyInApp';

export function WebOnly({ children }: { children: React.ReactNode }) {
  return useInsideApp() ? null : <>{children}</>;
}
