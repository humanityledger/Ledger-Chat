import type { MetadataRoute } from 'next';

/** Icons: the official Ledger Chat logo, "Dialogue" (3 Dec 2026). Same list as public/manifest.json. */

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Ledger Chat',
    short_name: 'Ledger Chat',
    // One description everywhere (store listings included), the README's own line (CLAUDE.md §1).
    description: 'Encrypted messages and private payments in one conversation.',
    // The identity stays the one it had (its first start_url). ?source=pwa tells this window from the Android app (lib/edition/play.ts).
    id: '/chat',
    start_url: '/chat?source=pwa',
    display: 'standalone',
    // V07 (18 Dec 2026): no orientation lock. It was only in this file, not in public/manifest.json,
    // and locked the installed app to portrait on tablets, foldables and computers too.
    background_color: '#FFF9F2',
    theme_color: '#FFF9F2',
    // Not 'finance': the site is a messenger first, and the Android app 1.0, which names this manifest, declares no financial features.
    categories: ['social', 'productivity', 'utilities'],
    // Ledger Chat in the system share sheet (9 Dec 2026). The service worker reads the share on the
    // device (public/sw.js); the words never reach the server (lib/chat/share-target.ts).
    share_target: {
      action: '/share-target',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: { title: 'title', text: 'text', url: 'url' },
    },
    // The Android app of Google Play is this site (android/). Naming it here lets a window ask Chrome whether it is installed
    // (lib/edition/play.ts); it is not what the browser offers to install.
    prefer_related_applications: false,
    related_applications: [{ platform: 'play', id: 'org.ledgerchat.app', url: 'https://play.google.com/store/apps/details?id=org.ledgerchat.app' }],
    icons: [
      { src: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      // Android adaptive icons crop to a circle or squircle: the mark sits inside the 80% safe zone.
      { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
      { src: '/brand/ledger-chat/logo/ledger-chat-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    shortcuts: [
      {
        name: 'Chat',
        short_name: 'Chat',
        description: 'Open encrypted P2P communications',
        url: '/chat',
      },
      {
        name: 'Communities',
        short_name: 'Communities',
        description: 'Open your communities',
        url: '/communities',
      },
      {
        name: 'Dashboard',
        short_name: 'Dashboard',
        description: 'Your account, computed on this device',
        url: '/dashboard',
      }
    ]
  };
}
