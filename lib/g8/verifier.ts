/**
 * G8 proof verification (spec §6). Fail-closed: until the compiled circuit
 * (circuits/g8_admission/target/g8_admission.json) and its verification key
 * are pinned in G8_CIRCUIT, every proof is rejected with 'circuit-not-pinned'
 * — Level 2 is shown as "coming", never faked. Context, root, scope, freshness,
 * expiry and tier checks are pure and run first, so they are tested today; the nonce is
 * consumed next, so replays are refused today too.
 */
import { MAX_CLOCK_SKEW_SECONDS } from '@/lib/g8/constants';
import { contextBinding, type ContextInput } from '@/lib/g8/hash';
import circuitPin from '@/lib/g8/circuit-pin.json';

/**
 * The pinned circuit, from lib/g8/circuit-pin.json, which only the "G8 admission circuit" workflow
 * writes (scripts/g8/pin-circuit.mjs, B7). Null while that file is absent or malformed: then every
 * proof is rejected with 'circuit-not-pinned'.
 */
export function parseCircuitPin(raw: unknown): { artifactSha256: string; vkHex: string } | null {
  const r = raw as { artifactSha256?: unknown; vkHex?: unknown } | null;
  if (!r || typeof r !== 'object') return null;
  if (typeof r.artifactSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(r.artifactSha256)) return null;
  if (typeof r.vkHex !== 'string' || !/^(?:[0-9a-f]{2}){64,}$/.test(r.vkHex)) return null;
  return { artifactSha256: r.artifactSha256, vkHex: r.vkHex };
}

export const G8_CIRCUIT: { artifactSha256: string; vkHex: string } | null = parseCircuitPin(circuitPin);

export interface AdmissionProof {
  proofHex: string;
  publicInputs: { root: string; sanctionRoot: string; scope: string; tag: string; context: string; tMin: number; tierMask: number };
  context: ContextInput;
}

/**
 * What the verifier knows on its own side. Security review, 6 December 2026 (H-2, M-2): every
 * value a policy depends on comes from here, never from the proof. The prover's public inputs
 * are only accepted when they match it.
 */
export interface VerifierState {
  roots: string[];
  sanctionRoot: string;
  myScope: string;
  /** Milliseconds, the verifier's clock. */
  now: number;
  /** The authenticated caller, from the session (never from the proof). */
  wallet: string;
  /** This verifier's own inbox. */
  inbox: string;
  /** Attribute bits the gate requires; 0 = none. */
  requiredTierMask: number;
  /**
   * Takes a nonce this verifier issued for this wallet: resolves true exactly once, and false
   * when the nonce is unknown, expired or already used. Called once per proof, before the proof
   * is checked, so a replayed proof is refused even if verification is slow.
   */
  consumeNonce: (nonce: string, wallet: string) => Promise<boolean>;
}

export type VerifyReason =
  | 'circuit-not-pinned' | 'root' | 'sanctions' | 'scope' | 'stale' | 'context' | 'expiry' | 'tier' | 'replay' | 'proof';
export type VerifyResult = { ok: true; tag: string } | { ok: false; reason: VerifyReason };

const low = (x: string) => String(x).toLowerCase();
const asBig = (x: string): bigint | null => { try { return BigInt(x); } catch { return null; } };

export async function checkPublicInputs(p: AdmissionProof, st: VerifierState): Promise<VerifyResult> {
  const pi = p.publicInputs;
  const nowSec = Math.floor(st.now / 1000);
  if (!st.roots.map(low).includes(low(pi.root))) return { ok: false, reason: 'root' };
  if (low(pi.sanctionRoot) !== low(st.sanctionRoot)) return { ok: false, reason: 'sanctions' };
  if (low(pi.scope) !== low(st.myScope)) return { ok: false, reason: 'scope' };
  // H-2: the circuit proves t_exp >= t_min and (attrs & mask) == mask for the t_min and mask in
  // the proof. They bind only if they are at least what this verifier requires.
  if (!Number.isSafeInteger(pi.tMin) || pi.tMin < nowSec - MAX_CLOCK_SKEW_SECONDS) return { ok: false, reason: 'expiry' };
  const need = st.requiredTierMask >>> 0;
  if (!Number.isSafeInteger(pi.tierMask) || pi.tierMask < 0 || ((pi.tierMask >>> 0) & need) !== need) return { ok: false, reason: 'tier' };
  if (!Number.isSafeInteger(p.context.tNow) || Math.abs(p.context.tNow - nowSec) > MAX_CLOCK_SKEW_SECONDS) return { ok: false, reason: 'stale' };
  // M-2: the binding is recomputed from this verifier's own wallet and inbox; the proof's
  // context object only contributes the nonce and the time, and the nonce is single use.
  if (low(p.context.wallet) !== low(st.wallet) || low(p.context.inbox) !== low(st.inbox)) return { ok: false, reason: 'context' };
  const c = await contextBinding({ wallet: st.wallet, inbox: st.inbox, nonce: p.context.nonce, tNow: p.context.tNow });
  if (asBig(pi.context) !== c) return { ok: false, reason: 'context' };
  return { ok: true, tag: pi.tag };
}

export async function verifyAdmissionProof(p: AdmissionProof, st: VerifierState): Promise<VerifyResult> {
  const pre = await checkPublicInputs(p, st);
  if (!pre.ok) return pre;
  // Single use, taken before the (slow) proof check so two copies of one proof cannot both pass.
  if (!(await st.consumeNonce(p.context.nonce, low(st.wallet)).catch(() => false))) return { ok: false, reason: 'replay' };
  if (!G8_CIRCUIT) return { ok: false, reason: 'circuit-not-pinned' };
  try {
    // @aztec-foundation/bb.js 6.0.0 (the Aztec 6.0.0 toolchain): the verifier takes a Barretenberg
    // instance and the VK travels with the proof. The VK is this server's pin, never the prover's.
    const { Barretenberg, UltraHonkVerifierBackend } = (await import('@aztec-foundation/bb.js')) as unknown as {
      Barretenberg: { new: (o?: { threads?: number }) => Promise<{ destroy(): Promise<void> }> };
      UltraHonkVerifierBackend: new (api: unknown) => { verifyProof(x: { proof: Uint8Array; publicInputs: string[]; verificationKey: Uint8Array }): Promise<boolean> };
    };
    // bb.js takes each public input as a 32-byte big-endian field element in hex.
    const field = (x: string | number | bigint) => '0x' + BigInt(x).toString(16).padStart(64, '0');
    const hex = (h: string) => Uint8Array.from((h.replace(/^0x/, '').match(/../g) ?? []).map(b => parseInt(b, 16)));
    const api = await Barretenberg.new({ threads: 1 });
    const pi = p.publicInputs;
    // Public inputs in circuit order. Scope, sanction root and context are this verifier's own
    // values; root, tag, t_min and tier mask were checked above.
    const c = await contextBinding({ wallet: st.wallet, inbox: st.inbox, nonce: p.context.nonce, tNow: p.context.tNow });
    let ok = false;
    try {
      ok = await new UltraHonkVerifierBackend(api).verifyProof({
        proof: hex(p.proofHex),
        publicInputs: [pi.root, st.sanctionRoot, st.myScope, pi.tag, c, pi.tMin, pi.tierMask].map(field),
        verificationKey: hex(G8_CIRCUIT.vkHex),
      });
    } finally {
      await api.destroy().catch(() => undefined);
    }
    return ok ? { ok: true, tag: pi.tag } : { ok: false, reason: 'proof' };
  } catch {
    return { ok: false, reason: 'proof' };
  }
}
