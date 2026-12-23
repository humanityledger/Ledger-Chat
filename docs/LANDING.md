# Landing page

## One tree

Since 21 November 2026 `/` renders one tree for every screen (`components/landing/site`): a server-rendered page with a
few client islands and native scrolling. The separate phone landing of 19 November and the immersive one are retired.

Only the document shell differs by device (`lib/landing/device.ts`, `middleware.ts`): on a phone the root layout mounts none
of the app's fixed layers or providers, and links into the app are full page loads. Next 15.5 replaces the page's `Vary` with
its own, so since 16 December 2026 `/` is `Cache-Control: private` (`next.config.js`): browsers keep it, shared caches do not.

## Rules, and what holds them

- **Scrolling:** native. Passive listeners only, no fixed body, no nested scroller. What moves is read first and written after.
- **Motion:** transform and opacity. None with reduced motion, and the page still shows the end of each story.
- **Media:** the hero picture is WebP with `fetchpriority="high"`; every other picture is lazy. The frames of the folding phone
  start after the page has loaded, at the size the screen needs, and are decoded in a worker.
- **Scripts:** an island never brings the app with it (`test/unit/landing/weight.test.ts`).
- **Copy:** all text comes from `lib/landing/content.ts` and `lib/landing/chapters.ts`.

## Budgets

Set on 23 December 2026 to the page there is, a little above what it measured that day, so that a check turns red when the
landing gets worse. The ones before were for the phone landing retired in November and had been red since.

| What | Where | Budget | Before |
|---|---|---|---|
| JavaScript of the page, gzip, without the framework | `scripts/ui/mobile-budget.mjs` | 60 KB | 60 KB |
| CSS, gzip | `scripts/ui/mobile-budget.mjs` | 68 KB | 25 KB |
| Hero picture, its largest file for a phone | `scripts/ui/mobile-budget.mjs` | 60 KB | 120 KB |
| Largest paint, simulated phone | `lighthouserc.mobile.json` | 4 s | 2 s |
| Performance | `lighthouserc.mobile.json` | 0.85 | 0.95 |
| Blocked time, layout shift, contrast, accessibility | `lighthouserc.mobile.json` | 100 ms, 0.02, all, 0.95 | the same |
| Scroll on an iPhone 15 (WebKit), 95th percentile between frames | `scripts/ui/landing-webkit.mjs` | 2.5 times the same scroll with the page hidden, 40 ms at least; the middle of five passes | 28.5 ms, one pass |
| Scroll on a Pixel 7, processor 4 times slower | `scripts/ui/landing-webkit.mjs` | 25 ms and no frame over 50 ms, most of three passes | the same, one pass |

A budget goes down when the page gets lighter. It goes up only with the operator's word and a line here.
The measures behind them: `docs/audit/VERIFICATION_2026-12-23_PORTADA.md`.
