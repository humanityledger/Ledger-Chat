/**
 * lib/personhood/verify.ts (server only): checks a ZKPassport answer before anything is trusted.
 *
 * The query is rebuilt here with the same calls the browser made (applyPersonhoodQuery), never taken
 * from the client, and verify() runs with the fixed domain and scope. On top of verify():
 *  - a unique identifier of the non-salted type (mock identifiers only in local dev mode);
 *  - the strict face match passed;
 *  - the proof is bound to this wallet and to this single-use request nonce;
 *  - name and birth date disclosed, for the person key.
 */
import { applyPersonhoodQuery, personhoodDomain, PERSONHOOD_SCOPE } from './config';

export type PersonhoodProofCheck =
  | { ok: true; uniqueIdentifier: string; firstname: string; lastname: string; birthdate: unknown }
  | { ok: false; code: 'SDK_MISSING' | 'NOT_VERIFIED' | 'NO_IDENTIFIER' | 'MOCK_PROOF' | 'FACEMATCH' | 'WRONG_ACCOUNT' | 'WRONG_REQUEST' | 'MISSING_DATA' | 'VERIFY_ERROR' };

/** NullifierType in @zkpassport/sdk: NON_SALTED = 0, SALTED = 1, NON_SALTED_MOCK = 2, SALTED_MOCK = 3, NONE = 4. */
const NON_SALTED = 0;
const NON_SALTED_MOCK = 2;

export function personhoodDevMode(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.PERSONHOOD_DEV_MODE === 'on';
}

/** A disclosed value, however the SDK version nests it ({ disclose: { result } } or { result }). */
export function disclosed(queryResult: any, key: string): unknown {
  const node = queryResult?.[key];
  if (node === undefined || node === null) return undefined;
  if (node?.disclose && 'result' in node.disclose) return node.disclose.result;
  if (typeof node === 'object' && 'result' in node) return node.result;
  return node;
}

export async function checkPersonhoodProof(input: {
  proofs: unknown;
  queryResult: any;
  wallet: string;
  nonce: string;
}): Promise<PersonhoodProofCheck> {
  let mod: any;
  try {
    mod = await import('@zkpassport/sdk');
  } catch {
    return { ok: false, code: 'SDK_MISSING' };
  }
  const devMode = personhoodDevMode();
  let uid = '';
  try {
    const zk = new mod.ZKPassport(personhoodDomain());
    const { query } = applyPersonhoodQuery(zk.createQuery(), input.wallet, input.nonce).done() as { query: unknown };
    const out = await zk.verify({
      proofs: input.proofs,
      originalQuery: query,
      queryResult: input.queryResult,
      scope: PERSONHOOD_SCOPE,
      devMode,
    });
    if (!out?.verified || out?.queryResultErrors) return { ok: false, code: 'NOT_VERIFIED' };
    uid = String(typeof out.uniqueIdentifier === 'string' ? out.uniqueIdentifier : out.uniqueIdentifier?.toString?.() ?? '');
    if (!uid) return { ok: false, code: 'NO_IDENTIFIER' };
    const type = Number(out.uniqueIdentifierType ?? NON_SALTED);
    if (type !== NON_SALTED && !(devMode && type === NON_SALTED_MOCK)) return { ok: false, code: 'MOCK_PROOF' };
  } catch {
    return { ok: false, code: 'VERIFY_ERROR' };
  }

  const r = input.queryResult ?? {};
  if (r.facematch?.passed !== true) return { ok: false, code: 'FACEMATCH' };
  const bound = r.bind ?? {};
  if (String(bound.user_address ?? '').toLowerCase() !== input.wallet.toLowerCase()) return { ok: false, code: 'WRONG_ACCOUNT' };
  if (String(bound.custom_data ?? '') !== input.nonce) return { ok: false, code: 'WRONG_REQUEST' };

  const firstname = disclosed(r, 'firstname');
  const lastname = disclosed(r, 'lastname');
  const birthdate = disclosed(r, 'birthdate');
  if (typeof firstname !== 'string' || typeof lastname !== 'string' || !birthdate) return { ok: false, code: 'MISSING_DATA' };
  return { ok: true, uniqueIdentifier: uid, firstname, lastname, birthdate };
}
