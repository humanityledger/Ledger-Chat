# iPhone Duo and the device renders of the landing

Written on 9 December 2026. Three changes: the hero shows Ledger Chat on an iPhone 18 Pro render that grows a little as the page scrolls; a new section after the hero opens an iPhone Duo as the page scrolls; and the chat itself is laid out for a foldable.

## The phone

iPhone Duo arrived on 23 October 2026 with Safari 27.1. Its viewports, in CSS pixels (WebKit, "WebKit Features for Safari 27.1"):

| Display | Width | Notes |
|---|---|---|
| Outer, portrait | 382 | A phone |
| Outer, landscape | 594 | A phone |
| Inner, portrait (one tab) | 669 | Fold across the middle, laptop pose |
| Inner, landscape (one tab) | 951 | Fold down the middle, book pose |
| Inner, two windows side by side | 385 | A phone, twice |

Safari 27.1 also has the Device Posture API and the Viewport Segments API, both behind feature flags and off by default (Settings, Apps, Safari, Advanced, Feature Flags). With Viewport Segments on, `horizontal-viewport-segments: 2` matches the book pose and `vertical-viewport-segments: 2` the laptop pose; `env(viewport-segment-*)` gives each half's edges.

## The chat on a foldable

| Where | What the chat does | Where in the code |
|---|---|---|
| Outer display, inner display in portrait, two windows | One pane, as on any phone | `html[data-hl-device="phone"]`, unchanged |
| Inner display in landscape, 951 px | The rail, then the list and the conversation side by side; the list ends at the middle of the screen, which is the fold | `TWO_PANES_FROM` in `components/terminal/LedgerChatV2.tsx` |
| The same, with Viewport Segments on | The list ends exactly where the left half ends (only where the two panes show: from 900 px and not on a phone, so a narrower foldable keeps one full-width pane) | `app/glassmorphism.css`, section 1b |
| A call in laptop pose, with Viewport Segments on | The picture on the upright half, the controls on the half lying flat | `data-hl-call-stage`, `data-hl-call-dock`, `app/glassmorphism.css` |

Two rules made this possible:

1. **The inner display is not a phone.** The device class comes from the physical screen (`app/layout.tsx`, `lib/layout/mobileViewport.ts`). A touch screen with a short side under 768 px was always a phone, so the 669 x 951 inner display was one: one pane and no rail at any width. Now a touch screen with a short side of 600 to 699 px, a long side of at least 900 px and a layout from 900 px up to its long side (plus 60) is a tablet. Phones (short side under 450), iPads (from 744) and a phone in desktop-site mode (980 px laid out on a screen 852 px long) keep their class; `test/unit/landing/devices.test.ts` checks each of them.
2. **Two panes from 900 px instead of 1024.** From 900 to 1023 px the list is `calc(50vw - 76px)` wide, so with the 76 px rail it ends at the middle. From 1024 px it is 384 px, as before. This also applies to any window 900 to 1023 px wide on a computer, which now shows two panes instead of one. The phone guard covers the new `min-[900px]` classes, so a phone still never shows two panes.

## The landing

- **Hero:** the conversation is drawn on the display of an iPhone 18 Pro render (Black, 3/4 view), through a mask taken from the render itself, so the render's own Dynamic Island and frame stay in front of the app. On screens from 981 px the phone grows by up to 12 % over the first screen of scroll, from its bottom edge, so it never covers the switch below it. `PhotoMockup` takes the render like a photo (`lib/landing/devices.ts`), with a large copy for the zoom.
- **iPhone Duo section** (`components/landing/site/DuoFold.tsx`, copy in `lib/landing/chapters.ts`, `DUO`): the section pins for three screens of scroll and the fold follows it, closed for the first tenth, open for the last sixth. 91 renders, one every 2 degrees; while the page moves the angle is a crossfade of the two renders around it, at rest the nearest render alone. The phone stays in the middle of the stage, large when closed on a tall phone screen and fitted to the width when open. Frames load only when the section comes near, the two ends first; with Data Saver or on a 2G or 3G link, every other frame only. At most 24 are decoded at a time. Without JavaScript or with reduced motion nothing is pinned: the half-open render, with a description, and the three postures as a list.
- **What it costs:** 5.7 MB of frames at 1600 px wide (the large stage) or 2.8 MB at 900 px, fetched only on the way to the section; half that on a slow link.
- **The copy says only what the code does:** two panes split at the fold, and the call layout in laptop pose only where Safari reports the fold, which the section says next to it.

## Renders

Made on freeiphonemockup.com, whose terms allow commercial use of its PNG output, subject to the rights in the device designs and product names it shows. The page credits it and says that iPhone is a trademark of Apple Inc.

To make them again (for example after a new app screen in `scripts/landing/devices-src/screens.html`):

1. Render the two app screens (`duo-inner.png`, `duo-cover.png`) from `screens.html` and commit them: the capture script loads them from `main` on GitHub.
2. Open https://freeiphonemockup.com/ in a desktop browser, open the console, paste `scripts/landing/devices-capture.js` and leave the window at one size until `devices-capture.json` downloads (about five minutes).
3. `python3 scripts/landing/devices.py --capture devices-capture.json` writes `public/landing/devices`, `public/landing/duo` and `lib/landing/devices.ts`, and puts the two iPhone 18 Pro renders in `scripts/landing/devices-src` (they are enough to rebuild the hero with `--hero-only`).

The generator crops every export to the phone's outline, so the crop moves from frame to frame. The capture script records the crop of every export (the export camera's view offset) and `devices.py` puts each frame back on the generator's canvas from it: the frames line up exactly, without image registration.

## Not done

- No real iPhone Duo: the layouts were checked in Chromium at the Duo's sizes (device class, rail, list width and Back at 951, 669, 382 px, and against an iPhone in desktop-site mode and the largest iPhone in landscape), and the Viewport Segments rules against the WebKit description, not on the device. The chat itself was not opened signed in; the check used the chat's own classes on the landing's stylesheet.
- The Device Posture API is not used. The width already tells the outer display from the inner one, and a fully open phone and a closed one both report `continuous`.
- es, de, ru and zh are machine translations.
