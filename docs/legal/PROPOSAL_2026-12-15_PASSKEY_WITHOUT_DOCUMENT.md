# Proposal: terms for accounts opened with a passkey and no document (15 December 2026)

**Status:** proposal for Stefan Antonio Cirisanu and counsel (OD-8). Not applied: agents do not edit binding legal text.

**Why.** Stefan asked that people who do not verify can open an account with a passkey (Face ID or a fingerprint) and chat, and that people who want the verified seal verify with ZKPassport. The code for this already exists behind the "chat without document" switch (`lib/access/chat-without-document.ts`, `docs/design/CHAT_WITHOUT_DOCUMENT.md`). It is on only when both `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on` and `NEXT_PUBLIC_HUMAN_GATE=1` are set at build time. With the switch on:

- a passkey account can chat, set an @username and use calls without a ZKPassport proof;
- the server asks for the human presence check at every sign-in;
- joining a payments beta and sending cUSDC still need a ZKPassport proof (`app/api/beta/cusdc/status/route.ts`);
- the server still refuses a second *verified* account for the same document or person.

Today's terms say the opposite in five places. They must change **before** the switch is turned on, or the terms describe a service that does not exist.

| Place in `lib/docs/pages/legal.ts` | Today | Proposed |
|---|---|---|
| Line 93 (§1) | "Ledger Chat is a messenger for verified people. Each account belongs to one person, verified once with ZKPassport, and is opened with a passkey kept on that person's own devices." | "Ledger Chat is a messenger. Each account is opened with a passkey kept on the account holder's own devices. A person may verify once with ZKPassport to show that they are one real person; a verified account carries a verified seal." |
| Line 106 (§2) | "You may hold only one account. You must verify with a passport or identity document that is genuinely yours, and you must not try to open a second account with another document." | "You may hold only one verified account. If you verify, you must use a passport or identity document that is genuinely yours, and you must not try to verify a second account with another document. You must not use accounts that are not verified to impersonate another person or to evade a suspension." |
| Line 113 (§3) | "Your account is opened with a passkey created on your own device after you verify with ZKPassport." | "Your account is opened with a passkey created on your own device. Verifying with ZKPassport is optional, except to join a payments beta or to send cUSDC." |
| Line 114 (§3) | "Because each person may hold only one account, we may be unable to open a new account for you." | "Because each person may hold only one verified account, we may be unable to verify a new account for you." |
| Line 215 (privacy) | "To keep one account per person we check a ZKPassport proof and keep two keyed fingerprints, never your document." | "To keep one verified account per person, when you verify we check a ZKPassport proof and keep two keyed fingerprints, never your document." |

Line 224 (the table row for the ZKPassport proof) stays as it is: it already describes what happens when someone verifies.

**Questions for counsel**

1. Does an account without any identity check change the analysis in the DPIA (`docs/legal/dpia.md`), the law-enforcement page (`docs/legal/law-enforcement.md`) or the MiCA/AML note (`docs/legal/mica-aml.md`)? Payments stay behind ZKPassport, so the payment paths do not change.
2. Is the 16-year minimum age in §2 still enough when no document is checked for chat-only accounts, or is an age statement at sign-up needed?
3. Should the terms name the human presence check, or is the privacy table enough?

**When it is applied**

1. Counsel and Stefan approve the wording (or their own version).
2. Apply it in `lib/docs/pages/legal.ts`, with the es/de/ru/zh dictionary entries in `lib/i18n/docs/`, and change the date of the affected pages.
3. Merge the public-text pull request for this switch in the same deploy.
4. Set `NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT=on` and `NEXT_PUBLIC_HUMAN_GATE=1` on the `humanity-ledger` service in Railway and redeploy (build-time variables).
5. Run the device checks in `docs/design/CHAT_WITHOUT_DOCUMENT.md` on an iPhone and an Android phone.
