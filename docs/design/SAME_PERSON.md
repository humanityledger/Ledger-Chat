# Is it still the same person?

**23 December 2026. On in every one-to-one chat; `NEXT_PUBLIC_SAME_PERSON=off` turns it off.** Class (d), our proposal. No cryptographer from outside has reviewed it.

## 1. The problem

Encryption protects a conversation with whoever holds the keys of an account. It does not say that the person behind it is still the same one. When a contact changes phone, or someone takes their account, every chat shows about the same thing: "the safety number changed, compare it". In a study with Signal's users, 13 % managed to do that comparison ([summary and source](https://arxiv.org/pdf/2210.09940)).

## 2. What it does

Each device is an XMTP installation with an Ed25519 key of its own, and its identifier is that public key. Your phone remembers the devices of each contact. When a new one appears, it stays **not confirmed** until one of these speaks for it:

| Who | What is needed | Who you trust |
| --- | --- | --- |
| **A device you already knew** | The person says "it is mine" on it, with Face ID when the account has a passkey. Letting in a computer from the phone counts as saying it | Nobody else: your phone checks the signature |
| **People you both know** | Two, whom you have written to and known for a week or more, check it is them. It counts after 12 hours | That those two were not deceived |
| **The same document as before** | The person opened the account on that device with the same document | Our server, and the proofs of ZKPassport, which rest on BN254 (`docs/security`, `/docs/bn254`) |
| **You** | You talked to them and say so | Yourself |

A device you knew can also say **"it is not mine"**. That wins over everything except your own check, also when it comes later.

Until then the chat says so, and paying, giving a gift or opening an agreement **from the chat** first asks you to check who it is. Writing and calling go on as always: calling is how you find out.

## 3. What travels, and what we see

Hidden messages inside the encrypted conversation, one per chat and per piece of news. Our server stores nothing and sees nothing new. The exception is the document: the server signs a statement about one device and forgets it.

What a contact says about you reaches the others closed with a key made from that contact's identifier: whoever already knows them can open it, and the rest see that there is something and not who. **It is a courtesy, not a wall**: someone with a list of identifiers can try them one by one. That is why the person who confirms is told that common contacts can see it, and can say no.

## 4. Against whom

| Attacker | What happens |
| --- | --- |
| Takes the wallet key and adds a phone | Everybody sees "not confirmed". The thief's own yes is worth nothing. The person's phone asks if it is theirs, and removes it |
| Also throws out the old devices | Still not confirmed: who speaks must be in the account at that moment |
| Steals an unlocked phone and vouches for their own | Face ID is asked, if the account has a passkey. Another device of the person can take it back |
| Makes two accounts and has them vouch | They do not count: you have not written to them |
| Deceives two friends | The 12 hours give the person time to object, if they still have a device |
| Our server | Cannot vouch as a device or as a contact. It could lie about a document |
| Forges a ZKPassport proof by breaking BN254 | Would need the identifier of the person's document, which only our server has as a keyed fingerprint |

## 5. What it does not do

- It says nothing about who someone is **the first time**. What is there on the first day is what is remembered; clearing the browser starts again.
- It does not stop someone who deceives or forces the real person, on their own phone.
- An account opened with an Ethereum wallet and no passkey confirms with a tap, without Face ID.
- If the person confirms the new phone and removes the old one before a contact opens the chat, that contact has to check it.
- Payments started **outside** the chat (from the wallet, to an address) do not ask.
- Groups and communities: not yet.
- With one device lost and none left, a week of friendship and two people are needed. There is no shortcut, on purpose.

## 6. Phone numbers

Studied on 23 December and **not built**. A number can be turned into a private and unique mark, but not with a hash, and it answers another question.

- **A hash of a number hides nothing.** There are so few numbers that a computer tries them all, and it has been done with the ones the big messengers used ([eprint 2020/1119](https://eprint.iacr.org/2020/1119)). It needs a secret that never leaves a second party, or a proof over something signed.
- **Someone has to certify that the number is yours:** the operator, or a text message. Google already offers the first on Android with some operators ([Firebase PNV](https://firebase.google.com/docs/phone-number-verification/pricing)). A proof can then hide the number, but not remove that trust.
- **A number is not a person.** It is bought, shared, reassigned, and stolen by swapping the SIM, which is how most accounts are taken. So it must never confirm "it is still the same person".

It could serve to find friends without giving us the address book, and to make mass accounts dearer. Both need an operator service or paid messages: a decision of the operator of Ledger Chat.

## 7. Where it is

| File | What |
| --- | --- |
| `lib/same-person/core.ts` | The rules, with no network |
| `lib/same-person/service.ts` | What this device remembers, reads and sends |
| `lib/same-person/document.ts`, `document-check.ts` | The document, on the server and on the contact's phone |
| `hooks/useSamePerson.ts`, `components/chat/same-person/` | The chat |
| `components/link/SamePersonCard.tsx` | Settings, Linked devices |
| `test/unit/same-person/` | Several people and their phones, and the thieves of section 4 |
