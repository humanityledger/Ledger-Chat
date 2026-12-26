# Verification, 26 December 2026: the app opens on the sign-in

The operator, with the app installed from Google Play: the logo appears when it opens, as in an old app; the sign-in should be the first thing.

## What was seen before the sign-in, and what there is now

| Before | Now |
|---|---|
| The Android app drew `splash.png`: the logo inside a white square, until the browser painted | The colour of the page and no picture. `splash.png` is one transparent pixel, written by `scripts/android/generate.mjs`. Version 1.0.1, code 2 |
| `/chat?source=twa` loaded the whole chat page, with the logo, only to find with a script that there was no session and leave for `/connect` | `middleware.ts` answers 303 to `/connect` at once when no cookie of a session comes with the request |
| `/connect` drew the logo and the name until 1.4 MB of code had arrived | The server draws the two buttons (`components/connect/ConnectFirst.tsx`). The real page takes their place without moving anything |
| The first screen that answered was the human check | The two buttons come first. The check comes when one of them is pressed, and then the passkey window opens by itself |

Somebody who is signed in still sees the logo for a moment while the chat opens.

## What does not change

- The server still refuses to open an account without a receipt of the check (`app/api/siwe/verify/route.ts`, not touched).
- The check stays before "Other ways in", a wallet, a ZKPassport check under way and the code of another device.
- `keys.ts`, `passkey.ts` and the derivation of the accounts are not touched.

## Found on the way

The link of a computer opened with the camera of the phone (`/connect#link=…`) showed its screen over the check. The person confirmed on the computer, the code was spent, and the server then refused the sign-in for want of the check. Now the check comes first.

## Evidence

The real components in a real Chromium, with its virtual authenticator (PRF included) and the answers of the server played, because the whole development server does not fit in the memory of this machine:

| Case | Result |
|---|---|
| 412 × 870, the server's drawing and then the page: position of the title, both buttons, "Other ways in", the legal text and the foot | the same in the six; 0 px of movement |
| 1440 × 900, the same | the same in the six; 0 px |
| "Create my account", the check, and nothing else | 1 passkey made, 1 sign-in, `/chat` opens |
| The button pressed before the code of the page has arrived | it waits, and goes on to the check by itself; same end |
| Back from the check; "Other ways in" | the buttons again; the check first |
| An iPhone whose last touch is over | "The check is done. Tap the button once more to go on." |
| `/connect?wallet=1`, `/connect#link=…` | the check first |
| With a session cookie | "Opening Ledger Chat", and no button to create an account |

`curl` against the development server: `/chat?source=twa` answers 303 to `/connect?redirect=%2Fchat&source=twa` without cookies, and 200 with `hl_session`.

The generator was run: `android/` is its output, and only the version and the five pictures differ from 1.0.0.

## Not verified

- A real Android phone. The theme of the activity is translucent, so Android 12 and later should not draw their own opening with the icon; only a phone can show it.
- A real iPhone.
- The first paint with the real network of the operator.
