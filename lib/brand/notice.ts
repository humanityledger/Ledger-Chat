/**
 * lib/brand/notice.ts: who makes Ledger Chat, said the same way everywhere.
 *
 * The word "ledger" is also the name of a company that makes hardware wallets. A visitor must never think
 * that Ledger Chat is theirs, above all because they teach people to guard a recovery phrase and Ledger
 * Chat never asks for one. The notice is on the sign-in page, in the questions of the landing, in README.md
 * and in SECURITY.md (test/unit/security/independence-notice.test.ts). It is information, not a legal term:
 * the binding texts are lib/docs/pages/legal.ts and change only with counsel (OD-8).
 *
 * Naming rule: "Ledger Chat" in full. Never "Ledger" alone, and never with Wallet, Pay, Live, Token, Card or
 * the names of their products (scripts/check-forbidden-copy.mjs).
 */
export const INDEPENDENCE_NOTICE =
  'Ledger Chat is an independent open-source project. It is not affiliated with, endorsed by or connected to Ledger SAS or Ledger hardware wallets. We will never ask for your recovery phrase.';

export const INDEPENDENCE_QUESTION = {
  q: 'Is Ledger Chat made by the company behind Ledger hardware wallets?',
  a: 'No. Ledger Chat is an independent open-source project by Humanity Ledger, with no connection to Ledger SAS or its products. We will never ask for your recovery phrase. If someone does in our name, do not answer, and tell us.',
} as const;
