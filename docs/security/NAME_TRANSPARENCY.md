# The log of names

**Status, 25 December 2026: code, off.** Class (d), our proposal over published techniques. No cryptographer from outside has reviewed it. Until it is on, nobody may write that Ledger Chat proves who has a username.

## The problem

Messages are end to end encrypted, but somebody has to say which account `@ana` is, and that is our server. A server that is broken into, or forced, could answer with another account. The person who asked would write to a stranger, with perfect encryption, and nobody would know. Comparing safety numbers finds it; almost nobody does.

## What it does

1. **The answer is written down before it is given.** Each change of who has a name is one entry of a log that can only grow. If the table of usernames and the log differ, the entry is added first. A change made by hand in the database is logged too, the first time it is used.
2. **The device checks before it opens a chat.** The answer comes with a proof: the signature of the log, that everything this device saw before is still in it, that the map is the one of its last entry, and that the map gives this account for this name. If one link fails, nothing opens.
3. **Two people compare.** Now and then a chat carries, hidden and encrypted like any message, the last signed state of the log its device saw. The other device holds it against its own: the shorter log has to be the start of the longer one. Two states of the same length that differ are proof that the server kept two histories, with its own signature on both, and anybody can check them. If the server does not show within three days that two states belong together, that is said too. A device that has seen nothing yet starts from what a contact saw (`lib/transparency/gossip.ts`).
4. **People are told.** Whoever looked the name up before is told that it points to another account. The owner's device asks once a day whether the name pointed to somebody else since the last time. The changes of a name are a chain of hashes, so the server cannot leave one out.

## What it does not do

- **It does not stop the lie; it makes it visible.** The first person who searches for a name has nothing to compare with. The owner finds out later, on a device that had looked before.
- **Two histories for people who never write to each other.** They have nobody in common to compare with. Publishing the state of the log in a place we do not control, such as GitHub or Ethereum, would close it. **Not built yet.**
- **What a contact learns.** The size of the log and the minute in which your device last asked for a name. Not which name. It goes only to people you have written to, once a week to each and to four a day.
- **Profile links and QR codes.** The link carries a random token. The device checks the account of the name the server gives for that token, but not that the token was of that name. Putting a check of the name inside new links closes it. **Not built yet.**
- **Lies about absence.** «Nobody has this name» is not checked: it opens no chat with anybody.
- **Privacy of the list of names.** Indexes are scrypt of the name (N = 2^14). A proof can contain the index of another name, and whoever guesses that name can recognise it. Guessing is slow, not impossible. Exact search gives the same answer today.
- **A page that lies.** Whoever serves the app can change the check itself.

## Turning it on

In this order. The other way round, no search by username works.

1. On your computer: `node scripts/transparency/new-key.mjs`. The first line is a secret.
2. On the server: `NAMES_LOG_KEY`. Deploy. Answers now carry a proof; nobody checks it yet.
3. In the build: `NEXT_PUBLIC_NAMES_LOG_KEY`. Deploy. Devices check from now on.

To go back, empty the second one and deploy.

**A copy restored from before is a rewritten past.** Devices that saw later entries refuse it, as they should. After restoring the database: make a new key and set both halves again. Every device starts a new log and loses the memory of the one before.

## Numbers

Measured on one core of a Xeon at 2.1 GHz: about 40 ms for each answer, nearly all of it scrypt, off the main thread. A proof is 3.4 KB with 100,000 names. After a start, the first search waits for the log to load: 8 s with 100,000 entries, in small batches so that the rest of the server goes on.

## What is ours and what is not

The log is the one of Certificate Transparency ([RFC 9162](https://www.rfc-editor.org/rfc/rfc9162)). Logs of keys for messengers are known: [CONIKS](https://eprint.iacr.org/2014/1004) (USENIX Security 2015), and WhatsApp and Apple run their own. They hide the names with a verifiable random function; we use scrypt because our names are already found by exact spelling, and we do not write new cryptography. Ours is the rule that the answer is logged when it is asked for, and the count of strangers for the owner.

Code: `lib/transparency/`. Evidence: `docs/audit/VERIFICATION_2026-12-25_NAMES.md`.
