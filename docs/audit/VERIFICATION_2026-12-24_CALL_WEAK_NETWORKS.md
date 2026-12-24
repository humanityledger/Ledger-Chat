# Verification: calls on 3G, 4G and the edge of coverage (24 Dec 2026)

Branch `claude/llamadas-calidad-adaptativa`. Findings L-10, L-12 and part of L-11 of the calls programme.

## How it was measured

Two people in a video call in the real chat (Chromium 159, relay-only through coturn). `scripts/ui/slow-link.mjs` sits between each browser and the relay and holds back each datagram: a speed, a queue that fills and drops, a delay, its variation, and losses in runs of about three. Both people get the same bad network at once, the worst case. Readings from the browser's own statistics over 25 to 30 s, after 10 s to settle. The numbers of each network are laboratory values, not those of an operator.

## Before: where it fails and where it does not

| Network (up / down) | Voice lost | Picture |
|---|---|---|
| Good 4G (6 / 15 Mbps) | 0.8 % | 720 lines, 16 a second |
| Good 3G (600 / 1,600 kbps) | 1.6 % | 540 lines, 20 a second |
| Bad 3G (200 / 350 kbps) | 6 to 7 % | 270 lines, 4.5 to 7 a second, frozen 3 to 7 s in 20 to 26 |
| Edge (60 / 90 kbps) | **58 %** on one side; the other lost the connection | Frozen the whole time |

So the browser's own control is left alone on 4G and on a good 3G. The programme proposed six steps; the measurements ask for two.

## After

| Network | Voice lost | Picture | What is sent |
|---|---|---|---|
| Good 4G | 0.3 to 1.4 % | 720 lines, 19 a second | Everything, as before |
| Good 3G | 1.9 to 2.7 % | 270 to 540 lines, 12 to 19 a second | Everything, as before |
| Bad 3G | 6 % | 135 to 180 lines, about 9 a second; in some runs one side only sends its voice | A small picture, or only the voice |
| Edge | **8 to 13 %** | Paused, and said on both screens | Only the voice |

The network itself loses 6 % (bad 3G) and 10 % (edge) with both people on it: that is the floor, and the rest is what the picture was adding.

One person at the edge of coverage and the other on a good network, 14 runs: the picture stops 3.0 to 4.8 s after the network falls. The word reaches the other screen later, 4.5 to 20 s, because it goes by the same full road. On a good network again, the picture is back in 18 to 58 s.

## What was tried and does not work

- `adaptivePtime`, to send fewer and larger voice packets: accepted by Chromium 159 and without effect, 50 packets a second in every setting. The headers of those packets are most of what the voice takes. It needs a change in the negotiation, which PeerJS does not allow during a call.
- Voice at 12 kbps instead of 16: no better.

- The browser's estimate with the camera off: little is sent, it sinks on the best of networks, and the picture came back «Paused» when the camera was turned on. The bench found it. The estimate now counts only while a picture is sent.

## Also changed

- «Low quality» shows too when the other side hears badly, not only when this one does.
- The note «Weak connection: the sound may cut out.» was under your own picture in a video call. It is above the dock now.

## Tests

- New: `test/unit/calls/adapt.test.ts` (21), with the readings taken above, and the case «the voice goes first on a weak network» in the bench.
- Two tests that pin the source of the chat follow the new arguments (`call-boards-162-165-176`, `call-boards-164-180`).

## Switch

`NEXT_PUBLIC_CALL_ADAPT`: on when empty, `0` turns it off, `20%` leaves it for one in five accounts. Read at build time.

## Not verified

- A real 3G, 4G or 5G network, and a real phone.
- Safari and Firefox. Where the browser gives no estimate of the way out, only the loss reported by the other side decides; that path is in the unit tests.
- An older version of the app on the other side sees the last picture stopped, without the word.
- How it sounds. The bench counts packets and what the browser had to make up.
