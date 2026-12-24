# Wake-ups that say nothing: the hole every private messenger leaves open

**Status: research, 24 December 2026.** Class (d), our proposal. The design is simulated, not deployed: **no part of this
runs in the chats of Ledger Chat, it has never run on a real phone, and no cryptographer from outside has reviewed it.**
Until that changes, nobody may write that Ledger Chat hides who talks to whom. This continues
[BLIND_MAILBOXES.md](BLIND_MAILBOXES.md), whose §5 found the hole that this document is about.

## 1. The hole

Twenty years of work hides *which box* a phone reads. Talek (ACSAC 2020), Express (USENIX Security 2021) and Myco
(IEEE S&P 2025) each hide the box from a server that holds the mailbox, and each assumes a client that is always there.

A phone is not always there. It sleeps, and it is woken by Apple or Google, who see which application was woken, on
which device, and when. So the private-reading literature hides the contents of the request and leaves the *existence
and timing* of the request in the hands of two companies that answer subpoenas. Myco names private notifications as an
open limitation. Talek says it does not hide when a user connects.

Our own attack in `BLIND_MAILBOXES.md` §5 showed what that costs: an attacker who knows nothing but the minutes each
phone was awake found the other person in 82 % of pairs within a single day. The cryptography was intact the whole time.

**The claim of this document: the wake-up can be made to carry zero information about the traffic, by construction, and
what is left to measure is not cryptography but human behaviour.**

## 2. Why it is zero by construction, and not by noise

Let `W(u)` be the set of minutes at which device `u` is woken, and `M` everything anyone sent that day.

> If the schedule is a function of the clock alone — every device wakes at the same minutes, reads exactly one round, and
> reads it whether or not anything was sent to it — then `W(u)` is determined before `M` exists. A quantity fixed in
> advance cannot carry information about a later one: `I(W ; M) = 0`.

That is the whole argument, and it needs no assumption about AES, about the number of users, or about what the attacker
can compute. It is not anonymity among a crowd; it is a channel with nothing on it. Express, Talek and Myco all buy
their privacy with cover traffic the client sends *when it is awake*; none of them makes the waking itself independent.

Three things break the argument, and they are the subject of the rest of this document:

1. **The person.** Seeing a notification, a human opens the application, and that is traffic-dependent.
2. **The platform.** Apple and Google decide which wake-ups to deliver. §7.
3. **The round.** If a wake-up must catch up on many rounds, the design does not fit on a phone. §6.

## 3. The designs we compared

| Name | What the phone does |
| --- | --- |
| today's messengers | a push wakes the phone the moment a message is sent to it |
| schedule, app never opened | one global schedule, one read per wake-up, the person never opens the application |
| schedule + app opened | the same, but seeing a notification the person opens the application and answers |
| + linger after closing | the same, and the person keeps reading a while after the conversation ends |
| + decoy sessions | the application also opens itself when nobody is there |
| + one read per wake-up | the device reads at the wake-up, so the person answers at their own pace and not on the minute |

## 4. The attack, and the controls that make it believable

`scripts/blind/presence.c`. The attacker sees, for every device, the minutes it was awake, and nothing else: no
addresses, no sizes, no contents. It must name each person's correspondent out of 255 candidates.

For each pair it counts the minutes when one was active and the other became active within W minutes, and compares that
with what independence would give, as a z-score — which is what stops the most talkative person from being everybody's
answer. It does this for two ways of looking (every event, or only the minutes the application is open), for
W ∈ {0, 2, 10, 30, 60}, and in both directions, because who answered whom is not known in advance. **It then keeps
whichever of those ten attacks did best, which is more than it could know to do.** A design that survives an attacker
with hindsight survives a real one.

Giving the attacker that hindsight raises its floor: with ten tries it finds something by luck more often than pure
chance would. So every number below is read against a **floor** — the same attack against a pairing drawn at random,
where by construction there is nothing to find.

| Control | 7 days | 14 days | What it proves |
| --- | --- | --- | --- |
| today's messengers (must win) | 98.5 ± 0.3 % | 100.0 ± 0.0 % | the attack is awake |
| the design, each phone on its own clock (must win) | 12.7 ± 0.4 % | 28.1 ± 0.5 % | one clock is doing the work, not the schedule |
| the design, one clock for everybody, person opens the app (must win) | 9.3 ± 0.5 % | 20.8 ± 0.5 % | the human layer leaks, as §2 predicts |
| the full design, random pairing (must find nothing) | 1.0 ± 0.1 % | 0.8 ± 0.1 % | the floor |
| today's messengers, random pairing (must find nothing) | 1.1 ± 0.1 % | 0.9 ± 0.1 % | the floor does not depend on the design |

Three earlier versions of this attack were thrown away for failing a control: one scored exactly chance everywhere
because it only counted same-minute coincidence; one grew weaker when given more data, because a universal component
inflated the expectation; one mixed z-scores from different ways of looking, so a coincidence of two clocks drowned the
real signal. The controls are what caught all three. They are the reason the table above is in this document.

## 5. What each piece of the design is worth

256 people, a wake-up every 20 minutes, 20 runs, ± is the standard error of the mean. Pure chance is 0.39 %.

| design | 1 day | 3 days | 7 days | 14 days |
| --- | --- | --- | --- | --- |
| today's messengers | 30.3 ± 0.8 % | 77.1 ± 0.8 % | 98.5 ± 0.3 % | **100.0 ± 0.0 %** |
| schedule, app never opened | 1.1 ± 0.1 % | 1.0 ± 0.1 % | 0.9 ± 0.1 % | 1.0 ± 0.1 % |
| schedule + app opened | 1.4 ± 0.1 % | 3.4 ± 0.3 % | 9.3 ± 0.5 % | **20.8 ± 0.5 %** |
| + linger after closing | 1.5 ± 0.2 % | 2.6 ± 0.2 % | 5.2 ± 0.4 % | 11.0 ± 0.4 % |
| + decoy sessions | 1.1 ± 0.1 % | 1.1 ± 0.1 % | 1.2 ± 0.1 % | 1.7 ± 0.1 % |
| **+ one read per wake-up** | 0.9 ± 0.1 % | 1.0 ± 0.1 % | 1.1 ± 0.1 % | **1.4 ± 0.1 %** |
| floor: nothing there to find | 0.9 ± 0.1 % | 0.8 ± 0.1 % | 1.0 ± 0.1 % | 0.8 ± 0.1 % |

Four things to read out of it, including the ones that are not good news:

1. **Today's messengers lose completely.** Not 60 %, not 90 %: every pair, from wake-up times alone, in a fortnight.
2. **A schedule alone is not enough.** 20.8 % at a fortnight. Hiding the wake-up while the person still opens the
   application the moment they see a notification moves the leak from the radio to the hand. This is the finding we did
   not expect and the reason the design has three more lines.
3. **Lingering makes it worse, not better.** 11.0 % against 1.7 % for the line above it: a long session after a
   conversation is itself a signal, and two people who linger together are easier to pair than two who do not.
4. **The full design does not reach the floor.** 1.4 ± 0.1 % against 0.8 ± 0.1 %. It is about 70 times better than
   today's messengers and still, after a fortnight, measurably above nothing. We do not know whether what remains is the
   decoys being too few or our model of a person being too regular. **It is not zero, and we do not claim zero.**

## 6. What it costs

**Bytes: measured**, by reading the constants of `lib/blind/{params,dpf,wire}.ts`. One read of a hall of 1,024 boxes is
340 bytes sent and 1,056 received, at each of two servers: **2.73 KB per wake-up**, 3.52 KB in a hall of 65,536.
Sending a message is 1,068 bytes to each server. None of it depends on whether anything was said.

**Battery: modelled, never measured.** From the LTE state machine of Huang et al. (MobiSys 2012) — 0.31 J to promote the
radio, a tail of 11.6 s at 1.06 W, 0.0025 J/KB — on a phone of 11.5 Wh. The tail dominates: the data is 0.7 % of the
energy of a wake-up. **This figure is worth what the model is worth, and we have not held a phone.**

| period | attack, 14 days | wake-ups/day | worst wait | battery/day |
| --- | --- | --- | --- | --- |
| 5 min | 1.8 ± 0.1 % | 288 | 5 min | 8.78 % |
| 10 min | 1.6 ± 0.1 % | 144 | 10 min | 4.39 % |
| 15 min | 2.0 ± 0.2 % | 96 | 15 min | 2.93 % |
| 20 min | 1.4 ± 0.1 % | 72 | 20 min | 2.19 % |
| 30 min | 1.5 ± 0.1 % | 48 | 30 min | 1.46 % |
| 60 min | 1.1 ± 0.1 % | 24 | 60 min | 0.73 % |

**The period is hardly a privacy dial.** Across a factor of twelve the attack stays between 1.1 and 2.0 %. The differences
are larger than their standard errors, so we do not say they are nothing; they are small, and they do not favour waking
more often. §2 says why the schedule itself carries nothing whatever its spacing: what is left is the person. So the
period is chosen mostly against battery and waiting, which is a far easier conversation to have with a user than a
privacy trade-off would be.

**The round and the wake-up have to be one clock.** The laboratory runs rounds of 2 seconds, which is right for someone
watching a screen. A phone waking every 20 minutes would have to read 600 rounds at each wake-up not to miss anything:
**115 MB a day instead of 197 KB**, a factor of 587. Either the round grows to the wake-up period — and the hall then
holds a message for `KEEP_ROUNDS` × 20 min ≈ 2 h — or the design does not fit on a phone. We had not seen this before
running the numbers, and it constrains the product more than the cryptography does.

## 7. What a real phone does to it

Apple's documentation asks for no more than two or three background notifications an hour. Its engineers, in the
developer forums, put it lower and harder: one or two an hour **across every application on the device**, never
guaranteed, and never delivered at all to an application the user force-quit. Android throttles the same way through
Doze and App Standby.

Taken at face value that kills a 20-minute schedule. It does not, and the reason is the argument of §2: **the throttling
depends on the state of the device, not on our traffic.** A wake-up the platform drops is simply the next one. What is
lost is punctuality, and punctuality was never what the privacy rested on.

| wake-ups delivered | attack, 14 days | floor | mean wait | 95th pct wait |
| --- | --- | --- | --- | --- |
| 100 % (3.0/hour) | 1.4 ± 0.1 % | 0.8 ± 0.1 % | 11 min | 20 min |
| 67 % (2.0/hour) | 1.4 ± 0.1 % | 0.9 ± 0.1 % | 21 min | 57 min |
| 33 % (1.0/hour) | 1.1 ± 0.1 % | 1.0 ± 0.1 % | 52 min | 150 min |
| 10 % (0.3/hour) | 1.0 ± 0.1 % | 1.1 ± 0.1 % | 192 min | 562 min |

The laboratory works out the wait at two wake-ups an hour for any period (`appleShare` in `lib/blind/wake.ts`). A timetable
of 5 minutes asks for twelve and gets the same two, so on an iPhone it is no faster than one of 20.

So the honest product statement is not "privacy costs you nothing". It is: **privacy costs you waiting, and on an iPhone
under background wake-ups alone a message can take an hour.** A messenger that only did this would be unusable, which is
why the design has two speeds: the schedule while the application is closed, and full-speed rounds while it is open —
with decoy sessions so that the application being open says nothing either.

## 8. How many people have to be there

| people in the hall | attack, 14 days | floor | chance |
| --- | --- | --- | --- |
| 32 | 9.7 ± 0.9 % | 7.6 ± 0.8 % | 3.23 % |
| 64 | 4.8 ± 0.5 % | 4.4 ± 0.4 % | 1.59 % |
| 128 | 2.9 ± 0.3 % | 1.9 ± 0.2 % | 0.79 % |
| 256 | 1.4 ± 0.1 % | 0.8 ± 0.1 % | 0.39 % |
| 512 | 0.7 ± 0.0 % | 0.5 ± 0.1 % | 0.20 % |

The residue tracks the floor at every size: the design does not stop being a hall with few people in it. With 32 people
it is a hall with 32 people in it, and that is a property of the idea, not of this implementation.

## 9. What is not verified

- **No phone.** Every battery figure is a model. Nobody has run this on iOS or Android, and §7 is read off Apple's
  documentation and its engineers' answers, not off a device we hold.
- **No people.** The human layer — 25 openings a day, four conversations, five turns, answers 3 times in 4 — is ours. The
  conclusions of §5 depend on it. We think points 1 and 2 are robust to the parameters and we have not proved it.
- **No review.** No cryptographer outside this project has read §2.
- **No deployment.** Nothing in Ledger Chat wakes on a schedule today. The chats use XMTP, which uses ordinary pushes.
- **The attack is ours.** It looks for errors in our design. It does not prove that no better attack exists, and the
  1.4 % residue of §5 is an upper bound on our own cleverness, not on anyone's.
- **A second organisation** still has to run the second server, or both halves are ours and §2 protects nobody from us.

## 10. Reproducing it

```
gcc -O3 -march=native -o /tmp/presence scripts/blind/presence.c -lm && /tmp/presence 20
```

Twenty runs take one to four minutes. Every number in this document comes out of that command, except the
byte counts of §6, which come out of the constants, and the figures of §7, which come from Apple.

## 11. Sources

- Raymond Cheng et al., **Talek: Private Group Messaging with Hidden Access Patterns**, ACSAC 2020 — hidden access
  patterns, and the statement that it does not hide when a user connects.
- Saba Eskandarian, Henry Corrigan-Gibbs, Matei Zaharia and Dan Boneh, **Express: Lowering the Cost of Metadata-hiding Communication with Cryptographic
  Privacy**, USENIX Security 2021.
- Darya Kaviani, Deevashwer Rathee, Bhargav Annem and Raluca Ada Popa, **Myco: Unlocking Polylogarithmic Accesses in Metadata-Private Messaging**, IEEE S&P 2025 — names private
  notifications as an open limitation.
- Junxian Huang et al., **A Close Examination of Performance and Power Characteristics of 4G LTE Networks**, MobiSys
  2012 — the energy numbers of §6.
- Elette Boyle, Niv Gilboa and Yuval Ishai, **Function Secret Sharing**, EUROCRYPT 2015 — the lists of §2 of
  `BLIND_MAILBOXES.md`.
- Apple, *Pushing background updates to your app* (`content-available`, `apns-push-type: background`,
  `apns-priority: 5`, "don't try to send more than two or three per hour"), and the answers of Apple engineers in the
  developer forums giving one to two an hour across all applications, with no guarantee.
