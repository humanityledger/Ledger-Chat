# Verification: margins that the stylesheet cancelled (24 Dec 2026)

Branch `claude/margenes-anulados`.

## The problem

`app/ledger-ds.css` gives its text classes (`ld-display`, `ld-title`, `ld-body`, `ld-meta`, `ld-small`, `ld-label`) `margin: 0`, and loads after Tailwind. A `mt-2` beside one of them did nothing. Labels touched their fields, titles touched their text and counters touched their boxes. It was fixed in Settings on the same day (#753); this is the rest of the app: 70 lines in 35 files.

## What changed

- Each of those margins has its exclamation mark (`!mt-2`), so it applies. No margin was added, removed or given another size.
- «Archived stories» had no margin at its sides: the pictures and the text were on the edge of the screen. It has the same as the other sheets.
- `test/unit/design/ld-text-margins.test.ts` fails if a lost margin comes back anywhere in `app/` or `components/`.

## How it was checked

53 screens of the test harness, photographed before and after at 390 × 844 in Chromium 159, and the ones that changed looked at side by side: create a community (both steps), member, join request sent, group info, support, photo editor, camera, report, delete for everyone, thread, archived stories, article. Nothing was cut and no button left the screen.

## Not verified

- Files with a corrected margin whose screen is not in the harness: chat themes, contact requests, user search, the beta forms, report a problem, keyboard shortcuts.
- Safari and a real phone. German and Russian, whose texts are longer.
