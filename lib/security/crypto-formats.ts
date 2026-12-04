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
  pq: 'symmetric (256-bit, wide margin)' | 'inherits the carrier (MLS: X-Wing for group secrets)' | 'classical signature';
}

export const CRYPTO_FORMATS: CryptoFormat[] = [
  { id: 'archive', file: 'lib/backup/encrypted-archive.ts', identifiers: ["ARCHIVE_FORMAT = 'ledger-chat-archive'", 'ARCHIVE_VERSION = 1', "kdf: 'PBKDF2-SHA256'"], algorithms: 'PBKDF2-SHA256 600,000 iterations, AES-256-GCM', stored: 'a file the person keeps', pq: 'symmetric (256-bit, wide margin)' },
  { id: 'attachment', file: 'lib/chat/remote-attachment.ts', identifiers: ["ATTACHMENT_SCHEME = 'aes-256-gcm-hkdf-sha256'", 'v: 1'], algorithms: 'AES-256-GCM, HKDF-SHA256, fresh secret per file; key inside the XMTP message', stored: 'ciphertext on Cloudflare R2', pq: 'inherits the carrier (MLS: X-Wing for group secrets)' },
  { id: 'passkey', file: 'lib/aztec/wallet/passkey.ts', identifiers: ["PASSKEY_SCHEME = 'hl/passkey-unlock/v1'"], algorithms: 'WebAuthn PRF, HKDF-SHA256, AES-256-GCM wrap of the account root', stored: 'device and /api/aztec/passkeys (ciphertext)', pq: 'symmetric (256-bit, wide margin)' },
  { id: 'xmtp-db-key', file: 'lib/xmtp/db-key.ts', identifiers: ["DB_KEY_VERSION = 'hl/xmtp-db/v1'", "'hl/xmtp/v1/db-key'", "'hl/xmtp/v1/wrap'"], algorithms: 'HKDF-SHA256 from a wallet signature, AES-256-GCM wrap', stored: 'this device', pq: 'symmetric (256-bit, wide margin)' },
  { id: 'device-key-vault', file: 'lib/xmtp/device-key-vault.ts', identifiers: ["DB_NAME = 'hl-xmtp-device-keys'", 'VERSION = 1'], algorithms: 'non-extractable AES-256-GCM CryptoKey in IndexedDB', stored: 'this device', pq: 'symmetric (256-bit, wide margin)' },
  { id: 'g7-binding', file: 'lib/aztec/peer-binding.ts', identifiers: ["BINDING_SCHEME_V2 = 'hl/aztec-binding/v2'"], algorithms: 'Schnorr over Grumpkin, sha256ToField, domain-separated statement', stored: 'inside the E2E conversation', pq: 'classical signature' },
  { id: 'g7-ivsk-pop', file: 'lib/aztec/ivsk-challenge.ts', identifiers: ["IVSK_POP_SCHEME = 'hl/ivsk-pop/v1'"], algorithms: 'ECDH on Grumpkin, SHA-256 (draft, off)', stored: 'inside the E2E conversation', pq: 'classical signature' },
  { id: 'history-capsule', file: 'lib/communities/mls-history-backfill.ts', identifiers: ["HIST_CAP_PREFIX = '__HL_HIST_CAP__::'", 'v: 1'], algorithms: 'none of its own: an MLS message', stored: 'inside the MLS group', pq: 'inherits the carrier (MLS: X-Wing for group secrets)' },
];
