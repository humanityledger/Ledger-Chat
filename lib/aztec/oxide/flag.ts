/**
 * lib/aztec/oxide/flag.ts — whether the wallet may offer Oxide at all (prompt F2, fails closed).
 *
 * All of these, or nothing:
 *   - NEXT_PUBLIC_OXIDE is "on", or "pilot": only for the accounts that the server names (pilot.ts). Anything else is
 *     off, and off is the default; fixed at build time;
 *   - deployments/aztec-mainnet.json → oxide.stage is staged or live, or spike for the pilot only;
 *   - oxide.pins parse and are verifiedOnChain.
 * What the app may *say* about
 * Oxide is decided elsewhere (lib/security/bn254.ts → oxideIsLive), from the same registry.
 */
import registry from '../../../deployments/aztec-mainnet.json';
import { oxideRecord } from '@/lib/security/bn254';
import { oxidePins, type OxidePins } from './pins';

export function oxideMode(v: string | undefined = process.env.NEXT_PUBLIC_OXIDE): 'off' | 'pilot' | 'on' {
  return v === 'on' || v === 'pilot' ? v : 'off';
}

export type OxideBlock = 'flag-off' | 'stage' | 'pins-missing' | 'pins-unverified';

export function oxideAvailability(flag: string | undefined = process.env.NEXT_PUBLIC_OXIDE, reg: unknown = registry): { ok: true; pins: OxidePins; pilot: boolean } | { ok: false; reason: OxideBlock } {
  const mode = oxideMode(flag);
  if (mode === 'off') return { ok: false, reason: 'flag-off' };
  const rec = oxideRecord(reg);
  // The spike stage is the pilot's: "on" opens nothing to everyone before the registry says staged or live.
  if (rec.stage === 'evaluating' || (rec.stage === 'spike' && mode !== 'pilot')) return { ok: false, reason: 'stage' };
  const pins = oxidePins(reg);
  if (!pins) return { ok: false, reason: 'pins-missing' };
  if (!pins.verifiedOnChain) return { ok: false, reason: 'pins-unverified' };
  return { ok: true, pins, pilot: mode === 'pilot' };
}
