# Design tokens

Extracted from the CSS on 21 December 2026. The CSS is the source; when this page and the CSS disagree, the CSS wins and this page is out of date. Contrast ratios are computed with the WCAG 2.x formula (`test/unit/landing/contrast-aa.test.ts` recomputes the critical ones from the CSS).

## Two scopes

| Scope | File | Applies to |
|---|---|---|
| Landing | `components/landing/site/site.module.css` (`.site`, lines 14-29) | `/`, `/record`, `/brief`, `/status` and the public site chrome |
| App | `app/ledger-tokens.css` (`--hl-*`, with the `--ledger-n-*` neutral palette and `--ledger-*` aliases) | Chat, wallet, settings, docs, everything signed in |

The scopes share values on purpose:

| Landing | App | Value |
|---|---|---|
| `--ink` | `--hl-ink` | `#15171c` |
| `--ink-2` | (none; app uses `--hl-ink-2 #475061`) | `#3f4552` |
| `--ink-3` | `--hl-ink-3` (`--ledger-n-600`) | `#5f6673` / `#5d6574` |
| `--line` | `--hl-border` | `#e4e7ec` |
| `--wash` | `--hl-bg-subtle` | `#f7f8fa` |
| `--violet` (focus ring; despite the name it is ink) | `--hl-focus` | `#15171c` / `#2754d6` |
| `--green`, `--red` | `--hl-success`, `--hl-danger` | `#10b981`, `#ff3b30` / `#157347`, `#c0362c` |

## Fonts

Loaded in `app/layout.tsx` with `next/font` and exposed as CSS variables on `<html>`:

| Role | Family | Variable | Used by |
|---|---|---|---|
| Prose and UI | Inter | `--font-inter` | `--sans`, `--hl-font` |
| Display | Instrument Serif | `--font-display` | `--display`, `--hl-font-display` |
| Code, hashes, eyebrows | IBM Plex Mono | `--font-aztec-mono` | `--mono`, `--hl-font-mono` (Plex first since 21 Dec 2026) |

Display type: tracking -0.015em to -0.03em, line-height 1.02-1.08, `text-wrap: balance`. Numbers that line up (amounts, fees, block numbers) use `font-variant-numeric: tabular-nums`.

## Colour (app)

| Token | Value | Role |
|---|---|---|
| `--hl-bg` / `--hl-bg-subtle` / `--hl-bg-muted` | `#ffffff` / `#f7f8fa` / `#eff1f4` | Surfaces, by tonal shift rather than shadow |
| `--hl-bg-hover` / `--hl-bg-pressed` | `#f2f4f7` / `#e9ecf0` | Interaction states |
| `--hl-border` / `--hl-border-strong` | `#e4e7ec` / `#d0d5dd` | Hairlines |
| `--hl-ink` / `-2` / `-3` / `-4` | `#15171c` / `#475061` / `#5d6574` / `#a3a9b4` | Text, strongest to faintest. `-4` is decorative only |
| `--hl-primary` / `-hover` | `#15171c` / `#2b2f38` | Primary actions are ink |
| `--hl-accent` / `--hl-focus` | `#2754d6` | Links, focus ring, verified state (`--ledger-verified`) |
| `--hl-success` / `-subtle` | `#157347` / `#ebf7f0` | Settled, sealed |
| `--hl-warning` / `-subtle` / `-border` | `#8f5b00` / `#fdf5e6` / `#f1dcb0` | Needs attention |
| `--hl-danger` / `-subtle` | `#c0362c` / `#fdeeec` | Failed, destructive |
| `--ledger-n-900` ... `--ledger-n-000` | `#15171c` `#2b2f38` `#475061` `#5d6574` `#727a88` `#a3a9b4` `#d0d5dd` `#e4e7ec` `#eff1f4` `#ffffff` | Neutral palette the `--hl-*` tokens draw from |

## Radii, elevation, spacing, motion (app)

| Group | Tokens |
|---|---|
| Radii | `--hl-radius-sm 6px`, `--hl-radius 10px`, `--hl-radius-lg 14px`, `--hl-radius-xl 20px`, `--hl-radius-bubble 18px`, `--ledger-radius-full 999px` |
| Elevation | `--hl-shadow-xs` `0 1px 2px rgba(16,24,40,.05)`; `--hl-shadow-sm`; `--hl-shadow-md`; `--hl-shadow-lg` (sheets and dialogs only) |
| Spacing | 4 px grid (`--ledger-space-1: 0.25rem`) |
| Motion | `--hl-dur-fast 120ms`, `--hl-dur 200ms`, `--hl-dur-slow 360ms`, `--hl-ease cubic-bezier(0.2, 0, 0, 1)`; the landing uses `--ease cubic-bezier(0.22, 1, 0.36, 1)`. Under `prefers-reduced-motion: reduce` every duration becomes `1ms` |

Landing today: controls 10-16 px radius, cards 22-24 px (`.col`, `.lv`), the identity stage 34 px and the closing panel 40 px. Target for new work: controls 10-12 px, frames 16-20 px, the hero device as the one structural shadow.

## Contrast

| Foreground | Background | Ratio | Use |
|---|---|---|---|
| `#15171c` ink | `#ffffff` | 17.93 | Body, headings |
| `#3f4552` landing ink-2 | `#ffffff` / `#f7f8fa` | 9.61 / 9.05 | Prose |
| `#475061` app ink-2 | `#ffffff` / `#f7f8fa` | 8.11 / 7.64 | Prose |
| `#5f6673` landing ink-3 | `#ffffff` / `#f7f8fa` | 5.78 / 5.44 | Secondary text |
| `#5d6574` app ink-3 | `#ffffff` / `#f7f8fa` / `#eff1f4` | 5.87 / 5.52 / 5.19 | Secondary text |
| `#a3a9b4` ink-4 | `#ffffff` | 2.36 | Decorative only, never text |
| `#2754d6` accent | `#ffffff` | 6.32 | Links, focus |
| `#157347` success | `#ffffff` / `#ebf7f0` | 5.87 / 5.34 | Status text |
| `#8f5b00` warning | `#ffffff` / `#fdf5e6` | 5.73 / 5.29 | Status text |
| `#c0362c` danger | `#ffffff` / `#fdeeec` | 5.52 / 4.89 | Status text |
| `#10b981` landing green | `#ffffff` | 2.54 | Non-text marks only |
| `#ff3b30` landing red | `#ffffff` | 3.55 | Non-text marks only |
| `#ffffff` | `#121834` navy | 17.41 | Closing panel |

## Rules

1. Gold means verified identity and nothing else (`GoldSeal`, `.level`, `.lv[data-gold]`): one champagne tone and a 1 px border, no glow, no gradient on anything that is not a verified state.
2. A status colour is never the only carrier of meaning: it comes with a word or an icon that has its own contrast.
3. Text is at least 4.5:1 on its surface; non-text marks at least 3:1. `--hl-ink-4`, `--green` and `--red` are never text colours.
4. Reduced motion is honoured everywhere: the final state shows and nothing moves. No infinite animation, no frame loop for decoration.
5. No decorative gradients or textures: a gradient or texture must encode information.
6. Focus is always visible: a 2 px outline with a 3 px offset that keeps the element's shape, white on dark panels.
