/**
 * lib/document/verify.ts: one question, one answer. Is this a document that a listed country signed, that
 * is in force, and whose chip is here? (ICAO Doc 9303; docs/ADR/008-documento-propio.md)
 *
 * No proof system takes part and no curve of ours: what is checked is the country's own signature.
 * Nothing is stored, logged or sent from here, and a refusal carries a code and no data.
 */
import { verifyActiveAuthentication, type Presence } from './chip-presence';
import { verifyChain } from './chain';
import { DocError, refuse, type DocCode } from './errors';
import { assertCurrent, parseDg1, type Mrz } from './mrz';
import { sizeOf, weakest, type Level } from './policy';
import type { RootList } from './roots';
import { assertDataGroup, openSod, type SecurityObject } from './sod';
import { MAX_DG } from './tlv';

export interface DocumentReading {
  sod: Uint8Array;
  dg1: Uint8Array;
  dg14: Uint8Array | null;
  dg15: Uint8Array | null;
  /** The chip's answer to the challenge of this request. */
  chipSignature: Uint8Array | null;
}

export interface VerifiedDocument {
  level: Level;
  presence: Presence;
  mrz: Mrz;
  security: SecurityObject;
  root: { country: string; sha256: string };
  /** Sizes of the keys in the chain and of the chip's own, for the record of this check: 'ec384,rsa4096,chip-rsa1024'. */
  algorithms: string;
}

export type DocumentCheck = { ok: true; document: VerifiedDocument } | { ok: false; code: DocCode };

export function verifyDocument(r: DocumentReading, ctx: { challenge: Uint8Array; roots: RootList; now: Date }): DocumentCheck {
  try {
    for (const dg of [r.dg1, r.dg14, r.dg15]) if (dg && dg.length > MAX_DG) refuse('TOO_LARGE');
    const security = openSod(r.sod);
    assertDataGroup(security, 1, r.dg1);
    if (r.dg14) assertDataGroup(security, 14, r.dg14);
    if (r.dg15) assertDataGroup(security, 15, r.dg15);

    const mrz = parseDg1(r.dg1, ctx.now);
    const chain = verifyChain({ signer: security.signer, signerDer: security.signerDer, issuer: mrz.issuer, roots: ctx.roots, now: ctx.now });
    assertCurrent(mrz, ctx.now);

    // The country says which proofs this chip can give. Leaving one out is a refusal, not a weaker yes (A21).
    let presence: Presence = 'unproven';
    const algorithms = [...new Set([sizeOf(chain.root.key), sizeOf(security.signer.publicKey)])].sort();
    if (security.hashes.has(15)) {
      if (!r.dg15 || !r.chipSignature) refuse('CHIP_REQUIRED');
      if (security.hashes.has(14) && !r.dg14) refuse('DG_MISSING');
      algorithms.push(verifyActiveAuthentication({ dg15: r.dg15, dg14: r.dg14, challenge: ctx.challenge, signature: r.chipSignature }));
      presence = 'active';
    }
    return { ok: true, document: { level: weakest(chain.level), presence, mrz, security, root: { country: chain.root.country, sha256: chain.root.sha256 }, algorithms: algorithms.join(',') } };
  } catch (e) {
    return { ok: false, code: e instanceof DocError ? e.code : 'INTERNAL' };
  }
}
