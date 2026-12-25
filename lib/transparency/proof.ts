/**
 * lib/transparency/proof.ts: what travels with the answer to «who is @name?». Types only, for both sides.
 */
import type { Epoch, Head } from './format';
import type { MapProof } from './map';

/** Between two versions of a name: what the person who has it now may know. Never another person's address. */
export interface Step { version: number; holder: string; who: 'you' | 'nobody' | 'other'; opening?: string }
export interface NameProof {
  v: 1;
  head: Head;
  epoch: Epoch;
  inclusion: string[];
  consistency: string[];
  map: MapProof;
  /** null: this name was never anybody's. */
  current: { version: number; previous: string; address: string | null; opening: string } | null;
  steps?: Step[];
}

/** Changes of one name that a proof lists at most; somebody away for longer starts again from today. */
export const MAX_STEPS = 64;
