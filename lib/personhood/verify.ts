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
import { tmpdir } from 'node:os';
import { applyPersonhoodQuery, disclosed, personhoodDomain, PERSONHOOD_SCOPE } from './config';

export type PersonhoodProofCheck =
  | { ok: true; uniqueIdentifier: string; firstname: string; lastname: string; birthdate: unknown }
  | { ok: false; code: 'SDK_MISSING' | 'NOT_VERIFIED' | 'NO_IDENTIFIER' | 'MOCK_PROOF' | 'FACEMATCH' | 'WRONG_ACCOUNT' | 'WRONG_REQUEST' | 'MISSING_DATA' | 'VERIFY_ERROR'; detail?: string };

/** NullifierType in @zkpassport/sdk: NON_SALTED = 0, SALTED = 1, NON_SALTED_MOCK = 2, SALTED_MOCK = 3, NONE = 4. */
const NON_SALTED = 0;
const NON_SALTED_MOCK = 2;

export function personhoodDevMode(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.PERSONHOOD_DEV_MODE === 'on';
}

export { disclosed };

/**
 * 29 Nov 2026: every check ended in 503 because Node could not load the SDK. Its ESM build is written
 * for bundlers (it imports 'buffer/', JSON without an import attribute and named exports from CommonJS
 * packages), and the package is external on the server (next.config.js serverExternalPackages), so
 * import() reached that build and threw. Its CommonJS build loads in plain Node: require it, with a
 * require made at run time so the bundler leaves it alone.
 */
export async function loadZkPassportSdk(): Promise<any> {
  const nodeModule: typeof import('node:module') =
    (process as any).getBuiltinModule?.('node:module') ?? (await import(/* webpackIgnore: true */ 'node:module'));
  return nodeModule.createRequire(`${process.cwd()}/package.json`)('@zkpassport/sdk');
}

function errText(e: unknown): string {
  return String((e as Error)?.message || e || 'unknown error').replace(/\s+/g, ' ').slice(0, 200);
}

export async function checkPersonhoodProof(input: {
  proofs: unknown;
  queryResult: any;
  /** Null when the person is signed out (sign-in with ZKPassport): nothing is bound to an account yet. */
  wallet: string | null;
  nonce: string;
}): Promise<PersonhoodProofCheck> {
  let mod: any;
  try {
    mod = await loadZkPassportSdk();
  } catch (e) {
    console.error('[personhood] @zkpassport/sdk did not load:', errText(e));
    return { ok: false, code: 'SDK_MISSING', detail: errText(e) };
  }
  const devMode = personhoodDevMode();
  let uid = '';
  try {
    const zk = new mod.ZKPassport(personhoodDomain());
    const { query } = applyPersonhoodQuery(zk.createQuery(), input.wallet, input.nonce).done() as { query: unknown };
    const args = {
      proofs: input.proofs,
      originalQuery: query,
      queryResult: input.queryResult,
      scope: PERSONHOOD_SCOPE,
      devMode,
      // The local verifier writes its proving files; the app's home folder is read-only in the container.
      writingDirectory: tmpdir(),
    };
    let out: any;
    try {
      out = await zk.verify(args);
    } catch (e) {
      // 29 Nov 2026: a local verifier that throws (missing native files, a newer proof version) used to
      // end every sign-in with "not available". Ask ZKPassport's verifier, as verifierMode "auto" does
      // when the local result is not verified.
      console.error('[personhood] local verify() threw, trying the ZKPassport verifier:', errText(e));
      out = await zk.verify({ ...args, verifierMode: 'api' });
    }
    if (!out?.verified || out?.queryResultErrors) return { ok: false, code: 'NOT_VERIFIED' };
    uid = String(typeof out.uniqueIdentifier === 'string' ? out.uniqueIdentifier : out.uniqueIdentifier?.toString?.() ?? '');
    if (!uid) return { ok: false, code: 'NO_IDENTIFIER' };
    const type = Number(out.uniqueIdentifierType ?? NON_SALTED);
    if (type !== NON_SALTED && !(devMode && type === NON_SALTED_MOCK)) return { ok: false, code: 'MOCK_PROOF' };
  } catch (e) {
    // Only the error text: never the proofs or the disclosed values.
    console.error('[personhood] verify() failed:', errText(e));
    return { ok: false, code: 'VERIFY_ERROR', detail: errText(e) };
  }

  const r = input.queryResult ?? {};
  if (r.facematch?.passed !== true) return { ok: false, code: 'FACEMATCH' };
  const bound = r.bind ?? {};
  if (input.wallet && String(bound.user_address ?? '').toLowerCase() !== input.wallet.toLowerCase()) return { ok: false, code: 'WRONG_ACCOUNT' };
  if (!input.wallet && bound.user_address) return { ok: false, code: 'WRONG_ACCOUNT' };
  if (String(bound.custom_data ?? '') !== input.nonce) return { ok: false, code: 'WRONG_REQUEST' };

  const firstname = disclosed(r, 'firstname');
  const lastname = disclosed(r, 'lastname');
  const birthdate = disclosed(r, 'birthdate');
  if (typeof firstname !== 'string' || typeof lastname !== 'string' || !birthdate) return { ok: false, code: 'MISSING_DATA' };
  return { ok: true, uniqueIdentifier: uid, firstname, lastname, birthdate };
}
