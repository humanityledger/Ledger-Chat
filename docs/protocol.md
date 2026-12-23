# Protocol: What Is and Isn't Private

> **Last updated**: October 2025  
> **Reviewed by**: Engineering team

---

## Summary

Humanity Ledger uses two distinct messaging architectures with different privacy properties.

---

## Direct Messages (DMs) — E2EE via XMTP

| Property | Value |
|----------|-------|
| Message content | **Private** — E2EE, server never sees it |
| Sender/recipient | **Private** — only parties to the conversation |
| Timing metadata | **Partially revealed** — XMTP network sees when a message is delivered |
| Message existence | **Revealed to XMTP nodes** — they route but cannot read |
| Key storage | **Client-side only** — in browser IndexedDB, encrypted |
| Post-quantum | Welcome messages, which carry the group secrets, are wrapped with X-Wing (ML-KEM-768 + X25519, hybrid); MLS signatures (Ed25519) and key updates (X25519) are classical |

### What XMTP Can See

XMTP nodes route ciphertext. They see:
- Timing of message sends
- Approximate payload sizes
- Installation IDs (pseudonymous)

They **cannot** see message content.

---

## Public Community Posts — Server-stored

| Property | Value |
|----------|-------|
| Message content | **Not private** — stored on our servers |
| Author | Wallet address (pseudonymous) |
| Visibility | All community members (for private communities), public (for public communities) |
| Encryption | **None for public communities** — the UI label says "Public — not encrypted" |

---

## Private Community Posts — E2EE via XMTP MLS

| Property | Value |
|----------|-------|
| Message content | **Private** — XMTP MLS group encryption |
| Group membership | Server-stored (who is a member) |
| Message content | Not on server |
| Key rotation | On member join/leave |

---

## Payments (Aztec ZK)

| Property | Value |
|----------|-------|
| Transfer amount | **Private** — ZK proof, not revealed on-chain |
| Recipient | **Private** — hidden in ZK proof |
| Transaction existence | **Public** — Aztec L2 records that a transfer happened |
| L1 bridge amount | **Public** — visible in L1 transaction |
| Metadata in chat | TxHash only (no amount or recipient in our DB) |

### Post-quantum status for payments

Aztec uses UltraHonk (Barretenberg) for ZK proofs, which is classical, not post-quantum; note encryption uses ECDH over Grumpkin. Aztec aims to finish its move to post-quantum cryptography in 2027 (its roadmap of October 2026 said the end of 2030), and a post-quantum version has run on its internal testnet since 7 December 2026 (lib/security/post-quantum.ts). The security of the ZK proof relies on discrete log hardness (classical assumption). There is no post-quantum layer for Aztec ZK proofs in the current implementation.

---

## Calls (LiveKit)

| Property | Value |
|----------|-------|
| Call content | **Private** — LiveKit E2EE encrypts media frames |
| Who called whom | **Partially revealed** — LiveKit server sees room participants |
| Call duration | Revealed to LiveKit |
| IP addresses | Protected by TURN relay (optional setting) |

---

## Authentication

| Property | Value |
|----------|-------|
| Password/PIN | Never stored — Argon2id hash with random salt + server pepper |
| Session | Short-lived (15 min access token) |
| SIWE signature | Verified once, then discarded |
