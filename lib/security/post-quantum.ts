/**
 * lib/security/post-quantum.ts: the post-quantum inventory of Ledger Chat, layer by layer
 * (3 Dec 2026).
 *
 * One source of truth for /docs/post-quantum, SECURITY.md and the claims test
 * (test/unit/security/post-quantum-claims.test.ts). Each layer says which primitives it uses, which
 * of the two quantum threats applies, who controls the fix, and what was verified and how.
 *
 * Two threats, with different urgency:
 *  - harvest now, decrypt later: encrypted data recorded today and read once a large quantum
 *    computer exists. It concerns confidentiality, and it is the only one that is live today,
 *    because the recording happens now.
 *  - forgery: a signature or a proof made by someone with a quantum computer at that time. Nothing
 *    can be harvested in advance; it matters on the day such a computer exists.
 *
 * Rule: a layer is `hybrid` only when the post-quantum part was seen working in what we ship, not
 * when a dependency announces it. Everything else says `classical`, plainly.
 */

export type PqStatus =
  /** Key exchange combines a post-quantum KEM (ML-KEM-768) with a classical one. */
  | 'hybrid'
  /** Symmetric primitives with 256-bit keys or hashes: Grover's algorithm at most halves their strength. */
  | 'symmetric'
  /** Elliptic curves or RSA, open to harvest now, decrypt later. */
  | 'classical-harvestable'
  /** Elliptic-curve signatures or proofs: forgeable only once a quantum computer exists. */
  | 'classical-forgery'
  /**
   * Proofs over BN254 (7 Dec 2026). The Ethereum Foundation advised on 6 December 2026 that BN254 be
   * treated as insecure, including against classical attackers: forgery may not need a quantum
   * computer. What this means for each layer: lib/security/bn254.ts and /docs/bn254.
   */
  | 'classical-weakened';

export type Owner = 'Ledger Chat' | 'Cloudflare' | 'XMTP' | 'Aztec' | 'Ethereum' | 'ZKPassport and browsers';

export interface PqLayer {
  id: string;
  layer: string;
  primitives: string;
  status: PqStatus;
  owner: Owner;
  /** What is true today, in one or two sentences. */
  today: string;
  /** How it was checked, so anyone can repeat it. */
  verified: string;
  /**
   * A second line of defence that exists for this layer, and whether Ledger Chat uses it. It may say
   * that Ledger Chat uses it only when the registry records it as live (test/unit/security/bn254.test.ts).
   */
  mitigation?: string;
}

export const PQ_INVENTORY_DATE = '2026-12-26';

export const PQ_LAYERS: PqLayer[] = [
  {
    id: 'transport',
    layer: 'Connection to ledgerchat.org',
    primitives: 'TLS 1.3, X25519MLKEM768 key exchange (browser to Cloudflare edge)',
    status: 'hybrid',
    owner: 'Cloudflare',
    today:
      'Browsers that support it agree the connection key with ML-KEM-768 combined with X25519, so recorded traffic to our site cannot be read later with a quantum computer. Older browsers fall back to X25519 alone. The hop from Cloudflare to our servers is not verified and is treated as classical.',
    verified: 'The response of `https://ledgerchat.org/cdn-cgi/trace` on 3 December 2026, in Chromium 156, reads `kex=X25519MLKEM768`.',
  },
  {
    id: 'xmtp-welcome',
    layer: 'Direct messages and MLS groups: group secrets',
    primitives: 'XMTP Welcome wrapper with X-Wing (ML-KEM-768 + X25519), HPKE',
    status: 'hybrid',
    owner: 'XMTP',
    today:
      'The Welcome message that hands a device the secrets of a conversation is encrypted with X-Wing, a hybrid of ML-KEM-768 and X25519. XMTP describes this as protection against harvest now, decrypt later for conversation content, with limits it documents, for example after a member is removed.',
    verified: '`@xmtp/wasm-bindings` 1.6.6, pinned in `package-lock.json`: its compiled module contains `XWING_MLKEM_768_DRAFT_6` and `post_quantum_public_key`.',
  },
  {
    id: 'xmtp-rest',
    layer: 'Direct messages and MLS groups: signatures and key updates',
    primitives: 'Ed25519 signatures, MLS DHKEM X25519, ChaCha20-Poly1305',
    status: 'classical-forgery',
    owner: 'XMTP',
    today:
      'Message signatures use Ed25519 and MLS key updates use X25519. XMTP states that its quantum protection does not cover every part of the protocol. Message content itself is sealed with a symmetric cipher.',
    verified: 'The XMTP security documentation, which states the limits of its post-quantum protection.',
  },
  {
    id: 'device-keys',
    layer: 'Adding a device and linking a computer',
    primitives: 'X-Wing (ML-KEM-768 + X25519) together with ECDH P-256, HKDF-SHA-256, AES-256-GCM',
    status: 'hybrid',
    owner: 'Ledger Chat',
    today:
      'The account key that travels to a new device, and the channel key of a linked computer, are sealed under a key agreed with X-Wing and P-256 at once: all three problems have to be broken to open them. The earlier format used P-256 alone and is refused. A recording made while it was in use is not protected by this change.',
    verified: '`test/unit/crypto/hybrid-seal.test.ts` hands the attacker any two of the three agreements and the seal stays shut; `test/unit/auth/qr-link-e2e.test.ts` links a computer through the real routes. The ML-KEM-768 and X-Wing underneath are our own code, matched against official vectors, with no external review.',
  },
  {
    id: 'account-key',
    layer: 'Your account key',
    primitives: 'WebAuthn PRF (HMAC-SHA-256), HKDF-SHA-256, secp256k1 signatures',
    status: 'classical-forgery',
    owner: 'Ledger Chat',
    today:
      'Your passkey gives a secret made with HMAC-SHA-256, which a quantum computer does not threaten. The account key derived from it signs with secp256k1, and the keys of the private wallet are derived from one of those signatures. Whoever could compute a secp256k1 private key from its signatures could sign in as you and open that wallet.',
    verified: '`lib/g8/passkeyAccount.ts` and `lib/aztec/wallet/keys.ts`. Our server never relies on the P-256 signature of a passkey: no route reads one.',
  },
  {
    id: 'calls',
    layer: 'Voice and video calls',
    primitives: 'DTLS-SRTP; and SFrame with AES-256-GCM under keys from X25519, P-256 and ML-KEM-768',
    status: 'classical-harvestable',
    owner: 'Ledger Chat',
    today: 'Between two recent apps on Chrome, Edge or Android, voice, picture and shared screen carry a second encryption with hybrid post-quantum keys made for that call. With Safari, Firefox or an older app on either side a call has only the browser\'s own encryption, so the layer as a whole is still counted as open to recording.',
    verified: 'Official vectors of RFC 9605 for the format, and calls between two real Chrome browsers (`scripts/ui/calls-two-person.mjs`): without the key the picture does not open. Not yet on real phones.',
  },
  {
    id: 'aztec-notes',
    layer: 'Private payments: note encryption',
    primitives: 'ECDH over Grumpkin, Poseidon2, symmetric encryption of note logs',
    status: 'classical-harvestable',
    owner: 'Aztec',
    today:
      'A private payment is encrypted to the recipient with elliptic-curve keys and posted to the network. Aztec explains that a future attacker needs both the published ephemeral key and the recipient address to read it. Ledger Chat shares Aztec addresses only inside the conversation and never publishes them, but a Fee Juice deposit from Ethereum names the receiving address on Ethereum, as Aztec\'s fee design requires.',
    verified: 'Aztec, Post-Quantum Aztec (15 October 2026) and Post-Quantum Aztec Running Internally (7 December 2026). Addresses are shared only through `lib/payments/address-share.ts`, and the server never computes one (`app/api/aztec/account`).',
  },
  {
    id: 'aztec-proofs',
    layer: 'Private payments: proofs, addresses and account keys',
    primitives: 'CHONK and UltraHonk over BN254, Grumpkin and Schnorr account keys',
    status: 'classical-weakened',
    owner: 'Aztec',
    today:
      'Proofs and account keys on Aztec rely on elliptic curves, and its proofs are made over BN254. On 6 December 2026 the Ethereum Foundation advised that BN254 be treated as insecure, including against attackers without a quantum computer. Aztec aims to finish its move to post-quantum cryptography in 2027, and since 7 December 2026 a post-quantum version runs on its internal testnet, which it calls experimental. Its roadmap of October 2026 gave the end of 2030.',
    verified: 'Aztec, Post-Quantum Aztec (15 October 2026). Ethereum Foundation, A security warning about the BN254 curve (6 December 2026).',
    mitigation:
      'Oxide, open-sourced by Aztec Labs on 6 December 2026, adds a second check by a hardware enclave for funds bridged through it: the proof and the enclave must both agree. Ledger Chat does not use it yet.',
  },
  {
    id: 'ethereum',
    layer: 'Sign in with a wallet, Fee Juice and cUSDC on Ethereum',
    primitives: 'secp256k1 ECDSA (EIP-4361), BN254 and BLS12-381 on Ethereum',
    status: 'classical-forgery',
    owner: 'Ethereum',
    today:
      'Wallet signatures and Ethereum itself are classical. The Ethereum Foundation targets post-quantum protection of the core protocol by 2029. Its BN254 warning of 6 December 2026 states that Ethereum L1 is not at risk and that ETH and tokens in ordinary wallets need no action.',
    verified: 'The post-quantum roadmap on ethereum.org and pq.ethereum.org.',
  },
  {
    id: 'identity',
    layer: 'ZKPassport and passkeys',
    primitives: 'UltraHonk proofs over BN254, document chip signatures, WebAuthn P-256',
    status: 'classical-weakened',
    owner: 'ZKPassport and browsers',
    today:
      'A ZKPassport proof reveals nothing that a quantum computer could later decrypt. Its proofs are made over BN254, which the Ethereum Foundation advised on 6 December 2026 to treat as insecure, including against attackers without a quantum computer: a forged proof could open a second verified account. Passkeys sign with P-256, but your account does not rest on that signature: it opens with the secret the passkey gives.',
    verified: 'ZKPassport proofs are UltraHonk over BN254; passkeys sign with P-256 under WebAuthn Level 3. Ethereum Foundation, A security warning about the BN254 curve (6 December 2026).',
  },
  {
    id: 'server',
    layer: 'Our servers: sessions, stored secrets and hashes',
    primitives: 'HMAC-SHA-256 session tokens, AES-256-GCM, SHA-256',
    status: 'symmetric',
    owner: 'Ledger Chat',
    today:
      'Session tokens are signed with HMAC-SHA-256, and the passkey backups we store are AES-256-GCM ciphertext. Grover\'s algorithm halves their strength at most, which leaves a large margin.',
    verified: '`lib/security/verifiedCaller.ts` accepts HS256 only; the passkey backups we store are AES-256-GCM (`lib/aztec/wallet/passkey.ts`).',
  },
  {
    id: 'onion',
    layer: 'Onion relay layer (experimental)',
    primitives: 'ECDH P-256, HKDF-SHA-256, AES-256-GCM',
    status: 'classical-harvestable',
    owner: 'Ledger Chat',
    today:
      'Written but carrying no messages: nothing in the app calls it to send. It must move to a hybrid key exchange before it ever carries traffic.',
    verified: '`sendViaOnion` in `lib/onion/OnionRouter.ts` has no callers.',
  },
];

export interface PqPhase {
  id: string;
  title: string;
  when: string;
  state: 'done' | 'in progress' | 'planned' | 'depends on others';
  items: string[];
}

export const PQ_PHASES: PqPhase[] = [
  {
    id: 'phase-0',
    title: 'Phase 0: know exactly where we stand',
    when: '3 December 2026',
    state: 'done',
    items: [
      'Every cryptographic primitive in Ledger Chat listed by layer, with the threat that applies and who controls the fix.',
      'Hybrid post-quantum key exchange verified on the connection to ledgerchat.org (X25519MLKEM768).',
      'X-Wing (ML-KEM-768 + X25519) confirmed in the XMTP version we ship, protecting the secrets of every conversation.',
      'Every public page, document and comment brought in line with this inventory. A test in CI refuses any claim that overstates our quantum protection.',
    ],
  },
  {
    id: 'bn254',
    title: 'BN254 response',
    when: 'From 6 December 2026',
    state: 'in progress',
    items: [
      'The layers whose proofs rely on BN254 are marked as weakened in this inventory, and the BN254 notice explains, layer by layer, what the warning means for you.',
      'Oxide, the open-source protection Aztec Labs published on 6 December 2026, is being studied for the private wallet. Ledger Chat does not use it yet, and the BN254 notice will say when that changes.',
      'Verified accounts rely on ZKPassport proofs over BN254. New verifications are counted every day and can be paused during an incident; a way for every account to verify again is being prepared for when ZKPassport offers proofs that do not rely on BN254.',
    ],
  },
  {
    id: 'phase-1',
    title: 'Phase 1: close what is in our hands',
    when: 'December 2026 to January 2027',
    state: 'in progress',
    items: [
      'No new feature carries messages or payment details over a classical-only key exchange. The onion relay layer stays without traffic until it uses a hybrid KEM whose implementation has been externally reviewed.',
      'An ML-KEM-768 implementation written from FIPS 203 is in our repository (lib/crypto/ml-kem), matched against OpenSSL in both directions, including implicit rejection. It has had no external review, so it is used only together with older key exchanges and never on its own.',
      'The account key that travels when you add a device, and the channel key of a linked computer, are agreed with X-Wing and P-256 together. The earlier format is refused.',
      'Aztec addresses travel only inside end-to-end encrypted conversations, never on public pages or profiles. Explain to each person that a Fee Juice deposit from Ethereum makes the receiving address public there.',
      'Algorithm names are versioned in every format we define, so a key exchange can be replaced without breaking old messages.',
      'XMTP releases that extend post-quantum protection are adopted after review.',
      "Checked on 4 December 2026: our ML-KEM-768 also matches NIST's own ACVP vectors for FIPS 203 (key generation, encapsulation, decapsulation with implicit rejection, key checks). A weekly check re-verifies both hybrid layers and fails when either can no longer be seen. Every format we define names its algorithms and version (lib/security/crypto-formats.ts).",
    ],
  },
  {
    id: 'phase-2',
    title: 'Phase 2: adopt Aztec\'s hardened libraries',
    when: 'From February 2027',
    state: 'depends on others',
    items: [
      'Review and adopt the libraries and contract patterns Aztec publishes against harvest now, decrypt later.',
      'Deliver private payment notes off chain, through the end-to-end encrypted conversation, where Aztec\'s patterns allow it.',
    ],
  },
  {
    id: 'phase-3',
    title: 'Phase 3: prepare every account for new keys',
    when: 'During 2027',
    state: 'depends on others',
    items: [
      'Follow Aztec\'s choice of post-quantum signature, encryption and proving system.',
      'Design how each person moves their private account, balances and identity to new keys without losing them or opening a second account.',
    ],
  },
  {
    id: 'phase-4',
    title: 'Phase 4: full migration',
    when: 'From 2027, with Aztec and Ethereum',
    state: 'depends on others',
    items: [
      'Move accounts, addresses and payments with Aztec\'s migration, which it now aims for in 2027.',
      'Replace wallet sign in and passkey signatures as Ethereum (target 2029), browsers and authenticators offer post-quantum signatures.',
    ],
  },
];

/** Phrases that would claim more than PQ_LAYERS supports. Checked by the claims test. */
export const PQ_FORBIDDEN_CLAIMS: RegExp[] = [
  /quantum[- ]proof(?! by)/i,
  /\b(fully|completely|100%) (post[- ])?quantum/i,
  /post[- ]quantum[- ]ready/i,
  /quantum[- ]safe/i,
  /quantum[- ]aware/i,
];
