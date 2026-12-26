# 1:1 calls: how they connect, recover and how to check them

Ledger Chat calls are peer to peer (WebRTC through PeerJS), encrypted with DTLS-SRTP between the two
browsers. No media server: the app never holds call audio or video. XMTP carries the ring, answer,
decline and hang-up signals; PeerJS carries the WebRTC offer, answer and candidates.

## Pieces

| Piece | Where | Purpose |
|---|---|---|
| Media settings | `lib/calls/media.ts` | Mic processing (echo cancellation, noise suppression, gain), 720p30 camera, Opus for speech (FEC, mono, 32 kbps), RED preferred, voice sent at high priority, ICE list, PeerServer options |
| Recovery and voice→video | `lib/calls/resume.ts` + `LedgerChatV2.tsx` | Make-before-break "resume" connections |
| TURN credentials | `GET /api/calls/ice` | Short-lived TURN credentials, signed-in sessions only |
| Call screens | `components/chat/call/CallScreens.tsx` | Clock and voice pulse that never re-render the chat |

### Recovery (network change, Wi-Fi ↔ mobile, a dropped path)

PeerJS cannot renegotiate a running connection, and closes it when ICE fails. So:

1. Three seconds in which nothing arrives on the path (1.2 s just after a change of network), ICE
   `disconnected` for 2.5 s, or the connection closing, starts a recovery on a running call
   (`lib/calls/network.ts`); the call is not ended. Screen: "Reconnecting…". A connection closed by the
   other device while the path was up waits 1.2 s first: its hang-up is on the way
   (`lib/calls/control.ts`).
2. The caller (or the side whose peer id changed) dials a new connection to the same person,
   `metadata.kind = 'resume'`. A new connection gathers fresh candidates on the new network. The person
   called dials too if nothing came in 1.5 s; if both did, `glareKeepsMine` decides. A dial nobody
   answers in 3 s replaces the signalling socket and is tried again.
3. The other side answers it only during that call and only from the same account's peer id.
4. When the new connection has a path (ICE connected, not only an answer), it replaces the old one,
   which is then closed.
   If the old path recovers first, it is kept and the attempt is dropped.
5. After 25 s without success, the call ends on both sides ("The call lost its connection").

Losing the PeerJS signalling socket during a call no longer destroys the peer (that used to end
every call on a network change). The socket reconnects at once, then every second and later every 3 s,
with the same id and the page's own token, so the server gives the id back to it.

Hanging up, the microphone and the camera are told on the call's own data channel
(`lib/calls/control.ts`): "bye" goes before the close, and "Muted" and "Camera off" show on the other side.

### Coming back to the signalling server (26 Dec 2026)

Outside a call, a lost signalling socket comes back in its own time: 8 s on average the first time, spread
from 1 to 15 s, then 15, 30 and 60 s (`signallingRetryMs`, `lib/calls/peer-lifecycle.ts`); at once when this
device has just changed network; and not at all while it has none. Everyone loses the server at the same
instant when it restarts, and they used to come back 1.5 s later, all together, each with two more requests to
our site. Relay credentials are kept while they are good (`iceConfigFor`).

Nobody waits for that turn to call or to answer: both make the connection at once (`peerSoon`), and so does a
phone that starts to ring or an app that is opened again.

### Which call a message belongs to

A call is rung and hung up directly between the devices, and again by a chat message that arrives later.
Offers, answers, declines and hang-ups carry the id of their call, and `lib/calls/call-ids.ts` keeps what
belongs to a finished call away from the next one: a declined call does not ring again when its message
arrives, and a late hang-up does not end the call that came after it.

### Who is on the other side, and the second encryption (26 Dec 2026)

WebRTC encrypts every call (DTLS-SRTP), with certificates the two browsers make and the signalling server
passes on. So whoever controls that server, or takes someone's id on it first, could put a certificate of
their own. And its key exchange is an elliptic curve in most browsers: a recording made today could be opened
the day a large quantum computer exists. `lib/calls/seal` closes both between two apps that have it:

1. The offer, a chat message (end-to-end encrypted, signed by the device), carries the fingerprint of the
   caller's certificate, 32 secret bytes, and public keys made for this call (P-256 and X-Wing, that is X25519
   with ML-KEM-768).
2. The person who answers replies on the connection itself, before anything else is said on it, with a second
   secret sealed to those keys and a proof made with both. The caller checks it against the certificate it
   really sees, and answers with its own proof.
3. Then every frame of voice, picture and shared screen is sealed before the browser sends it and opened after
   it arrives, in SFrame format (RFC 9605, AES-256-GCM), with a key for each stream and direction.

| What happens | What the call does |
|---|---|
| The certificate or the proof is of someone else | It ends, and says why |
| The signalling server changes the name of the call in the dial | The name is not signed, so it decides nothing. The certificate is compared with those in the offers that person signed in the last minute; their next offer is waited for 4 s, in case they loaded the page again, and then the call goes to the device that signed the last one |
| Two of their devices answer | The first whose proof holds stays. The connection with the other is closed |
| Someone answers for them and passes for an older app | It ends when the signed answer of the person arrives and names another certificate, some 4 s later. Until then that someone hears the caller |
| The other app is older, or its browser cannot do it | It goes on as before, on DTLS-SRTP. The call settings do not say otherwise |
| Safari or Firefox on either side | Who is there is confirmed; the second encryption is not used until it has been tested on real devices. On GitHub it works in both engines when it is put on from the start, as the app does. Put on a running call, the H.264 picture of one side stopped in WebKit |
| The offer arrives after answering | The worker that seals is in the call from the start and lets everything through; it seals when the offer comes. Put on later, some browsers leave it out (Chrome 143 to 158) |
| A browser says it seals and does not | Whoever sees that what arrives does not open, or does not go through the worker, says so within some 3.5 s. Both go on without the second encryption, with sound, and the settings only say that the device is confirmed |
| The network changes, or a camera or a screen is added | The new connection is sealed from its first frame. A connection with another certificate is not answered |

The microphone and the camera are held back until both have the keys (about one round trip), and for 1.5 s at
most; what the other side sends in clear meanwhile is still heard. `NEXT_PUBLIC_CALL_SEAL=0` turns all of this off, `20%` leaves it for one in five accounts.

What it does not do:

- An older app cannot prove who it is. Someone who took its place, or who answers for a person that never does,
  would be noticed only by what is missing: the call settings do not say the device is confirmed.
- The proofs rest on the signatures of the chat, which are not post-quantum: they protect recordings made
  today, not a call attacked by someone who already has a quantum computer.
- The first bytes of each picture stay readable (its size, and whether it is a complete one), because the
  browser needs them to cut it into packets (`lib/calls/seal/codec.ts`). So do the size and the time of each packet.
- It has had no external review.

### Weak networks (3G, the edge of coverage)

The browser lowers the picture by itself, and does it well down to a good 3G. Below that, each side
decides once a second what it sends (`lib/calls/adapt.ts`): everything, a small picture (180 lines, 12 a
second), or only the voice. A stopped picture is not a camera turned off: the other side reads "Video
paused: weak connection", yours says "Paused", and it comes back by itself. After a path that was lost, a
call starts again with the small picture. `NEXT_PUBLIC_CALL_ADAPT=0` turns this off.

`scripts/ui/slow-link.mjs` slows one person's road to the relay (speed, queue, delay, losses in runs), with
the networks of Part 7 of `docs/plan/PROMPT_LLAMADAS_2026-12-24.md`.

### Voice → video

The camera button is shown in voice calls. Turning it on adds a camera track and sends it on a
resume connection (`reason: 'upgrade'`); the voice keeps going on the old connection until the new
one carries the call. The other side sees the video and can turn on its own camera the same way.
If the other app cannot take it (an older version), the camera is turned off again and the voice
call goes on.

Both sides need this version for recovery, screen sharing and the switch to video. With an older
app on the other side, calls behave as before.

## Server variables (Railway)

TURN is what connects calls behind mobile carriers (CGNAT), strict routers and many public Wi-Fi
networks, and what "Hide my IP address in calls" relies on. Set ONE option, as server variables
(never `NEXT_PUBLIC_`):

| Option | Variables |
|---|---|
| Cloudflare Realtime TURN (recommended) | `CLOUDFLARE_TURN_KEY_ID`, `CLOUDFLARE_TURN_API_TOKEN` |
| coturn with `static-auth-secret` | `TURN_URLS` (comma-separated `turn:`/`turns:` URLs), `TURN_SECRET` |
| Fixed credentials | `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` |

Credentials live 6 h; browsers fetch new ones 15 min before they expire, so long sessions keep
working TURN.

**Without any of these there is no relay at all.** The public `openrelayproject` relay that used to
be the fallback no longer allocates (every URL answers error 701, checked from ledgerchat.org on
12 Nov 2026), so it was removed: browsers get STUN only. Two people on the same network, or behind
friendly routers, still connect directly; a phone on a mobile carrier usually does not. Such a call
now stays on "Connecting" and ends after 40 s with "The call couldn't connect through this
network" instead of a running clock over silence. The browser console says
`No TURN relay configured` when this is the reason.

Cloudflare Realtime TURN, step by step (free tier: 1,000 GB a month):

1. dash.cloudflare.com → Realtime → TURN Server → Create. Name it `ledger-chat`.
2. Copy the **Turn Token ID** and the **API Token** shown once.
3. Railway → humanity-ledger → Variables: `CLOUDFLARE_TURN_KEY_ID` = the token ID,
   `CLOUDFLARE_TURN_API_TOKEN` = the API token. Deploy.
4. Check: signed in, `/api/calls/ice` answers `"source":"cloudflare"`.

### Own signalling server (required before heavy traffic)

On Railway, in the same project:

1. New → Docker Image → `peerjs/peerjs-server`.
2. Settings → Deploy → Custom Start Command:
   `peerjs --port $PORT --path / --key ledgerchat --proxied true --concurrent_limit 20000`
   (`--proxied` because Railway's proxy terminates TLS; the default limit is 5000 sockets).
3. Settings → Networking → Generate Domain, or add `peer.ledgerchat.org` (CNAME at your DNS).
4. Check: `https://peer.ledgerchat.org/` answers with a small JSON naming the PeerJS server.
5. In the web service's Variables: `NEXT_PUBLIC_PEERJS_HOST=peer.ledgerchat.org`,
   `NEXT_PUBLIC_PEERJS_KEY=ledgerchat`. Redeploy (they are build variables, passed by the Dockerfile ARGs).

The key is not a secret (it is in the page); it only keeps other apps off the server.

#### Background


By default PeerJS uses its free public cloud server (shared, best effort). One small Railway
service from the `peerjs/peerjs-server` image removes that dependency. Then set, as build
variables: `NEXT_PUBLIC_PEERJS_HOST` (e.g. `peer.ledgerchat.org`), and if needed
`NEXT_PUBLIC_PEERJS_PORT` (default 443), `NEXT_PUBLIC_PEERJS_PATH` (default `/`),
`NEXT_PUBLIC_PEERJS_KEY`. TLS is always used. All clients must use the same server: during the
switch, people on a page loaded before the deploy cannot reach people on the new one until they
reload.

Two people can be tried on one machine: `scripts/ui/calls-two-person.mjs` (CI: "Calls between two people").

## What the screen shows, state by state

| State | Screen |
|---|---|
| starting | From the tap: "Starting", while the microphone opens. Cancel sends nothing |
| calling | "Calling", with your own camera (mirrored) for a video call; Cancel stops the other phone ringing |
| ringing | Incoming call: Decline, Answer |
| connecting | The call screen with "Connecting" (it used to show the chat for up to 30 s) |
| active | Voice: name and clock; video: the other person's camera, yours small and mirrored |
| reconnecting | "Reconnecting…" (voice: under the name; video: a pill; minimised: the green bar) |
| voice refused by the browser (iOS) | "Tap to hear …" button above the controls |
| screen shared to you | Their screen over the call; it goes away as soon as they stop |

## Measurements

Each call records, on the device only (`lib/calls/metrics.ts`): time to the other person's stream
(`setupMs`), time to their voice playing (`firstAudioMs`), route (direct or relay) and round trip,
recoveries, and JavaScript memory every 30 s (Chrome and Edge). The last 10 calls are in
`sessionStorage["hl.call.metrics"]`; in the console, `window.__ledgerCalls` after a call ends.

## Validation checklist (two real devices)

Do each on two devices signed in as different accounts, with the browser console open where you can.

1. **TURN is served.** Signed in, open `/api/calls/ice`: `source` is `cloudflare` (or `coturn`,
   `static`) and `iceServers` has `turn:` URLs. `none` means no TURN is configured.
2. **Relay works.** Turn on Settings → "Hide my IP address in calls" on one side (relay only) and
   call. It must connect. In `chrome://webrtc-internals` the selected candidate pair is `relay`.
3. **Mobile ↔ Wi-Fi.** Phone on 4G/5G (Wi-Fi off), computer on Wi-Fi: voice and video calls connect,
   both hear each other, no echo.
4. **Time to first audio.** From tapping Answer to hearing the other person: target under 2 s on
   Wi-Fi, under 3 s through TURN.
5. **Network change.** During a call, switch the phone from Wi-Fi to mobile data. Expected:
   "Reconnecting…" then the call continues within a few seconds, same clock. If it cannot, it ends
   on both sides within 25 s.
6. **Voice → video.** In a voice call, tap the camera: the other side sees you within a few
   seconds; the voice is not interrupted. The other side taps its camera: both see each other.
7. **Screen sharing** (desktop): share in a voice call and in a video call; "Stop" and the browser's
   own stop button both end it; hang-up ends it.
8. **Loss.** In `chrome://webrtc-internals`, `inbound-rtp` (audio): `concealedSamples` stays low and
   `packetsLost` / `packetsReceived` under 2 % on a normal network. With RED negotiated (Chrome/Edge
   on both sides) the audio codec shows `red`.
9. **Hang-up and decline** end the call on both sides, and the call log shows the real duration.
10. **Measurements.** After each call, in the console, `window.__ledgerCalls.at(-1)`: `firstAudioMs`
    under 2000 on Wi-Fi, under 3000 through TURN; `heapMb` stays flat over a 30-minute call.
11. **Cancel while ringing.** Caller cancels: the callee's phone stops ringing at once.
12. **Devices released.** After a call the camera light is off and the browser shows no microphone
    in use.
13. **Ring anywhere.** The callee has another chat open, or the chat list, or Communities: the call
    rings with the caller's name; Answer opens the caller's chat. Decline and hang-up reach the caller.
14. **Hang up in any state.** Hang up while the other side is still "Connecting" or "Reconnecting":
    both screens close within a second (direct PeerJS signal, then XMTP for a device that was offline).
15. **Clock skew.** Set the caller's clock two minutes ahead: the call still rings.

## How many people

Measured on one machine with two processors (`scripts/load/signalling.mjs`, 26 Dec 2026), the relay and
18,000 people on it, each with an open socket:

| | "Still here" every 5 s (before) | Every 25 s (now) |
|---|---|---|
| Processor used by the relay, 30 calls a second | 8 % of one | 4.7 % of one |
| Memory for each person | 6.5 KB | 6.6 KB |
| An offer arrives in (half / 99 %) | 0.3 / 2.1 ms | 0.3 / 3.9 ms |

- 18,000 is the most this machine lets one program open, not the limit of the relay. By those numbers, 100,000
  people would need about 700 MB and a quarter of a processor; that has not been measured.
- `RELAY_PEER_MAX_CLIENTS` is 50,000 by default (it was 5,000). One address may hold one place in twenty; somebody with
  many addresses can still fill it.
- One relay is one process: people on two relays do not find each other. It holds nothing on disk, and a restart that
  takes seconds has everyone back within about 45 s.
- Media does not pass through it. With "Hide my IP address in calls" on, the media goes through TURN, which is
  paid by the gigabyte: about 0.5 MB a minute for each side of a voice call and up to 19 MB for video in HD.

## Known limits

- PeerJS peer ids are derived from the account address and are not authenticated by the signalling
  server: someone who registers another person's id first can receive the direct ring meant for them. Between
  two apps with `lib/calls/seal` that person is found out and the call ends; with an older app it is not.
- Group calls are separate (community calls) and not covered here.
- Phone and tablet browsers (iOS, most Android) have no screen capture for web pages: the share
  button is shown only where `getDisplayMedia` exists on a computer. On a Mac the browser itself needs
  Screen Recording permission in System Settings; the error says so.
- The caller's address in the PeerJS metadata is a display hint until the XMTP offer (signed by the
  caller's XMTP identity) arrives; it is accepted only when it matches the PeerJS id the call came from.
