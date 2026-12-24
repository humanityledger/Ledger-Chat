# Verification: a call that starts at the tap and finds its way back (24 Dec 2026)

Branch `claude/llamadas-arranque-y-red`. Findings L-05, L-06, L-08, L-09 and the voice part of L-14 of the calls programme, and one that was not in it: a new connection was taken before it had a path.

## Before and after

Two people in the real chat (`scripts/ui/calls-two-person.mjs`, Chromium 159, relay-only through coturn, 40 ms per hop to the signalling). Same machine, same script, before (`4379340`) and after. «The path is lost»: the relay is killed and started again, so every path in use is gone and a new one can be made, as when a phone goes from Wi-Fi to mobile data. «Without voice» is the longest time in which the voice being played received nothing, on each side.

| | Before | After |
|---|---|---|
| The tap on «call» shows something, with a server that takes 1.2 s | 2.3 and 2.6 s | 0.2 to 0.8 s, and it no longer depends on the server |
| «Cancel» before it is dialled | Was not possible: nothing on screen | Nothing leaves the device; the microphone closes |
| The path is lost, voice call | 10.9 and 10.8 s without voice | 3.7 to 5.5 s |
| The path is lost, video call | 9.7 and 11.1 s | 4.3 to 6.2 s |
| The path is lost and the signalling socket looks open but carries nothing | Not back after 22 s | Back in 9.1 to 14.0 s |
| Turning the camera on in a voice call | Up to 1.6 s without voice | Up to 0.6 s in five runs, 0.07 s in the best |

The machine has two cores and encodes for both people; the spread comes from there.

## What changed

- `lib/calls/network.ts`: the path is listened to twice a second. Three seconds of silence, or 1.2 s just after a change of network, start the recovery. ICE took 7.1 s to say the same.
- The new connection is taken only when it has a path. Until now it was taken when the answer arrived, and the one that worked was closed.
- The person called dials too, 1.5 s later, if the caller has not. Both sides at once was already settled (`glareKeepsMine`).
- An attempt nobody answers in 3 s closes the signalling socket and opens another with the same id. A change of network does it at once.
- The page keeps one token for the signalling server, so a socket that dropped gets its own id back. While another tab holds it, a suffix, and the plain id is asked for again after 90 s and after 10 min.
- The calling screen shows at the tap, with «Starting» until it is dialled. The microphone is still the first thing asked for: iPhone needs it to come from the tap.

## Tests

- New: `test/unit/calls/network.test.ts` (14).
- Changed: `calls.test.ts` asked for the new connection to be taken when the stream arrives; it now asks for it to be taken when it has a path. `peer-lifecycle.test.ts` accepts the new condition that stops a second tap.

## Not verified

- A real change from Wi-Fi to mobile data on a phone. The event that announces it (`navigator.connection`) does not exist in Safari; there the silence on the path is what starts the recovery.
- Safari's numbers for `getStats` on the selected path.
- The new recovery against an older version of the app. Read in the code: it answers the same `resume` dial from either side.
- An iPhone with the screen locked, where the page may be frozen: a frozen page starts to count again when it wakes.
