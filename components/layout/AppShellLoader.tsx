'use client';
/** Splits the shell into its own chunks: rendered on the server as before, downloaded only where it is drawn. */
import dynamic from 'next/dynamic';

export const AppShellLoader = dynamic(() => import('@/components/layout/AppShell'));
