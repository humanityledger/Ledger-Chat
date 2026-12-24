# Blind mailboxes: hiding who talks to whom, even from ourselves

**Status: laboratory, 23 December 2026.** Class (d), our proposal. It runs at `/lab` and between two phones when two servers are given. **It is not connected to the chats of Ledger Chat, no cryptographer from outside has reviewed it, and today no second organisation runs a server.** Until those three change, nobody may write that Ledger Chat hides who talks to whom.

## 1. The problem

The messages of Ledger Chat are encrypted with MLS through XMTP. That hides what is said. It does not hide who says it to whom, or when: `docs/security/THREAT_MODEL.md` lists it as not addressed, and with our own message backend (from 2027) we would be the ones able to see it.

## 2. The idea

1. A **hall** of boxes of 256 bytes. Each person owns four.
2. Time goes in **rounds** of two seconds. In each round every phone seals all of its four boxes, with something to say or not. Without the key, a message and an empty box look the same.
3. Each phone reads four boxes per round, wanted or not, **without saying which**. It gives each of two servers a list with half of the boxes, at random; the two lists differ in the wanted box and nowhere else. Each server adds up (XOR) the boxes of its list. The two sums differ in exactly the contents of the wanted box.
4. The lists are not sent: each is opened from a short key (83 bytes in a hall of 1,024 boxes).

What one server receives is a random list. It would be the same list if the phone wanted any other box.

## 3. What it promises, and against whom

| Attacker | What it learns | Why |
| --- | --- | --- |
| One of the two servers, honest or not, with everything it receives | That you use it, your address on the network, when your phone is there | The lists hide the box as long as AES-128 is a good generator (Boyle, Gilboa and Ishai) |
| **Both servers together** | **Who talks to whom** | They compare the lists. In one round, always |
| Whoever watches the network of one phone | That you use it, and when | Sizes, order and number of requests do not depend on what you do, and all of a round leave before the phone looks at what arrives |
| Whoever steals a phone during a conversation | The conversation from then on | Past rounds are gone: each round has its own key, used once and destroyed |
| A server that changes the hall | Nothing; the phone stops | Both servers answer with the digest of the hall they read. If they differ, the phone stops |
| A server that answers with a wrong sum | Nothing: the envelope does not open, that round is lost, and what the phone sends next does not change | The authentication of AES-GCM, and constant traffic |

It does **not** promise:

- **Hiding when you are there.** See section 5: this alone is enough to find most pairs. Only phones that are always there avoid it, and a closed application cannot be.
- **More company than there is.** You are hidden among the people who are in the hall. With three people in it, there are three.
- **What people do.** A server that cuts off one person and sees another one close the application learns something. The phone does not react; its owner may.
- **Service.** Any of the two servers can refuse to answer, and a crowd can fill the hall.
- **Healing.** If someone takes the state of a conversation, there is no new secret later that puts them out. MLS and the double ratchet do that; this does not.
- **Every trace of time.** An empty place does the same work as a full one, but JavaScript gives no promise about microseconds, and we have not measured them.
- **Safety of the page.** Whoever serves the code can change it, as with every web page.

There is no public-key cryptography in it: the secret of a conversation is 32 random bytes that go from one screen to the other. So the attack that a quantum computer has on elliptic curves has nothing to attack here. The envelopes use AES-256-GCM, the chain HKDF-SHA-256, and the lists AES-128. The page itself still travels over TLS.

## 4. What is ours and what is not

The techniques are published. Private reading with two servers and short keys: Boyle, Gilboa and Ishai, *Function Secret Sharing: Improvements and Extensions*, CCS 2016 ([eprint 2018/707](https://eprint.iacr.org/2018/707)). Hiding who talks to whom with constant traffic and private reading has been built before, among others by [Talek](https://eprint.iacr.org/2020/066) (ACSAC 2020), [Express](https://people.csail.mit.edu/henrycg/pubs/sec21express) (USENIX Security 2021) and [Myco](https://sky.cs.berkeley.edu/project/myco/) (IEEE S&P 2025). Myco grows better than this design: its cost per person grows with the square of the logarithm of the number of people, and ours grows with the number of people.

So it is false to say that no protocol has this. What we have not found is a chat that people use every day that does it, and we have not looked at every one: **not verified**. The parts that nobody has solved for a phone in a pocket, and where a scientific contribution would be, are in section 7.

## 5. We attacked it

`npm run blind:attack`. The attacker holds one server and all it receives, and must say which of two people somebody reads. Knowing nothing is 50 %.

| Attack | Right | Band of pure luck (99 %) |
| --- | --- | --- |
| Lead server: counts who is in the lists, 200 rounds of the same conversation, 3,000 cases | 50.7 % | 47.6 to 52.4 % |
| Second server: the same | 49.6 % | 47.6 to 52.4 % |
| Lead: learns from 40,000 keys of each, 20,000 cases | 50.5 % | 49.1 to 50.9 % |
| Second: the same | 50.0 % | 49.1 to 50.9 % |
| Message or empty box, from the envelope, 40,000 cases | 50.0 % | 49.4 to 50.6 % |

The same attacker where it can win, to know that it is awake:

| Control | Right |
| --- | --- |
| A phone with a defect: asks for its box 5 % too often | 71.1 % |
| A key with one bit that depends on the box | 100 % |
| Both servers together | 100 % |

And what the technique does not hide. A model of 64 people who open the application six times a day at random, and whose contact opens it at the same time in 3 of every 10. The attacker only counts coincidences; luck is 1.6 %:

| Days watched | Finds the other person | With every phone always there |
| --- | --- | --- |
| 1 | 81.9 % | 0.3 % |
| 3 | 99.7 % | 1.6 % |
| 7 | 100 % | 1.6 % |

The numbers of the model are ours, not measured on people. The conclusion does not depend much on them: **hiding the box without hiding the hours is not enough.**

[WAKEUP_PRIVACY.md](WAKEUP_PRIVACY.md) is what we did about it: a wake-up schedule that is a function of the clock alone, which, in its own simulation (256 people, 14 days), takes the pairs found from 100 % with ordinary pushes to 1.4 %, against a floor of 0.8 %, and costs 2.19 % of battery a day and up to an hour of waiting on an iPhone. Also simulated, also unreviewed.

With five lines and a band of 99 %, about one run in twenty shows one of them outside by luck: run it again, and worry if it is the same line. Four runs on 23 December gave 49.3 to 50.8 %.

This looks for mistakes in our code. It does not prove that no better attack exists.

## 6. What it costs

Measured on one core of a Xeon at 2.1 GHz.

| What | Boxes | Measured |
| --- | --- | --- |
| The server of the laboratory (Node.js), all the readings of a full hall | 1,024 (256 people) | 0.30 s of a core per round of 2 s |
| The same | 4,096 (1,024 people) | 4.6 s: does not fit in one core |
| In C with AVX-512 (`scripts/blind/bench.c`), one reading per box | 16,384 | 0.36 to 0.52 s |
| The same | 65,536 | 6.9 to 7.5 s |
| The same | 262,144 | 124 s |
| The same | 1,048,576 | 2,167 s |
| The phone's part (Node.js on the same core, not a phone) | 1,024 | 1.3 ms per round |
| Traffic of a phone, bodies only | 1,024 | 3.9 KB per round, 7 MB per hour |

Four times the people cost about sixteen times the work. Beyond some tens of thousands of people in one hall this needs many machines, smaller halls (which hide less) or another technique, such as Myco's. **Battery, real phones and real mobile networks: not measured.**

## 7. What is missing, in order

1. **A second organisation** with nothing in common with us, that runs the second server. Without it there is no privacy to speak of, whatever the code says.
2. **Outside review** of the design and of `lib/blind`, by people who do this for a living.
3. **The hours.** Phones that are always there without spending the battery, or a small always-on stand-in for each phone that neither server can link to it. We have a design, only simulated: [WAKEUP_PRIVACY.md](WAKEUP_PRIVACY.md). Not solved on a phone, here or anywhere we know of.
4. **Notifications** through Apple and Google that do not say who wrote to whom. The same design covers them, and it has never woken a real phone.
5. **Groups, attachments and calls.** None of it fits in 216 bytes every two seconds.
6. Only then, a proposal to carry real chats, behind a switch, with the text of the threat model changed at the same time.

## 8. Try it

`/lab` needs nothing: both servers and eight phones run inside the page.

Between two phones, on servers of your own:

```
BLIND_ROLE=second BLIND_SYNC_KEY=<32 or more characters> BLIND_ORIGINS=<the page> PORT=8791 npm run blind:server
BLIND_ROLE=lead   BLIND_SYNC_KEY=<the same> BLIND_SECOND_URL=http://127.0.0.1:8791 BLIND_ORIGINS=<the page> PORT=8790 npm run blind:server
```

and build the page with `NEXT_PUBLIC_BLIND_MAILBOX_A` and `NEXT_PUBLIC_BLIND_MAILBOX_B` (https outside your machine). While `NEXT_PUBLIC_BLIND_MAILBOX_B_OPERATOR` is empty, the page says that both servers are ours and that we could know who talks to whom. Set it only with the name of an organisation that really runs the second one.

| File | What |
| --- | --- |
| `lib/blind/dpf.ts` | The two keys and their lists |
| `lib/blind/hall.ts` | A server: who owns what, rounds, the sum, the digest |
| `lib/blind/talk.ts` | The conversation: keys per round, envelopes, resending |
| `lib/blind/client.ts` | A phone: the same every round |
| `lib/blind/wire.ts`, `serve.ts` | The bytes on the network, and the server |
| `scripts/blind/attack.ts`, `bench.c` | The attack and the scale |
| `test/unit/blind/blind.test.ts` | What each piece promises, tested |
