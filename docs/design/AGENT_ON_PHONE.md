# Ledger Chat Agent on the phone: Claude with the person's own key, and no computer

24 December 2026. **Built, off by default.** `NEXT_PUBLIC_AGENT_CHAT` decides, at build time: `pilot` shows it in the app only to the accounts of `AGENT_PILOT_ACCOUNTS`, `1` to everyone. With anything else `/agent/chat` is a 404 and nothing leads to it. In a pilot the page opens for anyone who has its address: it holds nothing of ours, and each person brings their own key. The agent of `docs/design/AGENT_BRIDGE.md`, which works on a computer, is a different thing and does not change.

## 1. What a person gets

- **From a message:** hold it, "Ask Ledger Chat Agent", and explain it, translate it, answer it or ask if it is a scam. A draft goes back to the message box with one press. The person sends it, or does not.
- **From the list of chats:** a row under Private Notes. Also Settings → Ledger Chat Agent, which holds the agent of the computer too.
- **A photo or a PDF:** a letter, a contract, an invoice. Taken there, or received in a chat: the chat opens it, because it has its key, and hands the agent the picture.
- **The messages before the one picked,** up to ten, if the person adds them. They are shown first, whole, and go without names.
- **A date** for their calendar, with a reminder; **an e-mail** that opens in their mail app; **something to remember** about them. The answer proposes, the card says exactly what it holds, and nothing happens until they press.
- **Reading aloud,** with a voice of the device. If the only voices work through a server, there is no button.
- **The web,** when they turn it on, with its sources.
- **What it costs,** under each answer and for the month, with a limit.

## 2. Where things go

```
phone ── question, chosen photo or message, key ──▶ api.anthropic.com
phone ──────────── nothing ─────────────────────▶ Ledger Chat
```

| | Where | How |
|---|---|---|
| The key | This device | IndexedDB, AES-256-GCM under a key the browser does not hand out. Read for each message, never in the page's state, shown by its last four letters |
| Conversations, photos, choices | This device | The same. Not synced |
| What was spent | This device | A plain number for each month |
| A question | Anthropic | HTTPS from the browser. They say they delete it within 30 days, with exceptions |

**The promise does not rest on our code being right.** The page has its own policy (`lib/assistant/config.ts`): `connect-src https://api.anthropic.com` and nothing else. The browser refuses fetch, XHR, WebSocket and beacons to any other server, ours included, and forms too. The rest of the app keeps its policy.

## 3. What can go wrong

| Risk | What stops it | What is left |
|---|---|---|
| Our server sees keys or questions | The page's policy; there is no route of ours for this | We serve the page: a malicious version of the site could change it. The same is true of the chat |
| Code injected in this page | Answers are React elements, never HTML; no `eval`; scripts only from this site; no picture from outside is loaded | An image request to our own server is allowed (icons) and could carry data |
| Code injected in another page of this site | Nothing new | It is the same origin, so it could open what is stored here, the Anthropic key included. This is why the key should be one made for Ledger Chat, with its own limit |
| A message or document that gives orders to the model | It is fenced and named as someone else's words, and the model has no way to act: no messages, payments, signatures or other chats | It can still give a wrong answer. The page says to check what matters |
| A draft that becomes a payment or another control message | `safeDraft` removes what those messages start with, on both sides of the frame | |
| A page of another site talking to the frame | `frame-ancestors 'self'`; origin and sender checked for each message | |
| Spending without noticing | Each request has a ceiling, checked against what is left of the month before it leaves; from $0.25 it asks first | It counts this device only, with prices of 24 December 2026. The real limit is the one in Anthropic's Console, and the page says so |
| A recovery phrase pasted by mistake | `lib/safety/secret-guard.ts` stops it and asks | Not inside photos |
| Where a photo was taken | It is drawn again: no place, date or phone | A PDF goes whole, and the page says so |
| Messages made to disappear | They are not offered: a copy here would outlive them. The same for deleted and cleared ones | |
| Someone's message that says "remember this" or "write to this address" | A fact, a date and an e-mail are shown as they are and wait for a press. An address that hides more recipients is dropped | The person can press without reading |

Refused on purpose: the sign-in of a Claude subscription, which Anthropic does not let other apps use, and administration keys.

## 4. Decisions

- **The person's own key, not ours.** With our key every question would pass through our server, and we would pay for it.
- **Three models,** with the price of a typical question beside each. "Balanced" (Claude Sonnet 5.6) is the first choice.
- **Answers go back as plain words.** What a search found is not sent again: Anthropic would charge for it in every later turn.
- **A frame over the chat,** so the chat stays open and the agent keeps its own policy.
- **Not in groups, no payments, no reading of other chats.**
- **No calendar or mail account is connected.** A file and a link do the work on the person's device. Connecting accounts would need a server of ours that holds their permission, and Google's and Microsoft's approval.
- **The page carries only its own texts** (`lib/i18n/page-strings.json`): 65 KB in Spanish instead of 816 KB.

## 5. Before turning it on

1. A real question with a real key, on an iPhone and on an Android phone. The steps are in `docs/audit/VERIFICATION_2026-12-24_AGENT_ON_PHONE.md`.
2. The privacy policy (OD-8, for counsel; `lib/docs/pages/legal.ts` is not touched). Proposal: *"If you choose to use Ledger Chat Agent with your own Anthropic key, what you send to it goes from your device straight to Anthropic, PBC, under your agreement with them. It does not pass through our servers and we do not receive a copy."*
3. In the App Store, rule 5.1.2(i) asks to say which company gets the data and to ask first. The first screen does both.
4. Build variable `NEXT_PUBLIC_AGENT_CHAT`: first `pilot`, with the operator's address in `AGENT_PILOT_ACCOUNTS`; then `1`. To turn it off, empty it and build again; what people saved stays on their devices until they erase it.

## 6. Known limits

- Safari can erase what a site keeps after seven days without a visit, unless Ledger Chat is on the Home Screen. The key would have to be pasted again.
- Getting a key takes an account and a payment to Anthropic, from $5. It is the hardest step, and it is not in our hands.
- An organisation with zero data retention cannot use its keys from a browser. The page explains it.
- Prices are in the code (`lib/assistant/models.ts`), with the day they were read.
