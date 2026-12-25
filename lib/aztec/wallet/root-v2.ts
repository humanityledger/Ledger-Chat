/**
 * lib/aztec/wallet/root-v2.ts: the keys of a private wallet made from the passkey's secret and from no signature
 * (docs/ADR/009-claves-de-la-cuenta-sin-curva.md, §Q2). NOT CONNECTED: no screen and no route imports it, and a test
 * keeps it that way until the operator approves the ADR.
 *
 * Today (lib/aztec/wallet/keys.ts, unchanged) those keys come from a secp256k1 signature of the account, so whoever could
 * compute the account's secp256k1 key could open the wallet without the passkey. Here:
 *
 *   root   = HKDF-SHA-256( account root of the passkey, salt = "hl/aztec/root/v2", info = "hl/aztec/root/v2/<network>" )
 *   secret, salt, signing key, store key and deposit secrets = HKDF-SHA-256( root, info = "hl/aztec/v2/<use>" )
 *
 * It is another wallet, with another address: nothing of a v1 wallet appears in it. Money moves only if its owner approves
 * and signs that move. An account that signs in with an Ethereum wallet has no passkey secret and no v2 wallet. The keys and
 * the proofs of Aztec itself are still on curves; this closes our own link and no other.
 */
export type WalletNetwork = 'alpha' | 'test';
const SCHEME = 'hl/aztec/root/v2';
const enc = (s: string) => new TextEncoder().encode(s);
const ab = (u: Uint8Array) => u.slice().buffer as ArrayBuffer;

async function hkdf(ikm: Uint8Array, salt: string, info: string, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ab(ikm), 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: ab(enc(salt)), info: ab(enc(info)) }, key, bytes * 8));
}

/** From the account root the passkey gives (lib/g8/passkeyAccount.ts unlockPasskeyFor), the same on every device of the account. */
export async function walletRootV2(accountRoot: Uint8Array, network: WalletNetwork): Promise<Uint8Array> {
  if (accountRoot.length < 32) throw new Error('NO_PRF');
  if (network !== 'alpha' && network !== 'test') throw new Error('Unknown network.');
  return hkdf(accountRoot, SCHEME, `${SCHEME}/${network}`, 32);
}

/** 48 bytes reduced modulo a 254-bit prime, as in v1: the bias is below 2^-128. */
async function field(root: Uint8Array, use: string, modulus: bigint): Promise<bigint> {
  const x = (await hkdf(root, SCHEME, `hl/aztec/v2/${use}`, 48)).reduce((a, b) => (a << 8n) | BigInt(b), 0n) % modulus;
  if (x === 0n) throw new Error('Derived a zero key.');
  return x;
}

export async function walletKeysV2(root: Uint8Array, frModulus: bigint, fqModulus: bigint): Promise<{ secret: bigint; salt: bigint; signingKey: bigint; storeKey: Uint8Array }> {
  if (root.length !== 32) throw new Error('A v2 root has 32 bytes.');
  const [secret, salt, signingKey, storeKey] = await Promise.all([
    field(root, 'secret', frModulus), field(root, 'salt', frModulus), field(root, 'signing', fqModulus), hkdf(root, SCHEME, 'hl/aztec/v2/store', 32),
  ]);
  return { secret, salt, signingKey, storeKey };
}

/** What a deposit from Ethereum is claimed with, or a deposit into Oxide spent with: found again on any device by its number. */
export async function depositSecretV2(root: Uint8Array, use: 'fee-juice-claim' | 'oxide-deposit', index: number, frModulus: bigint): Promise<bigint> {
  if (root.length !== 32) throw new Error('A v2 root has 32 bytes.');
  if (!Number.isInteger(index) || index < 0) throw new Error('Bad index.');
  return field(root, `${use}/${index}`, frModulus);
}
