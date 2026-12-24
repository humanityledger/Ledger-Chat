/**
 * lib/docs/pages/post-quantum.ts: /docs/post-quantum, a technical note built from the inventory in
 * lib/security/post-quantum.ts so the page and the code cannot drift apart (3 Dec 2026).
 *
 * Register: a short technical note (abstract, threat model, method, findings, residual exposure,
 * programme, limitations, reproduction, references). Every statement about protection comes from
 * PQ_LAYERS; the claims test refuses wording that goes beyond it.
 */
import type { Block, DocPage } from "../types";
import { PQ_INVENTORY_DATE, PQ_LAYERS, PQ_PHASES, type PqStatus } from "@/lib/security/post-quantum";

const STATUS_TEXT: Record<PqStatus, string> = {
  hybrid: "**Hybrid post-quantum**",
  symmetric: "Symmetric, wide margin against a quantum computer",
  "classical-harvestable": "Classical, open to harvest now, decrypt later",
  "classical-forgery": "Classical, forgeable once a quantum computer exists",
  "classical-weakened": "Classical, over BN254, which the Ethereum Foundation advised on 6 December 2026 to treat as insecure",
};

/** The layer map, shared with /docs/diagrams-security. Green: hybrid. Red: open to harvest now, decrypt later. */
export const PQ_LAYER_MAP = `flowchart LR
  You[Your device]:::dark
  CF[Cloudflare edge<br/>X25519MLKEM768]:::ok
  Srv[Our servers<br/>hop not verified]:::dashed
  X[XMTP Welcome<br/>X-Wing]:::ok
  Az[Aztec notes<br/>ECDH on Grumpkin]:::danger
  Sig[Signatures and proofs<br/>secp256k1, P-256, BN254]:::muted
  You --> CF
  CF -.-> Srv
  You --> X
  You --> Dev[Your other devices<br/>X-Wing and P-256]:::ok
  You --> Az
  You --> Sig`;

const HARVEST = `flowchart LR
  Rec[Ciphertext recorded<br/>today]:::muted --> Arc[Kept in an archive]:::muted
  Arc --> QC[Quantum computer<br/>runs Shor]:::danger
  QC --> Read[Key exchange broken,<br/>content read]:::danger
  Hyb[Hybrid ML-KEM-768<br/>key exchange]:::ok -.-> Read`;

const FORGERY = `flowchart LR
  Q2[Quantum computer<br/>exists]:::danger --> Forge[Signature or proof<br/>forged on that day]:::danger
  Rot[Keys replaced<br/>before then]:::ok -.-> Forge`;

const PROGRAMME = `flowchart TB
  P0[Phase 0<br/>3 Dec 2026]:::ok --> P1[Phase 1<br/>Dec 2026 to Jan 2027]:::accent
  P1 --> P2[Phase 2<br/>from Feb 2027]
  P2 --> P3[Phase 3<br/>during 2027]
  P3 --> P4[Phase 4<br/>from 2027]
  A1[Aztec hardened<br/>libraries]:::muted -.-> P2
  A2[Aztec chooses signature,<br/>encryption and proofs]:::muted -.-> P3
  A3[Aztec aims for 2027<br/>Ethereum core, 2029]:::muted -.-> P4`;

const phaseBlocks: Block[] = PQ_PHASES.flatMap((p): Block[] => [
  { t: "h3", text: p.title, id: p.id },
  { t: "p", text: `**${p.when}.** Status: ${p.state}.` },
  { t: "ul", items: p.items },
]);

export const postQuantum: DocPage = {
  slug: "post-quantum",
  href: "/docs/post-quantum",
  label: "Post-quantum plan",
  title: "The post-quantum transition of Ledger Chat",
  summary: "A technical note: which layers already establish keys with hybrid ML-KEM-768, which remain classical, how each statement was verified, and the programme that moves the rest.",
  keywords: ["quantum", "post-quantum", "pqc", "ml-kem", "kyber", "x-wing", "harvest now decrypt later", "hndl", "shor", "grover", "mosca", "future proof"],
  updated: PQ_INVENTORY_DATE,
  blocks: [
    {
      t: "hint",
      tone: "info",
      title: "Abstract",
      text: "This note states, for each cryptographic layer of Ledger Chat, which quantum threat applies, what has been deployed against it and how each statement was verified. Three layers already establish keys with hybrid ML-KEM-768 and X25519: the connection to ledgerchat.org, the XMTP Welcome messages that carry the secrets of every conversation, and the transfer of keys to a new device or a linked computer. Every other layer remains classical, and its migration follows Aztec, Ethereum, XMTP and the platforms we run on, on the dates given in section 5.",
    },
    {
      t: "hint",
      tone: "warning",
      title: "BN254 warning, 6 December 2026",
      text: "The Ethereum Foundation advised that BN254 be treated as insecure, including against attackers without a quantum computer. Two layers below rely on it: Aztec's proofs and ZKPassport's proofs. Your messages do not. What it means for you, layer by layer: [BN254 notice](/docs/bn254).",
    },
    {
      t: "hint",
      tone: "warning",
      title: "What this page does not claim",
      text: "Ledger Chat does not yet protect every layer against a quantum computer, and no project built on Ethereum does today. Parts of it already use hybrid post-quantum key exchange; the rest moves with Aztec, Ethereum and XMTP, on the dates below.",
    },

    { t: "h2", text: "1. Threat model", id: "threats" },
    {
      t: "p",
      text: "We consider an adversary who will one day operate a cryptographically relevant quantum computer. With Shor's algorithm it solves the discrete logarithm and factoring problems on which elliptic-curve and RSA cryptography rest; with Grover's algorithm it gains at most a quadratic speed-up against symmetric primitives. Two capabilities follow, and they differ in when they matter.",
    },
    {
      t: "defs",
      items: [
        { term: "Harvest now, decrypt later", text: "Someone records encrypted traffic today and reads it once a quantum computer exists. This is the urgent one, because the recording can already be happening. It is defeated by post-quantum key exchange, which is where we started." },
        { term: "Forgery", text: "Someone with a quantum computer forges a signature or a proof at that time. Nothing can be collected in advance, so it matters on the day such a computer exists, and the fix is to change keys before then." },
      ],
    },
    {
      t: "p",
      text: "Mosca's inequality makes the priority precise. If x is how long data must stay confidential, y the time a migration takes and z the time until such a computer exists, the data is already exposed whenever x + y > z. Private conversations and payment histories are meant to stay confidential for decades, so x alone may exceed any plausible z. Key exchange therefore came first.",
    },
    { t: "diagram", code: HARVEST, caption: "Harvest now, decrypt later. A hybrid key exchange closes this path today.", title: "First threat: recorded today, read later" },
    { t: "diagram", code: FORGERY, caption: "Forgery. Replacing keys before a quantum computer exists closes this path.", title: "Second threat: forged on the day" },

    { t: "h2", text: "2. Method", id: "method" },
    {
      t: "p",
      text: "A layer is called hybrid only when the post-quantum component was observed in what we ship, not when a dependency announces it. Each finding below names the observation that supports it, so any reader can repeat it. The inventory lives in one file of our repository, `lib/security/post-quantum.ts`, from which this page is generated, and a test in continuous integration refuses public wording that goes beyond it.",
    },

    { t: "h2", text: "3. Findings by layer", id: "inventory" },
    { t: "diagram", code: PQ_LAYER_MAP, caption: "Where each layer stands. Green: hybrid post-quantum key exchange, observed. Red: classical and open to harvest now, decrypt later. Grey: classical, exposed only to forgery.", title: "The layers today" },
    {
      t: "table",
      head: ["Layer", "Cryptography", "Status", "Who moves it"],
      strongFirst: true,
      rows: PQ_LAYERS.map((l) => [l.layer, l.primitives, STATUS_TEXT[l.status], l.owner]),
    },
    {
      t: "ul",
      items: PQ_LAYERS.map((l) => `**${l.layer}.** ${l.today}${l.mitigation ? ` ${l.mitigation}` : ""}`),
    },
    { t: "h3", text: "Evidence", id: "evidence" },
    {
      t: "table",
      head: ["Layer", "Observation that supports the finding"],
      strongFirst: true,
      rows: PQ_LAYERS.map((l) => [l.layer, l.verified]),
    },

    { t: "h2", text: "4. Residual exposure", id: "exposure" },
    {
      t: "p",
      text: "Ranked by how much it matters today, this is what a future quantum adversary could still exploit.",
    },
    {
      t: "ol",
      items: [
        "**Proofs over BN254.** Since 6 December 2026 the Ethereum Foundation treats BN254 as insecure against classical attackers too, so a forged Aztec or ZKPassport proof is a nearer risk than any quantum one. See the [BN254 notice](/docs/bn254).",
        "**Your account key.** It signs with secp256k1, and the keys of the private wallet are derived from one of its signatures. A break of that curve would open both.",
        "**Private payment notes.** Notes posted to Aztec today could be read later by an adversary who also knows the recipient's address. Ledger Chat never publishes addresses, which withholds one of the two inputs for most payments; a Fee Juice deposit from Ethereum is the exception, because it names the address in public.",
        "**MLS key updates after a Welcome.** XMTP documents that its post-quantum protection covers the Welcome message; later key updates within a conversation use X25519.",
        "**The hop from Cloudflare to our servers,** which we have not yet observed and therefore treat as classical.",
        "**Signatures and proofs.** They cannot be harvested; they must be replaced before a quantum computer exists, which is the purpose of phases 3 and 4.",
      ],
    },

    { t: "h2", text: "5. Transition programme", id: "phases" },
    { t: "diagram", code: PROGRAMME, caption: "Phases 0 and 1 are in our hands. Phases 2 to 4 follow the dates Aztec and the Ethereum Foundation have published.", title: "Programme and dependencies" },
    ...phaseBlocks,

    { t: "h2", text: "6. Limitations of this note", id: "limitations" },
    {
      t: "ul",
      items: [
        "The observation of the connection depends on the reader's browser: one without ML-KEM support negotiates X25519 alone.",
        "For XMTP we rely on its published description of the guarantee and on the presence of X-Wing in the module we ship; we have not audited XMTP.",
        "XMTP does not document whether a Welcome sent to an installation of another app on an older version uses X-Wing, and we have not inspected individual Welcome messages on the network.",
        "Our own ML-KEM-768 implementation agrees with OpenSSL on every vector tested, and the X-Wing built on it matches the three official IETF vectors. That shows functional correctness, not the absence of side channels, and there is no external audit. It takes part, always together with P-256, when you add a device or link a computer. It protects messages only in private chats where both people turn on post-quantum encryption, an option that stays off until the operator enables it.",
        "The dates of phases 2 to 4 are those published by Aztec and the Ethereum Foundation, and they may move with them.",
      ],
    },

    { t: "h2", text: "7. How to verify", id: "check" },
    {
      t: "steps",
      items: [
        { title: "Your connection", text: "Open [ledgerchat.org/cdn-cgi/trace](https://ledgerchat.org/cdn-cgi/trace). If your browser supports it, the line `kex=X25519MLKEM768` shows that your connection key was agreed with ML-KEM-768 and X25519." },
        { title: "Your messages", text: "The XMTP version is pinned in our `package-lock.json` (`@xmtp/wasm-bindings` 1.6.6). Its compiled module contains the X-Wing ML-KEM-768 suite used for Welcome messages." },
        { title: "Our sources", text: "The full list of primitives, with how each was verified, is in `lib/security/post-quantum.ts` in our repository." },
      ],
    },

    { t: "h2", text: "References", id: "references" },
    {
      t: "ul",
      items: [
        "[P. W. Shor, Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms on a Quantum Computer, FOCS 1994, arXiv:quant-ph/9508027](https://arxiv.org/abs/quant-ph/9508027)",
        "[L. K. Grover, A fast quantum mechanical algorithm for database search, STOC 1996, arXiv:quant-ph/9605043](https://arxiv.org/abs/quant-ph/9605043)",
        "[M. Mosca, Cybersecurity in an era with quantum computers: will we be ready?, IACR ePrint 2015/1075](https://eprint.iacr.org/2015/1075)",
        "[NIST FIPS 203: ML-KEM](https://csrc.nist.gov/pubs/fips/203/final)",
        "[M. Barbosa et al., X-Wing: The Hybrid KEM You've Been Looking For, IACR ePrint 2024/039](https://eprint.iacr.org/2024/039)",
        "[IETF RFC 10024, Post-Quantum Traditional (PQ/T) Hybrid Key Agreement Mechanisms for TLS 1.3](https://datatracker.ietf.org/doc/draft-ietf-tls-ecdhe-mlkem/)",
        "[KyberSlash: division timings depending on secrets in Kyber software](https://kyberslash.cr.yp.to/)",
        "[Aztec: Post-Quantum Aztec](https://aztec.network/blog/post-quantum-aztec)",
        "[Ethereum: post-quantum roadmap](https://ethereum.org/roadmap/security/quantum-resistance/)",
        "[XMTP: messaging security](https://xmtp.org/security)",
      ],
    },
  ],
};
