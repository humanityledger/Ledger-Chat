# Verification: the two screens of a call say the same (24 Dec 2026)

Branch `claude/llamadas-dos-pantallas`. Findings L-01, L-02, L-03, L-04, L-21, L-23 and L-24 of the calls programme, plus two found on the way.

## How it was checked

`scripts/ui/calls-two-person.mjs`: the real chat (`components/terminal/LedgerChatV2.tsx`) open twice in Chromium 159, as two people, 390 × 844 with touch. PeerJS, WebRTC, a TURN relay on the same machine (calls stay relay-only) and our own signalling hub, with 40 ms for each hop to it. The session is played, and so is the messaging client, which delivers nothing: each case also shows that the screens agree without waiting for a message, as on a weak network. Every change of the words on screen is written down on both sides with its time.

The machine has two cores and encodes the video of both people, so the milliseconds below are high and vary. They compare before and after; they are not what a phone does.

## Before and after

| What | `main` (9d4fd30) | This branch |
|---|---|---|
| One person hangs up (video and voice) | The other reads «Reconnecting…» first; the screens end 785 and 835 ms apart | No untrue word; between 18 and 106 ms apart in the last run |
| The person called declines, messages slow | Their own phone was still ringing 3.5 s later | Stops in 448 to 534 ms |
| The other closes the tab, messages slow | Still in the call 6 s later | Ends in 1.3 to 1.4 s |
| The other mutes | Nothing says it | Said, with their name, on the voice screen and over the video |
| The other turns the camera off | A black picture | Their photo, name and «Camera off». The camera is released and no black picture is sent |
| A tap on the video, with the finger moving 2, 4 or 6 px | The controls (and «End call») showed and hid at once: 0 of 12 stayed | 12 of 12 stayed |
| «Weak connection», «Reconnecting…» over the video | Drawn over your own picture | In the empty bar on top |

Last run of the whole bench: 16 of 16, no page errors. The camera, off and on again four times in one call: 8 of 8 changes seen on the other side.

## Not in the bench, checked by unit test or by reading

- «Call settings» and the encryption sheet close with the call, and the next call starts on the front camera (`test/unit/calls/control.test.ts`).
- The phone rings 45 s, as long as the other one calls (it was 35 s).
- An app without this change ignores the new messages: nothing in it reads that channel. Read in the code, not run against an old build.
- A camera turned off and on so fast that it was still being released keeps its picture: guard read and pinned, not reproduced.

## Tests

- New: `test/unit/calls/control.test.ts` (24) and `test/unit/calls/call-chrome-tap.dom.test.ts` (6).
- Changed: `test/unit/chat/calls.test.ts` asked for recovery at once after any drop. It now asks for it at once when the network failed, and after `CLEAN_CLOSE_GRACE_MS` when the other device closed. In neither case may the drop end the call.
- Type check: the same 322 errors as `main`, all from the database client that cannot be generated on this machine.

## Not verified

- A real iPhone or Android phone, in any case above. Safari: not with calls.
- A real mobile network.
- The sound: the bench checks that media flows and what the screens say, not what is heard.
- Whether iPhone sends the small finger moves that hid the controls. In Chromium they were sent by hand.
