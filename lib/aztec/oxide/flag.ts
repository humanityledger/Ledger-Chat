/**
 * lib/aztec/oxide/flag.ts — whether the wallet may offer Oxide at all (prompt F2, fails closed).
 *
 * All of these, or nothing:
 *   - NEXT_PUBLIC_OXIDE is exactly "on" (off by default; fixed at build time);
 *   - deployments/aztec-mainnet.json → oxide.stage is spike, staged or live;
 *   - oxide.pins parse and are verifiedOnChain.
 * In the spike stage only the operator's own build turns the flag on. What the app may *say* about
 * Oxide is decided elsewhere (lib/security/bn254.ts → oxideIsLive), from the same registry.
 */
import registry from '../../../deployments/aztec-mainnet.json';
import { oxideRecord } from '@/lib/security/bn254';
import { oxidePins, type OxidePins } from './pins';

export function oxideFlagOn(v: string | undefined = process.env.NEXT_PUBLIC_OXIDE): boolean {
  return v === 'on';
}

export type OxideBlock = 'flag-off' | 'stage' | 'pins-missing' | 'pins-unverified';

export function oxideAvailability(flag: string | undefined = process.env.NEXT_PUBLIC_OXIDE, reg: unknown = registry): { ok: true; pins: OxidePins } | { ok: false; reason: OxideBlock } {
  if (!oxideFlagOn(flag)) return { ok: false, reason: 'flag-off' };
  const rec = oxideRecord(reg);
  if (rec.stage === 'evaluating') return { ok: false, reason: 'stage' };
  const pins = oxidePins(reg);
  if (!pins) return { ok: false, reason: 'pins-missing' };
  if (!pins.verifiedOnChain) return { ok: false, reason: 'pins-unverified' };
  return { ok: true, pins };
}
