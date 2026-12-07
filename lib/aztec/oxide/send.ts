/**
 * lib/aztec/oxide/send.ts — one Oxide payment: simulate → second check by the enclave → rehearse → prove →
 * send, with the journal (lib/aztec/oxide/journal.ts) written at every step (prompt F2.2).
 *
 * What each step does on Aztec is in pipeline.ts. This file holds the rules that must not depend on it:
 *   - nothing is proved before the enclave's signatures have been checked (lib/aztec/oxide/enclave.ts) and
 *     the final transaction has been rehearsed with them;
 *   - gas comes from that rehearsal, explicitly, and the account must hold the most it can cost;
 *   - the hash is written before submitting; a committed entry is never run again;
 *   - one payment runs once at a time: a second tap while it runs is refused;
 *   - without a readable and writable journal there is no payment;
 *   - any failure before "sending" leaves nothing sent, and says so.
 */
import { EnclaveError } from './enclave';
import { TX_LIFETIME_MS, isCommitted, type JournalEntry, type JournalStore } from './journal';

export interface GasLimits {
  daGas: number;
  l2Gas: number;
}

export interface Rehearsal {
  gas: GasLimits;
  /** The gas settings to prove with (Aztec objects), matching `gas`. */
  gasSettings: unknown;
  /** The most the network can charge for it, and what the account holds, in Fee Juice base units. */
  maxFee: bigint;
  feeBalance: bigint;
}

export interface OxidePipeline<Sim, Signed, Proven> {
  simulate(parts: bigint[]): Promise<Sim>;
  /** The enclave's second check; throws EnclaveError when it does not pass. */
  sign(sim: Sim): Promise<Signed>;
  /** Simulates the final transaction, with the enclave's signatures in it. */
  rehearse(signed: Signed): Promise<Rehearsal>;
  prove(signed: Signed, rehearsal: Rehearsal): Promise<{ proven: Proven; txHash: string }>;
  submit(proven: Proven): Promise<void>;
}

/** What the wallet shows while a payment runs. */
export type SendStep = 'simulate' | 'sign' | 'rehearse' | 'prove' | 'submit';

export type SendOutcome =
  | { kind: 'sent'; txHash: string }
  /** A reload found this payment already committed: look it up, do not send again. */
  | { kind: 'already-committed'; txHash: string; state: JournalEntry['state'] };

export class SendError extends Error {
  constructor(message: string, readonly step: 'journal' | 'fee' | SendStep, readonly cause?: unknown) {
    super(message);
    this.name = 'SendError';
  }
}

const validGas = (g: GasLimits | null | undefined): g is GasLimits =>
  !!g && Number.isSafeInteger(g.daGas) && Number.isSafeInteger(g.l2Gas) && g.daGas > 0 && g.l2Gas > 0;

const running = new Set<string>();

export async function runOxideSend<Sim, Signed, Proven>(
  id: string,
  parts: bigint[],
  pipeline: OxidePipeline<Sim, Signed, Proven>,
  journal: JournalStore,
  now: () => number = Date.now,
  onStep: (step: SendStep) => void = () => {},
  /** Kept with the journal entry, for the list the person sees. */
  about: Pick<JournalEntry, 'to' | 'symbol' | 'exit'> = {},
): Promise<SendOutcome> {
  if (running.has(id)) throw new SendError('This payment is already being sent.', 'journal');
  running.add(id);
  try {
    return await run(id, parts, pipeline, journal, now, onStep, about);
  } finally {
    running.delete(id);
  }
}

async function run<Sim, Signed, Proven>(
  id: string,
  parts: bigint[],
  pipeline: OxidePipeline<Sim, Signed, Proven>,
  journal: JournalStore,
  now: () => number,
  onStep: (step: SendStep) => void,
  about: Pick<JournalEntry, 'to' | 'symbol' | 'exit'>,
): Promise<SendOutcome> {
  let existing: JournalEntry | null;
  try {
    existing = await journal.get(id);
  } catch (e) {
    throw new SendError('The record of payments on this device cannot be read. Nothing was sent.', 'journal', e);
  }
  if (isCommitted(existing)) return { kind: 'already-committed', txHash: existing.txHash, state: existing.state };
  if (existing?.state === 'failed') throw new SendError('This payment already failed. Start a new one.', 'journal');
  const base = { ...about, id, parts: parts.map(String) };
  /** Every write before submitting must succeed: a payment that cannot be recorded is not made. */
  const record = async (e: Pick<JournalEntry, 'state'> & Partial<JournalEntry>) => {
    try {
      await journal.put({ ...base, updatedAt: now(), ...e });
    } catch (cause) {
      throw new SendError('This device could not record the payment. Nothing was sent.', 'journal', cause);
    }
  };
  const fail = async (step: SendError['step'], message: string, cause?: unknown): Promise<never> => {
    // The reason the person reads is this failure, even if it cannot be written down.
    await journal.put({ ...base, state: 'failed', error: `${step}: ${message}`, updatedAt: now() }).catch(() => {});
    throw new SendError(/Nothing was sent\.$/.test(message) ? message : `${message} Nothing was sent.`, step, cause);
  };

  let sim: Sim;
  onStep('simulate');
  try {
    sim = await pipeline.simulate(parts);
  } catch (e) {
    return fail('simulate', /balance too low/i.test(String((e as Error)?.message)) ? 'Your Oxide balance does not cover this amount.' : 'The payment could not be simulated.', e);
  }
  await record({ state: 'simulated' });

  let signed: Signed;
  onStep('sign');
  try {
    signed = await pipeline.sign(sim);
  } catch (e) {
    return fail('sign', e instanceof EnclaveError ? e.message : 'The second check by the enclave did not finish.', e);
  }
  await record({ state: 'signed' });

  let rehearsal: Rehearsal;
  onStep('rehearse');
  try {
    rehearsal = await pipeline.rehearse(signed);
  } catch (e) {
    return fail('rehearse', 'The signed payment did not pass its rehearsal.', e);
  }
  if (!validGas(rehearsal?.gas)) return fail('rehearse', 'The rehearsal did not give gas limits.');
  if (rehearsal.maxFee > rehearsal.feeBalance) return fail('fee', 'Not enough Fee Juice for the network fee.');

  let proven: Proven;
  let txHash: string;
  onStep('prove');
  try {
    ({ proven, txHash } = await pipeline.prove(signed, rehearsal));
  } catch (e) {
    return fail('prove', 'The payment could not be proved.', e);
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return fail('prove', 'The proof gave no transaction hash.');
  await record({ state: 'proved', txHash });

  // Written before submitting: from here on, a reload only looks the hash up.
  const committedAt = now();
  await record({ state: 'sending', txHash, committedAt });
  onStep('submit');
  try {
    await pipeline.submit(proven);
  } catch (e) {
    // The node may or may not have it; the entry stays "sending" and is looked up by hash, never resent.
    throw new SendError('The network did not confirm receiving the payment. Check its status before trying again.', 'submit', e);
  }
  // It is sent. If this last note cannot be written, "sending" already protects it.
  await journal.put({ ...base, state: 'sent', txHash, committedAt, updatedAt: now() }).catch(() => {});
  return { kind: 'sent', txHash };
}

/** What the node says about a hash. final: its block is proved on Ethereum. mined: in a block that could still be undone. */
export type Lookup = 'final' | 'mined' | 'pending' | 'unknown';

/**
 * After a reload: what to do with a committed entry, given what the node says about its hash. "failed"
 * is the only answer after which the wallet may offer to pay again.
 */
export async function settleCommitted(
  entry: JournalEntry,
  lookup: (txHash: string) => Promise<Lookup>,
  journal: JournalStore,
  now: () => number = Date.now,
): Promise<'mined' | 'pending' | 'failed'> {
  if (!isCommitted(entry)) throw new SendError('This payment was never sent, so there is nothing to look up.', 'journal');
  if (entry.state === 'mined' && entry.final) return 'mined';
  let seen: Lookup;
  try {
    seen = await lookup(entry.txHash);
  } catch {
    return entry.state === 'mined' ? 'mined' : 'pending';
  }
  if (seen === 'mined' || seen === 'final') {
    if (seen === 'final' || entry.state !== 'mined') await journal.put({ ...entry, state: 'mined', ...(seen === 'final' ? { final: true as const } : {}), updatedAt: entry.state === 'mined' ? entry.updatedAt : now() });
    return 'mined';
  }
  const expired = now() - (entry.committedAt ?? entry.updatedAt) > TX_LIFETIME_MS;
  if (entry.state === 'mined') {
    // Its block was undone before it was proved. The transaction can still be mined again, so it is on its way once more.
    // An old one that this node no longer knows stays as it was: a node that forgets proves nothing.
    if (expired && seen === 'unknown') return 'mined';
    await journal.put({ ...entry, state: 'sent', updatedAt: now() });
    return 'pending';
  }
  if (seen === 'pending' || !expired) return 'pending';
  await journal.put({ ...entry, state: 'failed', error: 'The network did not include this transaction before it expired.', updatedAt: now() });
  return 'failed';
}
