'use client';
/** What only the web shows: the site's footer and links that lead out of the messaging edition (lib/edition/play.ts). A server component can use it. */
import React from 'react';
import { useMoneyInApp } from './useMoneyInApp';

export function WebOnly({ children }: { children: React.ReactNode }) {
  return useMoneyInApp() ? <>{children}</> : null;
}
