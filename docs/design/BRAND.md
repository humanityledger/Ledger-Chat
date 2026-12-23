# The brand on Ledger Chat

23 December 2026. Ledger Chat carries the published design system of Aztec Network, the network its private payments run on. This page says what comes from there, what is ours, and the rules that keep it whole. The code wins over this page: `app/ledger-tokens.css`, `app/brand.css`, `app/ledger-ds.css`, `tailwind.config.ts`, `scripts/brand/palette.mjs`.

Source: the public page https://aztec.network/media, read on 23 December 2026. Ledger Chat is not affiliated with Aztec Labs or the Aztec Foundation, and nothing in the product may suggest that it is.

## 1. What is theirs and what is ours

| Piece | Where it comes from | On Ledger Chat |
|---|---|---|
| Paper `#FFF9F2`, Ink `#141900`, Lime `#C8FA00`, Lime tint `#FAFFE6`, greys `#E8E8E6` `#B6B8B0` `#93958A` `#626554` | Theirs, as published | Every surface, word and line |
| The rest of the greys, soft lime, the two greens | Ours, derived (`palette.mjs`): points of the line from Paper to Ink, chosen by contrast | Hints, borders, hover, "done" |
| Display type: their face is a licensed one | We serve **Martel**, an open serif (SIL OFL) | Headlines, 28 px and up |
| Text type: their face is a licensed one | We serve **Geist** and **Geist Mono**, open (SIL OFL) | Everything else |
| Text as texture | The idea is theirs (their ASCII art); the tiles are ours (`scripts/brand/cipher.mjs`) | "Cipher": a conversation as the network sees it, in hexadecimal |
| Their logo | Theirs, as published. See section 7 | The wordmark, linked, to name the network |
| Our logo, Dialogue, and its gold | Ours, and it is **not touched**: no other colour, no redraw, no lime in it (the operator's decision, 23 December 2026). `NOT_OURS` in `scripts/brand/files.mjs` keeps the codemod away from it | App icon, tab, sign in |
| The gold tick, the ID card, the QR | Ours, unchanged: they mean one thing, or they must scan | Verified identity |
| The two tones of a person with no photo | Ours: nine pairs of the brand, chosen by the address (`lib/brand/person.ts`). The mosaic is the same as before | Avatars, groups, calls |
| Photos, gifts, stickers, the game, token logos | Theirs who made them, unchanged | Content, not interface |

## 2. The five rules

1. **Paper and ink carry everything.** If a screen works in two colours, it is finished. Colour is not decoration.
2. **Lime is one thing: lit.** What answers to the finger, the arrow that goes forward, the unread count, who is here now, the line that matters. One lit thing at rest per screen, two at most.
3. **Lime never writes on paper.** It reads 1.17:1 there. It is the ground under ink (14.7:1), or it sits on ink.
4. **Never colour alone.** A state has a word or a sign too. Red, amber and gold keep their meanings: danger, attention, verified.
5. **Nothing moves by itself.** Motion answers a gesture, and stops for whoever asked for less of it.

## 3. Colour

| Token | Value | Contrast on Paper | Use |
|---|---|---|---|
| `--ink` | `#141900` | 17.2 | Words, primary actions |
| `--hl-ink-2` | `#4b4f3b` | 8.1 | Explanations |
| `--hl-ink-3` | `#626554` | 5.7 | Labels, dates |
| `--hl-ink-4` | `#93958a` | 2.9 | Signs only, never words |
| `--hl-border` | `#e8e8e6` | | Lines |
| `--hl-bg`, `-subtle`, `-muted` | `#fff9f2` `#f9f3ea` `#f2ede4` | | Surfaces |
| `--lime` | `#c8fa00` | 1.17 | Ground of what is lit |
| `--hl-success` | `#3d6b00` | 6.1 | "Done", in words |
| `--hl-warning`, `--hl-danger` | `#8f5b00` `#c0362c` | 5.5, 5.3 | Always with words |

The ladder has twelve tones and no more. `test/unit/brand/brand.test.ts` measures these numbers.

## 4. Type

| Role | Face | Setting |
|---|---|---|
| Display | Martel 400 | line 1.06 (theirs is 0.95; Martel has longer tails, and at 0.95 a y touches the l under it), tracking -5 %, balanced |
| Titles, from 20 px | Geist 560 to 600 | line 1.2, tracking -3 % |
| Reading, under 20 px | Geist 400 to 500 | line 1.4 to 1.6, tracking -1.1 % |
| Labels | Geist 520, capitals | 12 px, tracking +10 % |
| Addresses, hashes, amounts in a column | Geist Mono, or tabular figures | tracking 0 |

The three faces are on our own server (`app/fonts`, `app/fonts.ts`), split by alphabet: a reader in English downloads two files. While they arrive, a reserve face of the same size stands in, so the page does not jump. Martel has no Cyrillic and none of the three has Chinese: those headlines use the serif of the device.

## 5. The cipher

A tile of hexadecimal on paper, on ink or on lime (`public/brand/ledger-chat/cipher-*.svg`, 6 KB). It says what the product does: two people read words, the network carries this. It is never behind words: paper, ink or lime closes over it where the text is. It is still, it is hidden in high contrast and in print, and it is a chat wallpaper too.

## 6. How to use it

- A primary button: `.ld-btn--primary`, `.lg-ink` or `.brand-ink`. Ink at rest, lime under the pointer or the finger.
- A line that matters: `.brand-line`. A link in a text: `.brand-link`. A label: `.brand-label`. A headline: `.brand-display`.
- A new colour does not go into a component. If a tone is missing, it is a point of the ladder.
- A branch written before this change: `node scripts/brand/apply.mjs`, once. Running it again changes nothing.
- Before a pull request: `npm run check:brand`. CI runs it as well.

## 7. Aztec's logo

On since 23 December 2026, by the operator's decision (D-1 closed). It names the network private payments run on, linked to aztec.network: under the hero of the landing, in the footers, on the ink panel of sign-in, in the private wallet, in Settings, About, and on the social card.

- One component draws it, `components/brand/AztecWordmark.tsx`, from the files named in `lib/brand/aztec.ts`. `npm run check:brand` fails if another file does.
- The rules are theirs (https://aztec.network/media): the wordmark, ink on light and paper on dark, 60 px wide or more, room around it, no other colour, shadow or effect, and never beside the symbol or our own logo as one mark.
- It does not say that Aztec makes, endorses or operates Ledger Chat. The sentences that say so stay, and "partner", "official" and "backed by" are not used.
- The record is `public/brand/README.md`. There is no written permission on file; to take it off, both files go to `null` and the name comes back in text.

## 8. Why it should last

No gradient, no glass for its own sake, no shape of the year: ink on paper, one light, and letters drawn for reading. What dates a design is what it adds to be noticed; this one is built by taking away. The tokens are few and named by what they do, so a new screen of 2030 can be made with them without looking at this page.

## How to check it

| Command | What it reads |
|---|---|
| `npm run check:brand` | The sources: values, contrast, typefaces, colours from outside |
| `node scripts/ui/brand-audit.mjs <url> [folder]` | What the browser paints: about 120 pages and screens on a phone and on a computer, colour by colour and face by face, and the contrast of each line of text with its ground. `SESSION=<JWT_SECRET>` opens them signed in |
| `/chat?e2e=brand&scene=<name>` | In a build with `NEXT_PUBLIC_E2E_HARNESS=1`: the calls, the island, the wallet, the lock and the rest of what nobody reaches without an account |
| `node scripts/ui/press-shots.mjs <url>` | Takes again the screens that `/docs/brand` and `/docs/guide` publish |
| `python3 scripts/landing/duo_redress.py` | Puts the current screens on the 181 frames of the folding phone of the landing |
