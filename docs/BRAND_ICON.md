# Ledger Chat logo ("Dialogue") and app icons

Status: 23 December 2026 (unchanged since 3 December: the logo keeps its own ink and gold; the rest of the product follows `docs/design/BRAND.md`). Official logo of Ledger Chat, chosen by the operator.
The Humanity Ledger world map (`/worldmap.png`, `HLLogo` with the default label) stays the
company's mark; "Dialogue" is the app's.

## Masters

`public/brand/ledger-chat/logo/`:

| File | What |
| --- | --- |
| `ledger-chat-icon.svg` | Main icon, light (outline 4.6, gold gradient), full-bleed square |
| `ledger-chat-icon-dark.svg` | Dark version |
| `ledger-chat-icon-small.svg` | 32 px and below: outline 6.6, flat gold `#DDAB3D` |
| `ledger-chat-icon-maskable.svg` | Mark at 68 %, inside the Android 80 % safe zone |
| `ledger-chat-mark.svg`, `ledger-chat-mark-dark.svg` | Mark without background |

Geometry: grid 100 × 100; bubbles 48 × 38, radius 12, offset 22 on the diagonal, tail 11 grown
from the straight bottom edge, tip rounded (2.2). The same paths live in
`components/shared/LedgerChatLogo.tsx` (the in-app logo, drawn as vector).

## Raster files

Each PNG is rendered by Chromium from its SVG **at its own pixel size** (never scaled down from a
larger PNG). Home screen icons are opaque, because iOS fills transparent pixels with black.

| File | Size | Master | Corners |
| --- | --- | --- | --- |
| `public/apple-touch-icon.png`, `app/apple-icon.png` | 180 | icon | square (iOS rounds) |
| `public/icon-192.png`, `public/icon-512.png`, `public/icons/icon-192x192.png` | 192, 512 | icon | square |
| `public/icon-maskable-192.png`, `public/icon-maskable-512.png` | 192, 512 | icon-maskable | square |
| `public/favicon-32x32.png`, `public/favicon.png`, `public/favicon-16x16.png` | 32, 16 | icon-small | rounded 22.37 %, transparent |
| `public/favicon.ico` | 16, 32, 48 | icon-small | rounded |
| `public/favicon.svg`, `app/icon.svg` | vector | icon-small | rounded |
| `app/icon.png` | 192 | icon | rounded |
| `public/boot-mark.webp` | 112 | icon-small | square (CSS rounds) |
| `public/brand/ledger-chat/logo/*-1024.png` | 1024 | each | icons rounded 22.37 % with transparent corners (previews for the brand page and press); marks as drawn |

After changing any icon, bump `VERSION` in `public/sw.js` so installed apps fetch the new files.
`test/unit/brand/ledger-chat-logo.test.ts` checks sizes, opacity, manifests and where it is drawn.
