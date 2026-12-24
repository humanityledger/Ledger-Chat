/**
 * lib/docs/pages/bn254.ts: /docs/bn254, what the Ethereum Foundation's BN254 warning of
 * 6 December 2026 means for Ledger Chat (7 Dec 2026).
 *
 * Built from lib/security/bn254.ts and lib/security/post-quantum.ts, so the page cannot say more than
 * the code records. Where Ledger Chat stands with Oxide is read from deployments/aztec-mainnet.json
 * (`oxide`): this page says that funds go through Oxide only when that entry is live with a first
 * real operation (test/unit/security/bn254.test.ts).
 */
import type { Block, DocPage } from "../types";
import { PQ_LAYERS } from "@/lib/security/post-quantum";
import { BN254_ASSESSED_ON, BN254_BY_LAYER, BN254_WARNING, CURVES_NOTICE, EXPOSURE_TEXT, OXIDE_STAGE_TEXT, publicOxideStage } from "@/lib/security/bn254";

const stage = publicOxideStage();

const layerRows: string[][] = PQ_LAYERS.map((l) => {
  const a = BN254_BY_LAYER[l.id];
  return [l.layer, EXPOSURE_TEXT[a.exposure], a.meaning];
});

const blocks: Block[] = [
  {
    t: "hint",
    tone: "info",
    title: "In short",
    text: "Your messages never relied on BN254. Private payments on Aztec and the ZKPassport proofs behind verified accounts do. Nothing in this notice asks you to move funds.",
  },

  { t: "h2", text: "1. What the Ethereum Foundation said", id: "warning" },
  {
    t: "p",
    text: `On 6 December 2026, Justin Drake and Antonio Sanso of the Ethereum Foundation published [A security warning about the BN254 curve](${BN254_WARNING.url}). BN254 is the elliptic curve behind most zero-knowledge proofs on Ethereum. The warning says it should now be treated as insecure, including against attackers without a quantum computer.`,
  },
  {
    t: "ul",
    items: [
      "Ethereum L1 is not at risk, and ETH and tokens held in ordinary wallets need no action.",
      "Rollups, bridges and applications that use BN254 proofs are asked to re-examine their defence in depth.",
      "The warning names no attack and gives no security level. We do not guess either.",
    ],
  },

  { t: "h2", text: "2. Layer by layer", id: "layers" },
  {
    t: "table",
    head: ["Layer", "BN254", "What it means for you"],
    strongFirst: true,
    rows: layerRows,
  },
  {
    t: "p",
    text: "The layers are those of our [post-quantum plan](/docs/post-quantum), which now marks the proofs that rely on BN254 as weakened.",
  },

  { t: "h2", text: "3. Your messages", id: "messages" },
  {
    t: "p",
    text: "Messages and the secrets of each conversation run on XMTP's implementation of MLS. They use Ed25519, X25519, X-Wing (ML-KEM-768 and X25519) and a symmetric cipher. None of them uses BN254, so this warning does not change the protection of your conversations.",
  },

  { t: "h2", text: "4. Your private payments", id: "payments" },
  {
    t: "p",
    text: "Payments in the private wallet run on Aztec. Aztec accepts each transaction because of a proof over BN254, and moving funds between Aztec and Ethereum relies on the same proofs. Ledger Chat cannot change how Aztec proves transactions.",
  },
  {
    t: "p",
    text: "On 6 December 2026 Aztec Labs open-sourced Oxide. Funds bridged through Oxide need two independent approvals before they leave the bridge: the proof, and a hardware enclave (AWS Nitro) that checks the inputs and outputs of each operation. A flaw in one of the two is not enough on its own.",
  },
  {
    t: "hint",
    tone: stage === "live" ? "success" : "warning",
    title: "Where Ledger Chat stands with Oxide",
    text: OXIDE_STAGE_TEXT[stage],
  },
  {
    t: "ul",
    items: [
      "The enclave is run by zk.money and Aztec Labs. Its code shows that it sees who sends, who receives and how much in each operation it checks; the servers around it see only encrypted data.",
      "Withdrawals through Oxide need a live enclave to sign them. Anyone can register an enclave that runs the approved image; according to L2BEAT, the registered signers today belong to Aztec Labs.",
      "Oxide covers the assets that go through its bridge. Other assets on Aztec rely on Aztec's proofs alone.",
      "**Closed cUSDC beta.** cUSDC is issued by human.tech through its Shield bridge, not through Oxide, and it relies on Aztec's proofs.",
    ],
  },

  { t: "h2", text: "5. Your verified account", id: "verified" },
  {
    t: "p",
    text: "Ledger Chat gives each person one verified account through [ZKPassport](/docs/zkpassport). The proof that the ZKPassport app makes from your passport or identity card is made over BN254. If such proofs can be forged, someone could open a second verified account with a gold tick, or claim a document that has not been used on Ledger Chat yet. A forged proof does not open your account or your messages: those need the secret only your passkey gives.",
  },
  {
    t: "p",
    text: "What we do about it:",
  },
  {
    t: "ul",
    items: [
      "We count new verifications every day and compare each day with the two weeks before, so that an unusual rise is seen at once. Only numbers are kept, never names, dates or document details.",
      "During an incident we can pause new verifications at once. Accounts that are already verified keep working.",
      "We are preparing a way for every verified account to verify again, keeping the same account, once ZKPassport offers proofs that do not rely on BN254.",
    ],
  },
  {
    t: "p",
    text: "ZKPassport belongs to Aztec Labs. Our questions to them about BN254 are public in our repository, in `docs/aztec/ASKS_FOR_AZTEC_LABS_2026-12.md`.",
  },

  { t: "h2", text: "6. Other elliptic curves", id: "curves" },
  {
    t: "p",
    text: `On 2 December 2026 the NSA advised a fast move to post-quantum cryptography. Its inventory step asks people to look for elliptic curves other than P-384 and P-521, EdDSA and pairing-based cryptography. It does not say that any of them is broken. The cryptographer Filippo Valsorda [reads it](${CURVES_NOTICE.url}) as a sign that 256-bit curves such as P-256 and Curve25519 are much weaker than thought. No practical attack on them has been published.`,
  },
  {
    t: "p",
    text: "Ledger Chat uses 256-bit curves in several places, and this is where each one stands:",
  },
  {
    t: "ul",
    items: [
      "**Adding a device and linking a computer.** The key is agreed with ML-KEM-768 as well, so breaking the curves alone does not open it. Before that change it was agreed with P-256 alone.",
      "**Your account key** signs with secp256k1, as every Ethereum account does. The keys of your private wallet are derived from one of its signatures, so they rest on the same curve.",
      "**Your messages** use X25519 and Ed25519 inside XMTP, with X-Wing for the secrets of each conversation.",
      "**Your passport or identity card** carries a signature chosen by the country that issued it. Some countries use 256-bit curves, and no app can change that.",
    ],
  },

  { t: "h2", text: "7. What you need to do", id: "action" },
  {
    t: "ul",
    items: [
      "For your messages: nothing.",
      "Nothing in this notice asks you to move funds. Aztec Labs, who develop the network, are the source of guidance for assets on Aztec; we will link it here when they publish it.",
      "Be careful with anyone who contacts you about this warning. Ledger Chat will never ask for your passkey, your recovery details or a payment to protect your account.",
    ],
  },

  { t: "h2", text: "8. Changes to this notice", id: "changes" },
  {
    t: "table",
    head: ["Date", "Change"],
    rows: [["24 December 2026", "Other elliptic curves added."], ["7 December 2026", "First version."]],
  },

  { t: "h2", text: "References", id: "references" },
  {
    t: "ul",
    items: [
      `[Ethereum Foundation: A security warning about the BN254 curve (6 December 2026)](${BN254_WARNING.url})`,
      `[Filippo Valsorda: What to Make of the NSA Advisory (2 December 2026)](${CURVES_NOTICE.url})`,
      "[Vitalik Buterin on Aztec's 2-of-2 between cryptography and TEEs, with the right bridges (7 December 2026)](https://x.com/VitalikButerin/status/2129827340578640150)",
      "[Crypto Briefing: Aztec open sources Oxide (7 December 2026)](https://cryptobriefing.com/aztec-open-sources-oxide-privacy-protocol/)",
      "[Our post-quantum plan](/docs/post-quantum)",
      "[How ZKPassport works in Ledger Chat](/docs/zkpassport)",
    ],
  },
];

export const bn254: DocPage = {
  slug: "bn254",
  href: "/docs/bn254",
  label: "BN254 notice",
  title: "The BN254 warning: what it means for Ledger Chat",
  summary: "What the Ethereum Foundation's BN254 warning of 6 December 2026 means for your messages, your private payments and your verified account, layer by layer.",
  keywords: ["bn254", "alt_bn128", "ethereum foundation", "security warning", "oxide", "tee", "enclave", "zkpassport", "tornado", "2-of-2"],
  updated: BN254_ASSESSED_ON,
  blocks,
};
