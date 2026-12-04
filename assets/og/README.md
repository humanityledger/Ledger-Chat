# Social preview of ledgerchat.org

`ledgerchat-og.jpg` (2400 × 1260, under 320 KB) is what `app/opengraph-image.tsx` serves for Open
Graph and X. It is drawn from `source/card.html`, with the landing's typography and the hero
conversation: the same payment as the two people see it (25 cUSDC) and as everyone else sees it
(a verified proof, amount and recipient hidden, fee payer public).

To redraw it:

1. Put the fonts next to `card.html`: `InstrumentSerif-Regular.ttf` and `InstrumentSerif-Italic.ttf`
   (google/fonts, `ofl/instrumentserif`, SIL Open Font License) and `Inter-Regular.otf`,
   `Inter-Medium.otf`, `Inter-SemiBold.otf` (Inter, SIL Open Font License), and `worldmap.png` from
   `public/`.
2. `python3 render.py` (Playwright with Chrome) writes `card@2x.png`.
3. Save it as `../ledgerchat-og.jpg`, quality 86, 4:4:4.

Every sentence on it must stay true: the payment text and the outside view come from
`lib/landing/chapters.ts` (HERO_THREAD).
