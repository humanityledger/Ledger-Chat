# iPhone Duo and the device renders of the landing

Written on 9 December 2026 (updated the same day: one render every degree, no shadow, and a film). Three changes: the hero shows Ledger Chat on an iPhone 18 Pro render that grows a little as the page scrolls; a new section after the hero opens an iPhone Duo as the page scrolls; and the chat itself is laid out for a foldable.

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
- **iPhone Duo section** (`components/landing/site/DuoFold.tsx`, copy in `lib/landing/chapters.ts`, `DUO`): the section pins for three screens of scroll and the fold follows it, closed for the first tenth, open for the last sixth. 181 renders, one every degree, without a shadow; each file is cropped to the phone and put back on the stage from its crop (`DUO_FOLD.crops`). The fold on screen eases towards the one the scroll asks for (`glide`, 90 ms), so a jump of the wheel still turns the phone through every render in between; each frame on screen is the nearest render alone, never a blend of two (a blend of renders a few degrees apart showed two phones while frames were still arriving; fixed 9 December 2026), and the canvas is drawn only when that render changes. The phone stays in the middle of the stage, large when closed on a tall phone screen and fitted to the width when open. Frames load only when the section comes near, six at a time (three on a slow link), the two ends first, then every 30th, 10th, 4th, 2nd degree and the rest, each decoded at the size the stage shows it; with Data Saver or on a 2G or 3G link, every other degree only. The decoded frames kept are bounded to about 240 MB of pixels, 120 MB on iOS and on devices with 4 GB or less (`decodeBudget`, `memoryCap`). The still picture gives way to the canvas at once, without a fade. Without JavaScript or with reduced motion nothing is pinned: the half-open render, with a description, and the three postures as a list.
- **What it costs:** the frames of one size, fetched only on the way to the section (the large ones at 1600 px on a wide screen, the small ones at 900 px elsewhere; sizes checked by `test/unit/landing/devices.test.ts`); half that on a slow link.
- **The film:** under the section, thirty seconds with the original score (`public/landing/duo/film.mp4`, 1920 x 1080): closed, opened like a book, the line where the list ends, and a private payment in the conversation. `scripts/landing/duo-film/short.py` draws it from the 181 frames. `preload="none"`: nothing is fetched until the reader presses play. The two-minute film of 9 December showed the app before the brand of 23 December and is described below.
- **The copy says only what the code does:** two panes split at the fold, and the call layout in laptop pose only where Safari reports the fold, which the section says next to it.

## A new design on the same renders (23 December 2026)

The generator only runs in a desktop browser, and it is not needed to change the screens. The displays of the renders carry no light (measured on nine frames: gain 1.00, offset 0), so a display is its picture seen in perspective. `scripts/landing/devices-src/duo-pose.json` says where each display is in each of the 181 frames: the right half does not move (0.07 px of error), and the left half turns on the hinge (0.05 px on the outside, 0.14 px on the inside; from 61 to 89 degrees and from 90 to 116 the angle was fitted by correlation, 0.80 to 0.99). To change the screens:

1. Edit `scripts/landing/devices-src/screens.html` and render `duo-inner.png` (951 x 669 at 2670 px wide) and `duo-cover.png` (466 x 678 at 3x) from it.
2. `python3 scripts/landing/duo_redress.py --frames <old frames> --old-inner <old.png> --old-cover <old.png>`, with the old ones from the same commit. It prints how much of each display still looks like the old screen.
3. `python3 scripts/landing/duo-film/short.py --score <the score>` for the film and its poster.

## Renders

Made on freeiphonemockup.com, whose terms allow commercial use of its PNG output, subject to the rights in the device designs and product names it shows. The page credits it and says that iPhone is a trademark of Apple Inc.

To make them again (for example after a new app screen in `scripts/landing/devices-src/screens.html`):

1. Render the two app screens (`duo-inner.png`, `duo-cover.png`) from `screens.html` and commit them: the capture script loads them from `main` on GitHub.
2. Open https://freeiphonemockup.com/ in a desktop browser, open the console, paste `scripts/landing/devices-capture.js` and leave the window at one size, in front, until `devices-capture.json` downloads (about six minutes; a hidden window draws nothing).
3. `python3 scripts/landing/devices.py --capture devices-capture.json` writes `public/landing/devices`, `public/landing/duo` and `lib/landing/devices.ts`, and puts the two iPhone 18 Pro renders in `scripts/landing/devices-src` (they are enough to rebuild the hero with `--hero-only`).

The generator crops every export to the phone's outline, so the crop moves from frame to frame. The capture script records the crop of every export (the export camera's view offset) and `devices.py` puts each frame back on the generator's canvas from it: the frames line up exactly, without image registration.

## The two-minute film (9 December 2026, replaced)

Two minutes, 1920 x 1080 at 30 frames a second: `public/landing/duo/film.mp4` (H.264, CRF 25, for the page, with the score at AAC 128 kb/s) from a master at CRF 17 (for X, with the score at AAC 256 kb/s). Sources in `scripts/landing/duo-film/`.

- **The score:** original, written for this film and synthesised in code by `scripts/landing/duo-film/score.py` (NumPy and SciPy only: no samples, loops or third-party recordings, so nothing to license). 96 BPM, so a bar is 2.5 s and the sections land on the film's cuts: a swell into the first frame, a glass-bell motif over pads for the closed phone (2.5 s), drums and bass from "Like a book" (12.5 s), a build into the payments (drop at 37.5 s), a breakdown for "Get paid with a code" (82.5 s), the rebuild for the call (95 s), a breath on the blank frames (107.5 s) and a final hit with a held chord under the end card (110 s). Am9, Fmaj9, Cadd9, G6, two bars each. Mastered to -14 LUFS integrated, true peak under -1 dBTP. To make it again: `python3 score.py score_raw.wav`, then measure with `ffmpeg -af ebur128`, apply the gain to -14 LUFS with `alimiter=limit=0.89` and mux it with `-c:v copy`.

- **What it shows:** the closed phone wakes and a chat is tapped (0–17 s); it opens like a book (the 181 fold renders) and the line where the list ends lights up on the fold; a message is typed and sent beside the private payment (to 32 s); one minute in the private wallet (32–92 s): the wallet opens from the rail, 40 cUSDC are sent to Jonas (amount, pasted address, review, proof on the device, network, confirmed), the panel closes as the chat closes it after a payment, then Activity, an incoming payment and the Receive code; the phone is folded like a laptop on a call (picture above, controls below, 93–108 s); it closes, and the end card names ledgerchat.org. The captions use the section's own sentences and white cards for the wallet; the laptop caption says the layout needs the Viewport Segments flag.
- **The wallet minute is the real panel:** `wallet/` bundles `ZkWalletPanel` and its children from `components/` with esbuild, the app's own stylesheets and a Tailwind build of the repo's classes, so every card, sheet, stage and animation is the one in the chat. Packages the panel does not need on screen are shims (`wallet/shims/`: icons, motion on the Web Animations API, toasts, QR), and `useAztecWallet` is a stand-in with a fixed state. `wrender.py` films it in Chromium on a virtual clock (every animation paused and stepped to the frame's time), 2663 x 1873 px, the inner display's size; `index.html` draws those frames on the open phone.
- **How it is drawn:** `index.html` draws any moment of the film (`render(t)`); `render.py` films it, ten seconds per file, and joins the files. The fold and the laptop movement use rendered frames; where the phone is held still, a plate (the phone with a black and with a white screen) is shown and the screen is composited on it in WebGL: black plate + (white − black) × screen, so the glass, its reflections and the rounded corners come from the render and nothing stands out of the frame.
- **Calibration:** to place the screen, the generator rendered each pose once more with a texture of dots (red, green and blue corner dots in each half). `calib.py` finds the dots and fits one homography per surface (the laptop has two, which meet at the fold to within a pixel), from texture to picture, with sub-pixel error.
- **Book ⇄ laptop:** the laptop pose is filmed from a higher camera, so the two outlines never match; the change is a short dip through the background rather than a cross-dissolve that would show two phones at once.
- **Not shown as real:** the wallet's balances, addresses, history and the payment are film data in the stand-in (no transaction was sent); the call is drawn for the film (Jonas's avatar, as when the camera is off); the typed message is drawn in the app's style. All match what the chat does; none is a screen recording of a signed-in session.

## Not done

- No real iPhone Duo: the layouts were checked in Chromium at the Duo's sizes (device class, rail, list width and Back at 951, 669, 382 px, and against an iPhone in desktop-site mode and the largest iPhone in landscape), and the Viewport Segments rules against the WebKit description, not on the device. The chat itself was not opened signed in; the check used the chat's own classes on the landing's stylesheet.
- The Device Posture API is not used. The width already tells the outer display from the inner one, and a fully open phone and a closed one both report `continuous`.
- es, de, ru and zh are machine translations.
