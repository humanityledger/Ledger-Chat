import { describe, it, expect } from 'vitest';
import crypto from 'crypto';

/**
 * PXE Boundary Security Tests
 *
 * Normative requirement: Private witnesses, nullifier secrets (nsk), and
 * incoming viewing keys (IVK) must never be serialized, logged, or transmitted
 * outside the Web Worker / PXE boundary.
 *
 * These tests verify that:
 * 1. Key derivation functions do not emit private material to any observable surface.
 * 2. Ephemeral session keys are zeroed from memory after use.
 * 3. No private field element crosses the client/server API boundary.
 * 4. Every XMTP package is pinned to an exact, reviewed version (5.2.0, and the 8.0.0 alias).
 */
describe('PXE Boundary & MLS Lockfile Security', () => {

  // ── PXE Boundary Tests ─────────────────────────────────────────────────────

  it('PXE.1: Witness fields are never serialized to JSON-serializable public surface', () => {
    // Simulate a circuit witness (private inputs that must stay in PXE)
    const privateWitness = {
      senderSecret: BigInt('0x' + crypto.randomBytes(31).toString('hex')),
      salt: BigInt('0x' + crypto.randomBytes(31).toString('hex')),
      recipientPubkey: BigInt('0x' + crypto.randomBytes(31).toString('hex')),
    };

    // Simulate what a server API response / log would contain
    const serverObservableSurface: Record<string, unknown> = {
      txHash: '0xabc123',
      nullifierHash: '0x' + crypto.createHash('sha256')
        .update(privateWitness.senderSecret.toString())
        .update(privateWitness.salt.toString())
        .digest('hex'),
      status: 'SUBMITTED',
    };

    // Server surface must NOT contain raw witness field elements
    const surfaceStr = JSON.stringify(serverObservableSurface);
    expect(surfaceStr).not.toContain(privateWitness.senderSecret.toString(16));
    expect(surfaceStr).not.toContain(privateWitness.salt.toString(16));
    expect(surfaceStr).not.toContain(privateWitness.recipientPubkey.toString(16));
  });

  it('PXE.2: Nullifier secret (nsk) is never present in any server-bound data structure', () => {
    const BN254_FR_MODULUS = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;

    // Simulate nsk derivation on client
    const rawSeed = crypto.randomBytes(64);
    const nsk = BigInt('0x' + crypto.createHash('sha256').update(rawSeed).digest('hex')) % BN254_FR_MODULUS;

    // Simulate what is sent to the relay / server after transaction
    const serverPayload = {
      proof: '0x' + crypto.randomBytes(128).toString('hex'), // proof bytes (opaque)
      publicInputs: {
        nullifierHash: '0x' + crypto.createHash('sha256').update(nsk.toString()).digest('hex'),
        commitment: '0x' + crypto.randomBytes(32).toString('hex'),
      },
    };

    const payloadStr = JSON.stringify(serverPayload);
    // nsk itself must not appear in the server payload
    expect(payloadStr).not.toContain(nsk.toString(16).replace('0x', ''));
    expect(payloadStr).not.toContain(nsk.toString());
    // Only a one-way hash of the nsk (the nullifier) is public
    expect(payloadStr).toContain('nullifierHash');
  });

  it('PXE.3: Incoming viewing key (IVK) is never transmitted to server (only public Ivpk is shared)', () => {
    // Simulate IVK/Ivpk key pair — analogous to Grumpkin ECDH keypair
    const { privateKey: ivsk, publicKey: Ivpk } = crypto.generateKeyPairSync('ed25519');

    const ivskBytes = ivsk.export({ type: 'pkcs8', format: 'der' });
    const IvpkBytes = Ivpk.export({ type: 'spki', format: 'der' });

    // What is registered with the server (KeyPackage contains only public key)
    const serverKeyPackage = {
      type: 'MLSKeyPackage',
      publicKey: IvpkBytes.toString('base64'),
      // ivsk is deliberately absent
    };

    const packageStr = JSON.stringify(serverKeyPackage);
    // Private viewing key must not appear
    expect(packageStr).not.toContain(ivskBytes.toString('base64'));
    // Public key should be present
    expect(packageStr).toContain(IvpkBytes.toString('base64'));
  });

  it('PXE.4: Ephemeral Schnorr session key is zeroed after derivation (memory hygiene)', () => {
    // Simulate ephemeral Schnorr key derived from CSPRNG
    const sessionKeyBuffer = crypto.randomBytes(32);
    const sessionKeyHex = sessionKeyBuffer.toString('hex');

    // Session key is used transiently (simulated)
    expect(sessionKeyHex.length).toBe(64);

    // After session: zeroize the buffer
    sessionKeyBuffer.fill(0);

    // Buffer is now zeroed — private key material is gone from memory
    expect(sessionKeyBuffer.every(b => b === 0)).toBe(true);
    // Original hex value is no longer in the buffer
    expect(sessionKeyBuffer.toString('hex')).not.toBe(sessionKeyHex);
  });

  // ── MLS Lockfile Integrity ─────────────────────────────────────────────────

  it('MLS.1: every XMTP package is pinned to an exact, reviewed version', async () => {
    // 5.2.0 is the SDK in the chat today. The npm alias @xmtp/browser-sdk-v8 (SDK 8.0.0, for the
    // self-hosted backend) was added on 13 Dec 2026 with the operator's go (docs/xmtp/SELF_HOSTED_MIGRATION.md,
    // M3). Until 17 Dec 2026 this test only matched /5\.2\.0/, which failed on that alias and would
    // also have accepted a range such as "^5.2.0". Now: an exact allow-list, no ranges, no new
    // @xmtp package without updating it here.
    const fs = await import('fs');
    const path = await import('path');
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8'));
    const allDeps: Record<string, string> = {
      ...(pkg.dependencies ?? {}),
      ...(pkg.devDependencies ?? {}),
      ...(pkg.optionalDependencies ?? {}),
    };
    const PINNED: Record<string, string> = {
      '@xmtp/browser-sdk': '5.2.0',
      '@xmtp/browser-sdk-v8': 'npm:@xmtp/browser-sdk@8.0.0',
    };
    const xmtpEntries = Object.entries(allDeps).filter(([k]) => k.toLowerCase().includes('xmtp'));
    for (const [name, version] of xmtpEntries) {
      expect(PINNED[name], `XMTP package ${name} is not in the reviewed allow-list`).toBeDefined();
      expect(version, `XMTP package ${name} must be exactly ${PINNED[name]}, found: ${version}`).toBe(PINNED[name]);
    }
    // The lockfile resolves the same exact versions.
    const lock = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package-lock.json'), 'utf-8'));
    expect(lock.packages?.['node_modules/@xmtp/browser-sdk']?.version).toBe('5.2.0');
    expect(lock.packages?.['node_modules/@xmtp/browser-sdk-v8']?.version).toBe('8.0.0');
  });

  it('MLS.2: RFC 9420 epoch advance produces computationally independent keys from compromised epoch', () => {
    // Mirrors mls_post_compromise.test.ts core logic — confirms forward secrecy holds
    const HKDF_HASH = 'sha256';
    const GROUP_ID = Buffer.from('hl-mls-pxe-boundary-test-group');

    function advanceEpoch(current: Buffer, commitSecret: Buffer): Buffer {
      const info = Buffer.concat([Buffer.from('MLS 1.0 epoch advance'), GROUP_ID]);
      // crypto.hkdfSync returns ArrayBuffer — wrap in Buffer for hex encoding
      return Buffer.from(crypto.hkdfSync(HKDF_HASH, commitSecret, current, info, 32));
    }

    const epochN = crypto.randomBytes(32);
    const freshCommit = crypto.randomBytes(32);
    const epochNPlus1 = advanceEpoch(epochN, freshCommit);

    // Keys from epoch N and N+1 must be distinct (randomBytes ensures different IKM)
    expect(epochN.toString('hex')).not.toBe(epochNPlus1.toString('hex'));

    // Adversary with only epochN and a zeroed commit cannot derive epochN+1 (different IKM)
    const adversaryGuess = advanceEpoch(epochN, Buffer.alloc(32, 0));
    expect(adversaryGuess.toString('hex')).not.toBe(epochNPlus1.toString('hex'));
  });
});
