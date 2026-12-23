# Third-party marks used by the site

Estado: vigente · Fecha: 23/12/2026 · Dueño: el operador (`lib/constants/legalEntity.ts`) · Fuente de verdad: este archivo y `BRAND_FILES` en `lib/landing/content.ts`

Each file that `BRAND_FILES` points to has one entry here, with its source, its download date and the conditions of use. `test/unit/landing/brand-files.test.ts` fails if a file in `BRAND_FILES` has no entry. Marks are shown at the size of the surrounding text (Aztec's wordmark at 60 px wide or more, its own rule), never as a seal or badge, and never with "partner", "official" or "backed by". The footer says: "Aztec and Ethereum are trademarks of their respective owners."

## /brand/ethereum/eth-diamond-black.svg

- **Source:** the `ethereum/ethereum-org-website` repository, `public/images/assets/svgs/`, commit afad4e9f (18/11/2026). These are the files behind https://ethereum.org/assets/. Details in `public/brand/ethereum/README.md`.
- **Downloaded:** 19/11/2026, unchanged.
- **Conditions:** the assets page offers the files to download and states no usage terms on the page itself (read 19/11/2026). ethereum.org links its general terms of use from the footer. **Pending (the operator, with counsel):** read those terms and record here whether they cover this use. Until then the diamond is used only to name the network, beside the word "Ethereum".

## /brand/aztec/aztec-wordmark-ink.svg

- **Source:** Aztec's brand kit; the same file is offered at https://aztec.network/brand/logo/aztec-wordmark-ink.svg. Added in commit 7e4ab8b.
- **Downloaded:** 12/11/2026, unchanged since (its hash is in `test/unit/landing/brand-files.test.ts`). It has not been compared byte by byte with the file they serve today: that address did not answer on 23/12/2026.
- **Conditions:** the rules published at https://aztec.network/media (read 23/12/2026): the wordmark in ink on light and in paper on dark; 60 px wide or more on a screen, 20 mm in print; other elements well clear; no other colour, outline, shadow or effect, not stretched or turned; the symbol and the wordmark never together as one mark. `components/brand/AztecWordmark.tsx` keeps them and is the only place that draws it.
- **Decision:** the operator turned it on on 23/12/2026 (decision D-1 closed). The page above says how the marks are used and does not say who may use them. There is no written permission from Aztec on file here. If they ask for it to be taken off, set both files to `null` in `lib/brand/aztec.ts`: the name comes back in text.
- **What it says:** which network private payments run on. Never "partner", "official" or "backed by", and the sentences that say Ledger Chat is not affiliated with Aztec stay.

## /brand/aztec/aztec-wordmark-paper.svg

- **Source:** the same kit; https://aztec.network/brand/logo/aztec-wordmark-paper.svg.
- **Downloaded:** 12/11/2026, unchanged since.
- **Conditions:** the same as the ink wordmark. For dark grounds.
