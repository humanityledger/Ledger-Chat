# Social preview of ledgerchat.org

`ledgerchat-og.jpg` (2400 × 1260, under 320 KB) is what `app/opengraph-image.tsx` serves for Open
Graph and X. It is drawn from `source/card.html` with the brand (`docs/design/BRAND.md`), our own
typefaces (`app/fonts`) and the hero conversation: the same payment as the two people see it
(25 cUSDC) and as everyone else sees it (a verified proof, amount and recipient hidden, fee payer
public).

To redraw it, from `source/`: `python3 render.py` (Playwright with Chrome; `CHROME` gives its path).
It writes `../ledgerchat-og.jpg`.

Every sentence on it must stay true: the payment text and the outside view come from
`lib/landing/chapters.ts` (HERO_THREAD). "Built on" carries Aztec's wordmark, the file as it is, 90 px wide and with its own room (`docs/design/BRAND.md`, section 7).

`lab-og.jpg` is the same for `/lab` (`app/lab/opengraph-image.tsx`), drawn from `source/lab.html` with the drawings of
`lib/blind/trick.ts`: `python3 render.py lab.html ../lab-og.jpg`.
