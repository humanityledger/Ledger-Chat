# Design tokens

Extracted from the CSS on 23 December 2026, with the brand of `docs/design/BRAND.md`. The CSS is the source; when this page and the CSS disagree, the CSS wins and this page is out of date. Contrast ratios are computed with the WCAG 2.x formula (`test/unit/landing/contrast-aa.test.ts` recomputes the critical ones from the CSS).

## Two scopes

| Scope | File | Applies to |
|---|---|---|
| Landing | `components/landing/site/site.module.css` (`.site`, lines 14-29) | `/`, `/record`, `/brief`, `/status` and the public site chrome |
| App | `app/ledger-tokens.css` (`--hl-*`, with the `--ledger-n-*` neutral palette and `--ledger-*` aliases) | Chat, wallet, settings, docs, everything signed in |

The scopes share values on purpose:

| Landing | App | Value |
|---|---|---|
| `--ink` | `--hl-ink` | `#141900` |
| `--ink-3` | `--hl-ink-3` (`--ledger-n-600`) | `#626554` |
| `--line` | `--hl-border` | `#e8e8e6` |
| `--wash` | `--hl-bg-subtle` | `#f9f3ea` |
| `--lime` | `--lime`, `--hl-lit` | `#c8fa00`, always a ground |
| `--violet` (focus and card lines; despite the name it is ink) | `--hl-focus` | `#141900` |

## Fonts

Served from our own site (`app/fonts`, `app/fonts.ts`) and exposed as CSS variables on `<html>`:

| Role | Family | Variable | Used by |
|---|---|---|---|
| Prose and UI | Geist | `--font-text` | `--sans`, `--hl-font` |
| Display | Martel | `--font-display` | `--display`, `--hl-font-display`, `.ld-display`, `.brand-display` |
| Code, hashes, addresses | Geist Mono | `--font-code` | `--mono`, `--hl-font-mono` |

Display type: tracking -0.05em, line-height 1.06, `text-wrap: balance`. Labels: capitals, 12 px, tracking 0.1em. Numbers that line up (amounts, fees, block numbers) use `font-variant-numeric: tabular-nums`.

## Colour (app)

| Token | Value | Role |
|---|---|---|
| `--paper`, `--ink`, `--lime`, `--lime-tint`, `--grey-50` to `--grey-300` | `#fff9f2` `#141900` `#c8fa00` `#faffe6` `#e8e8e6` `#b6b8b0` `#93958a` `#626554` | The published palette. Everything below comes from it |
| `--hl-bg` / `--hl-bg-subtle` / `--hl-bg-muted` | `#fff9f2` / `#f9f3ea` / `#f2ede4` | Surfaces, by tonal shift rather than shadow |
| `--hl-bg-hover` / `--hl-bg-pressed` | `#f2ede4` / `#e8e8e6` | Interaction states |
| `--hl-border` / `--hl-border-strong` | `#e8e8e6` / `#d3d4ce` | Hairlines |
| `--hl-ink` / `-2` / `-3` / `-4` | `#141900` / `#4b4f3b` / `#626554` / `#93958a` | Text, strongest to faintest. `-4` is for signs only |
| `--hl-primary` / `-hover` | `#141900` / `#292e17` | Primary actions are ink, and lime under the pointer (`app/brand.css`) |
| `--hl-lit` / `--hl-on-lit` | `#c8fa00` / `#141900` | What is lit |
| `--hl-success` / `-subtle` | `#3d6b00` / `#ecffa8` | Settled, sealed |
| `--hl-warning` / `-subtle` / `-border` | `#8f5b00` / `#fdf5e6` / `#f1dcb0` | Needs attention |
| `--hl-danger` / `-subtle` | `#c0362c` / `#fdeeec` | Failed, destructive |
| `--ledger-n-900` ... `--ledger-n-000` | `#141900` `#292e17` `#4b4f3b` `#626554` `#757869` `#93958a` `#d3d4ce` `#e8e8e6` `#f2ede4` `#fff9f2` | Neutral palette the `--hl-*` tokens draw from |

## Radii, elevation, spacing, motion (app)

| Group | Tokens |
|---|---|
| Radii | `--hl-radius-sm 6px`, `--hl-radius 10px`, `--hl-radius-lg 14px`, `--hl-radius-xl 20px`, `--hl-radius-bubble 18px`, `--ledger-radius-full 999px` |
| Elevation | `--hl-shadow-xs` `0 1px 2px rgba(20,25,0,.05)`; `--hl-shadow-sm`; `--hl-shadow-md`; `--hl-shadow-lg` (sheets and dialogs only) |
| Spacing | 4 px grid (`--ledger-space-1: 0.25rem`) |
| Motion | `--hl-dur-fast 120ms`, `--hl-dur 200ms`, `--hl-dur-slow 360ms`, `--hl-ease cubic-bezier(0.2, 0, 0, 1)`; the landing uses `--ease cubic-bezier(0.22, 1, 0.36, 1)`. Under `prefers-reduced-motion: reduce` every duration becomes `1ms` |

Landing today: controls 10-16 px radius, cards 22-24 px (`.col`, `.lv`), the identity stage 34 px and the closing panel 40 px. Target for new work: controls 10-12 px, frames 16-20 px, the hero device as the one structural shadow.

## Contrast

| Foreground | Background | Ratio | Use |
|---|---|---|---|
| `#141900` ink | `#fff9f2` / `#f9f3ea` / `#f2ede4` | 17.18 / 16.29 / 15.41 | Body, headings |
| `#4b4f3b` ink-2 | `#fff9f2` / `#f9f3ea` / `#f2ede4` | 8.10 / 7.67 / 7.26 | Prose |
| `#626554` ink-3 | `#fff9f2` / `#f9f3ea` / `#f2ede4` | 5.72 / 5.43 / 5.13 | Secondary text |
| `#93958a` ink-4 | `#fff9f2` | 2.91 | Signs only, never words |
| `#3d6b00` success | `#fff9f2` / `#ecffa8` | 6.08 / 5.89 | Status text |
| `#8f5b00` warning | `#fff9f2` / `#fdf5e6` | 5.48 / 5.29 | Status text |
| `#c0362c` danger | `#fff9f2` / `#fdeeec` | 5.28 / 4.89 | Status text |
| `#141900` ink | `#c8fa00` | 14.66 | What is lit |
| `#fff9f2` paper | `#141900` | 17.18 | Primary buttons, my messages, ink panels |
| `#c8fa00` lime | `#141900` | 14.66 | Arrows and signs on ink |
| `#c8fa00` lime | `#fff9f2` | 1.17 | Never |

## Rules

1. Gold means verified identity and nothing else (`GoldSeal`, `.level`, `.lv[data-gold]`): one champagne tone and a 1 px border, no glow, no gradient on anything that is not a verified state.
2. A status colour is never the only carrier of meaning: it comes with a word or an icon that has its own contrast.
3. Text is at least 4.5:1 on its surface; non-text marks at least 3:1. `--hl-ink-4`, `--green` and `--red` are never text colours.
4. Reduced motion is honoured everywhere: the final state shows and nothing moves. No infinite animation, no frame loop for decoration.
5. No decorative gradients or textures: a gradient or texture must encode information. The cipher does: it is what the network sees of a conversation.
6. Focus is always visible: a 2 px ink outline with a lime halo, paper or lime on ink.
