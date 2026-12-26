/**
 * lib/security/crypto-formats.ts: every data format Ledger Chat defines that carries or derives
 * key material, with the identifier that names its algorithms and version (4 Dec 2026).
 *
 * Why: when a primitive must be replaced (a post-quantum KEM, a stronger KDF), a reader must know
 * which algorithm sealed what it is reading, so old data still opens and new data uses the new
 * algorithm. A format without such an identifier cannot be migrated safely. The test
 * test/unit/security/crypto-formats.test.ts checks that each identifier below is really in the
 * source that writes and reads it, and that a reader refuses an unknown version.
 */
export interface CryptoFormat {
  id: string;
  file: string;
  /** Literal identifier(s) present in the source. */
  identifiers: string[];
  algorithms: string;
  /** Where the bytes live, which decides whether harvest-now-decrypt-later applies. */
  stored: string;
  pq: 'symmetric (256-bit, wide margin)' | 'inherits the carrier (MLS: X-Wing for group secrets)' | 'hybrid (X-Wing and P-256)' | 'hybrid (X-Wing, inside MLS)' | 'hybrid (ML-DSA-65 and secp256k1)' | 'post-quantum signature' | 'classical key agreement' | 'classical signature';
}

export const CRYPTO_FORMATS: CryptoFormat[] = [
  { id: 'archive', file: 'lib/backup/encrypted-archive.ts', identifiers: ["ARCHIVE_FORMAT = 'ledger-chat-archive'", 'ARCHIVE_VERSION = 2', "kdf: 'Argon2id'", "kdf: 'PBKDF2-SHA256'"], algorithms: 'Argon2id (64 MiB, 3 passes), AES-256-GCM. Opens version 1: PBKDF2-SHA256, 600,000 iterations', stored: 'a file the person keeps', pq: 'symmetric (256-bit, wide margin)' },
  { id: 'attachment', file: 'lib/chat/remote-attachment.ts', identifiers: ["ATTACHMENT_SCHEME = 'aes-256-gcm-hkdf-sha256'", 'v: 1'], algorithms: 'AES-256-GCM, HKDF-SHA256, fresh secret per file; key inside the XMTP message', stored: 'ciphertext on Cloudflare R2', pq: 'inherits the carrier (MLS: X-Wing for group secrets)' },
  { id: 'passkey', file: 'lib/aztec/wallet/passkey.ts', identifiers: ["PASSKEY_SCHEME = 'hl/passkey-unlock/v1'"], algorithms: 'WebAuthn PRF, HKDF-SHA256, AES-256-GCM wrap of the account root', stored: 'device and /api/aztec/passkeys (ciphertext)', pq: 'symmetric (256-bit, wide margin)' },
  { id: 'device-add', file: 'lib/g8/deviceKey.ts', identifiers: ["DEVICE_ADD_SCHEME = 'hl/g8/device-add/v2'", 'v: 2'], algorithms: 'X-Wing and ECDH P-256, HKDF-SHA256, AES-256-GCM; pairing code PBKDF2-SHA256', stored: 'ciphertext on our server for fifteen minutes, handed over once', pq: 'hybrid (X-Wing and P-256)' },
  { id: 'device-wrap', file: 'lib/g8/deviceKey.ts', identifiers: ["DEVICE_WRAP_SCHEME = 'hl/g8/device-wrap/v1'"], algorithms: 'WebAuthn PRF, HKDF-SHA256, AES-256-GCM wrap of the account root', stored: 'device and /api/auth/device-key/record (ciphertext)', pq: 'symmetric (256-bit, wide margin)' },
  { id: 'link-computer', file: 'lib/link/pairing.ts', identifiers: ["LINK_SCHEME = 'hl/link-computer/v2'", 'v: 2'], algorithms: 'X-Wing and ECDH P-256, HKDF-SHA256, AES-256-GCM; the QR carries the SHA-256 of the key', stored: 'ciphertext on our server for five minutes', pq: 'hybrid (X-Wing and P-256)' },
  { id: 'call-seal', file: 'lib/calls/seal/agreement.ts', identifiers: ["CALL_SEAL_SCHEME = 'hl/call-seal/v1'", 'const VERSION = 1'], algorithms: 'X-Wing and ECDH P-256 together with a secret sent in the chat, HKDF-SHA512, HMAC-SHA256; media in SFrame (RFC 9605) with AES-256-GCM', stored: 'nowhere: the keys live as long as the call; the offer stays in the E2E conversation', pq: 'hybrid (X-Wing and P-256)' },
  { id: 'document-reading', file: 'lib/document/reading.ts', identifiers: ["READING_SCHEME = 'hl/document/reading/v1'", 'v: 1'], algorithms: 'X-Wing and ECDH P-256, HKDF-SHA256, AES-256-GCM, to a key of our server that lasts three months. Off (PERSONHOOD_CHIP)', stored: 'nowhere: opened, checked and forgotten in one request', pq: 'hybrid (X-Wing and P-256)' },
  { id: 'link-channel', file: 'lib/link/channel.ts', identifiers: ['ledger-link-v1|'], algorithms: 'AES-256-GCM under a random key sent in link-computer', stored: 'ciphertext on our server for three minutes', pq: 'symmetric (256-bit, wide margin)' },
  { id: 'agent-pairing', file: 'lib/agents/pairing.ts', identifiers: ["'ledgerchat-agent/link/v1'"], algorithms: 'ECDH P-256, HKDF-SHA256, AES-256-GCM. The server makes the agent key, it can be revoked, and TLS carries it', stored: 'ciphertext on our server for ten minutes', pq: 'classical key agreement' },
  { id: 'pq-dm', file: 'lib/crypto/pq-envelope/session.ts', identifiers: ["SESSION_TYPE = 'hl.pq_session'", "PREKEY_TYPE = 'hl.pq_prekey'", "lp('hl.pq.session.v2')"], algorithms: 'X-Wing (ML-KEM-768 and X25519), HKDF-SHA256, one chain for each device and week, AES-256-GCM. Off (NEXT_PUBLIC_PQ_DM)', stored: 'inside the E2E conversation; chains and texts read, encrypted in the browser', pq: 'hybrid (X-Wing, inside MLS)' },
  { id: 'onion', file: 'lib/onion/OnionCrypto.ts', identifiers: ['P-256'], algorithms: 'ECDH P-256, HKDF-SHA-256, AES-256-GCM. Carries no messages', stored: 'nowhere', pq: 'classical key agreement' },
  { id: 'signin-key', file: 'lib/g8/signInKey.ts', identifiers: ["SIGNIN_SCHEME = 'hl/g8/signin/v1'", "SIGNIN_KEY_INFO = 'hl/g8/mldsa65/v1'", 'v: 1'], algorithms: 'ML-DSA-65 next to secp256k1, over the same EIP-4361 text. Off (PQ_SIGNIN)', stored: 'the public key on our server', pq: 'hybrid (ML-DSA-65 and secp256k1)' },
  { id: 'server-cert', file: 'lib/crypto/server-keys.ts', identifiers: ["SERVER_CERT_SCHEME = 'hl/server-cert/v1'", 'v: 1'], algorithms: 'SLH-DSA-SHA2-256s over an ML-DSA-87 key. Not connected: no root exists', stored: 'public', pq: 'post-quantum signature' },
  { id: 'wallet-root-v2', file: 'lib/aztec/wallet/root-v2.ts', identifiers: ["SCHEME = 'hl/aztec/root/v2'"], algorithms: 'HKDF-SHA256 from the passkey secret. Not connected', stored: 'nowhere', pq: 'symmetric (256-bit, wide margin)' },
  { id: 'same-person', file: 'lib/same-person/document.ts', identifiers: ["alg: 'ES256'"], algorithms: 'ECDSA P-256 (JWT)', stored: 'inside the E2E conversation', pq: 'classical signature' },
  { id: 'xmtp-token', file: 'lib/xmtp/backend-token.ts', identifiers: ['ES256'], algorithms: 'ECDSA P-256 (JWT); the messaging backend asks for it', stored: 'nowhere, minutes of life', pq: 'classical signature' },
  { id: 'oxide-request', file: 'lib/aztec/oxide/hpke.ts', identifiers: ['const KEM_ID = 0x0010'], algorithms: 'HPKE DHKEM(P-256), HKDF-SHA256, AES-128-GCM: the only suite the enclave of Aztec Labs accepts. Pilot, two accounts of our own', stored: 'sent to the enclave, not kept by us', pq: 'classical key agreement' },
  { id: 'relay-list', file: 'lib/relay/relays.ts', identifiers: ['NEXT_PUBLIC_LEDGER_RELAY_LIST_KEY'], algorithms: 'ECDSA P-256 over the list of relays. No key is set, so no list is accepted', stored: 'public', pq: 'classical signature' },
  { id: 'g7-binding', file: 'lib/aztec/peer-binding.ts', identifiers: ["BINDING_SCHEME_V2 = 'hl/aztec-binding/v2'"], algorithms: 'Schnorr over Grumpkin, sha256ToField, domain-separated statement', stored: 'inside the E2E conversation', pq: 'classical signature' },
  { id: 'g7-ivsk-pop', file: 'lib/aztec/ivsk-challenge.ts', identifiers: ["IVSK_POP_SCHEME = 'hl/ivsk-pop/v1'"], algorithms: 'ECDH on Grumpkin, SHA-256 (off unless the build asks for it)', stored: 'inside the E2E conversation; its result, in the browser', pq: 'classical signature' },
  { id: 'names-log', file: 'lib/transparency/format.ts', identifiers: ["INDEX_SALT = 'ledger-chat names index v1'", "'ledger-chat names holder v1'", "'ledger-chat names value v1'", "'ledger-chat names epoch v1'", "'ledger-chat names head v1'"], algorithms: 'SHA-256 Merkle log (RFC 9162) and map, scrypt index, Ed25519 over the head', stored: 'table NameLogEntry; what a device saw, in its browser', pq: 'classical signature' },
  { id: 'history-capsule', file: 'lib/communities/mls-history-backfill.ts', identifiers: ["HIST_CAP_PREFIX = '__HL_HIST_CAP__::'", 'v: 1'], algorithms: 'none of its own: an MLS message', stored: 'inside the MLS group', pq: 'inherits the carrier (MLS: X-Wing for group secrets)' },
];
