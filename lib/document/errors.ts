/**
 * lib/document/errors.ts: why a document was refused. A closed list: a refusal never carries a value
 * read from the document, so it can be logged and counted (docs/plan/PROMPT_DOCUMENTO_SIN_BN254 §T8).
 */
export const DOC_CODES = [
  'TOO_LARGE', 'ASN1', 'ASN1_INDEFINITE', 'SOD_TAG', 'SOD_LENGTH', 'NOT_SIGNED_DATA', 'NOT_LDS', 'SIGNERS',
  'SIGNED_ATTRIBUTES', 'CONTENT_TYPE', 'MESSAGE_DIGEST', 'HASH_WEAK', 'SIGNATURE_ALGORITHM', 'KEY_WEAK', 'UNKNOWN_CURVE',
  'SOD_SIGNATURE', 'LDS', 'LDS_DUPLICATE_DG', 'DG_NOT_SIGNED', 'DG_HASH', 'DG_MISSING',
  'UNTRUSTED_SIGNER', 'KEY_USAGE', 'SIGNER_DATES', 'SIGNER_REVOKED', 'COUNTRY_MISMATCH',
  'MRZ_FORMAT', 'MRZ_CHECK', 'MRZ_DATE', 'DOCUMENT_EXPIRED',
  'CHIP_CHALLENGE', 'CHIP_KEY', 'CHIP_SIGNATURE', 'CHIP_REQUIRED', 'CHIP_UNPROVEN', 'INTERNAL',
] as const;
export type DocCode = (typeof DOC_CODES)[number];

export class DocError extends Error {
  constructor(public readonly code: DocCode) {
    super(code);
    this.name = 'DocError';
  }
}

export function refuse(code: DocCode): never {
  throw new DocError(code);
}

/** Runs a parser; whatever it throws becomes `code`, so no library message (which may quote data) gets out. */
export function guarded<T>(code: DocCode, run: () => T): T {
  try {
    return run();
  } catch (e) {
    throw e instanceof DocError ? e : new DocError(code);
  }
}
