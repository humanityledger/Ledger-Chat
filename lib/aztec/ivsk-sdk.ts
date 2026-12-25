/**
 * lib/aztec/ivsk-sdk.ts: the two SDK facts that G7 v3 needs (lib/aztec/ivsk-challenge.ts),
 * read through aztec.js 6.0.0 so they are Aztec's own derivations, not ours:
 *  - the master incoming viewing secret key of an account secret (deriveKeys);
 *  - the master incoming viewing public key inside an announced `publicKeys` string.
 */
export async function ivskFromSecret(secret: unknown): Promise<bigint> {
  const { deriveKeys } = (await import('@aztec-labs/aztec.js/keys')) as any;
  const k = await deriveKeys(secret);
  return BigInt(k.masterIncomingViewingSecretKey.toString());
}

export async function ivpkFromPublicKeys(publicKeys: string): Promise<{ x: bigint; y: bigint }> {
  const { PublicKeys } = (await import('@aztec-labs/aztec.js/keys')) as any;
  const p = PublicKeys.fromString(publicKeys).ivpkM; // its name since Aztec 6 (test/unit/aztec/ivsk-sdk.test.ts)
  return { x: BigInt(p.x.toString()), y: BigInt(p.y.toString()) };
}
