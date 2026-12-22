# Liquid glass: one drop for every tab bar

22 December 2026, asked for by the operator ("the best liquid glass in all of Ledger Chat, in every tab"). The post on X given as the reference could not be read by the tools used, so this follows what he wrote and the iOS 26 tab bar.

## What there is

| Piece | File |
|---|---|
| Materials: bars, dock, composer, sheets, cards | `app/glassmorphism.css` |
| Light, press, springs, switches, the drop, the levels | `app/liquid-glass.css` |
| The drop of every tab bar | `components/ui/GlassTabs.tsx` |
| Its physics and optics, without the DOM | `lib/ui/liquid.ts` |
| The bend of the light at its rim | `lib/ui/refraction.ts` |
| How much glass a device draws | `lib/ui/glass-tier.ts`, `components/ui/LiquidGlassFx.tsx` |

Two bars keep their own capsule: the emoji panel, which follows the panes under the finger, and the private wallet, a protected design.

## Rules

- A new tab bar is a `GlassTabs`. `test/unit/ui/glass-tabs.dom.test.ts` fails if a component draws its own.
- `backdrop-filter` only on a few floating surfaces, never on rows of a list, and none on the drop.
- Nothing runs at rest. While the drop moves: one element, no layout read per frame.
- `tone="ink"` where the open tab is dark. `drag={false}` where the bar scrolls sideways or wraps.
- Reduce Motion, Reduce Transparency and forced colours have their own answer in the CSS.

## Why the refraction is on a copy

`backdrop-filter: url()` works only in Chromium. An SVG filter on the element itself is drawn by Safari too, so the drop holds an enlarged copy of the labels and bends that. The middle of the map is flat: a displacement map takes the nearest pixel, and bent letters look jagged.

## Verify

```bash
npx vitest run test/unit/ui test/unit/chat/dock-lens.test.ts test/unit/chat/liquid-glass.test.ts
node scripts/ui/glass-tabs.mjs http://localhost:3100 glass-shots   # a build with NEXT_PUBLIC_E2E_HARNESS=1
```

The workflow "Settings in WebKit" runs the second one in WebKit and Chromium, and scrolls a list under the glass at each level. On 22 December 2026, milliseconds per frame (median):

| Engine, device | solid | lite | full |
|---|---|---|---|
| WebKit, iPhone 15 | 51 | 52 | 53 |
| WebKit, iPad Pro 11 | 84 | 84 | 84 |
| WebKit, 1440 px | 27 | 28 | 27 |
| Chromium, Pixel 7, 320 px and 1440 px | 16.7 | 16.7 | 16.7 |

That machine has no graphics card, so WebKit is slow there with and without glass: the figures say the glass adds almost nothing on it, not how a phone feels. Real phones: not verified.
