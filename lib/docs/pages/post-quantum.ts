/**
 * lib/docs/pages/post-quantum.ts: /docs/post-quantum, built from the inventory in
 * lib/security/post-quantum.ts so the page and the code cannot drift apart (3 Dec 2026).
 */
import type { Block, DocPage } from "../types";
import { PQ_INVENTORY_DATE, PQ_LAYERS, PQ_PHASES, type PqStatus } from "@/lib/security/post-quantum";

const STATUS_TEXT: Record<PqStatus, string> = {
  hybrid: "**Hybrid post-quantum**",
  symmetric: "Symmetric, wide margin against a quantum computer",
  "classical-harvestable": "Classical, open to harvest now, decrypt later",
  "classical-forgery": "Classical, forgeable once a quantum computer exists",
};

const phaseBlocks: Block[] = PQ_PHASES.flatMap((p): Block[] => [
  { t: "h3", text: p.title, id: p.id },
  { t: "p", text: `**${p.when}.** Status: ${p.state}.` },
  { t: "ul", items: p.items },
]);

export const postQuantum: DocPage = {
  slug: "post-quantum",
  href: "/docs/post-quantum",
  label: "Post-quantum plan",
  title: "Our post-quantum transition",
  summary: "Which parts of Ledger Chat already use post-quantum key exchange, which do not yet, and the plan to move every layer.",
  keywords: ["quantum", "post-quantum", "pqc", "ml-kem", "kyber", "x-wing", "harvest now decrypt later", "hndl", "future proof"],
  updated: PQ_INVENTORY_DATE,
  blocks: [
    {
      t: "p",
      text: "A large enough quantum computer would break the elliptic-curve cryptography that Ledger Chat, Aztec, Ethereum and almost every app use today. Nobody knows when one will exist. This page says, layer by layer, where Ledger Chat stands now and how we move the rest.",
    },
    {
      t: "hint",
      tone: "info",
      title: "What this page does not claim",
      text: "Ledger Chat does not yet protect every layer against a quantum computer, and no project built on Ethereum does today. Parts of it already use hybrid post-quantum key exchange; the rest moves with Aztec, Ethereum and XMTP, on the dates below.",
    },
    { t: "h2", text: "Two different threats", id: "threats" },
    {
      t: "defs",
      items: [
        { term: "Harvest now, decrypt later", text: "Someone records encrypted traffic today and reads it once a quantum computer exists. This is the urgent one, because the recording can already be happening. It is defeated by post-quantum key exchange, which is where we started." },
        { term: "Forgery", text: "Someone with a quantum computer forges a signature or a proof at that time. Nothing can be collected in advance, so it matters on the day such a computer exists, and the fix is to change keys before then." },
      ],
    },
    { t: "h2", text: "Where each layer stands", id: "inventory" },
    {
      t: "table",
      head: ["Layer", "Cryptography", "Status", "Who moves it"],
      strongFirst: true,
      rows: PQ_LAYERS.map((l) => [l.layer, l.primitives, STATUS_TEXT[l.status], l.owner]),
    },
    {
      t: "ul",
      items: PQ_LAYERS.map((l) => `**${l.layer}.** ${l.today}`),
    },
    { t: "h2", text: "The plan, phase by phase", id: "phases" },
    ...phaseBlocks,
    { t: "h2", text: "Check it yourself", id: "check" },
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
        "[Aztec: Post-Quantum Aztec](https://aztec.network/blog/post-quantum-aztec)",
        "[Ethereum: post-quantum roadmap](https://ethereum.org/roadmap/security/quantum-resistance/)",
        "[XMTP: messaging security](https://xmtp.org/security)",
        "[NIST FIPS 203: ML-KEM](https://csrc.nist.gov/pubs/fips/203/final)",
      ],
    },
  ],
};
