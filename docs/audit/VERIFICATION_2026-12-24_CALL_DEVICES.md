# Verification: the microphone and the camera while a call runs (24 Dec 2026)

Branch `claude/llamadas-dispositivos`, on top of `claude/llamadas-dos-pantallas`. Findings L-13, L-16 and L-25 of the calls programme, plus two found on the way.

## What changed

| | Before | Now |
|---|---|---|
| Turn the camera around | Asked for the second camera with the first one open, without a size, and forgot data saver | The first one is let go, the second is opened at the size of the call, and the first comes back if it does not open. Your own picture does not say «Camera off» meanwhile |
| The microphone is taken or unplugged | A notice; the only way out was to hang up | Opened again by itself, at once and each time a device appears. The notice shows only if the first try fails |
| The camera stops | The last picture stayed on the other side | «Camera off» on both sides, and its button turns it on again |
| Noise suppression, data saver | A second capture of the same device each time | The open track is changed; a new capture only where the browser does not do it |
| A track put in place during a call | Nobody watched it: if it stopped later, nothing was said | Watched like the first |
| The top bar over the video | «Good quality» and «Reconnecting…» were drawn on your own picture | Your picture starts below them |
| Escape on «Call settings» and the encryption sheet | Nothing | Closes them |

## How it was checked

`scripts/ui/calls-two-person.mjs`, case «devices change while they talk»: two people in the real chat (Chromium 159, relay-only through coturn). After each change, the other side must keep receiving sound with something in it and, on video, new pictures, and exactly one microphone and one camera may be open.

- Video: start, noise suppression off, microphone lost, data saver on (the picture that arrives gets smaller, under 400 lines), data saver off, camera around, camera lost, camera back: all ok.
- Voice: start, noise suppression off, microphone lost: all ok.
- `test/unit/calls/devices.test.ts`: 13 tests of the order and of every way it can fail.

## Not verified

- A phone with two cameras. The machine's camera has only one, so the bench goes through «the other one does not open» and the order is proved by unit test.
- Safari and iPhone, where a second capture behaves differently.
- A real call from the phone network interrupting this one: here the track is ended by hand.
