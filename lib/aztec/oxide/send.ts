/**
 * lib/aztec/oxide/send.ts — one Oxide payment: simulate → second check by the enclave → prove → send,
 * with the journal (lib/aztec/oxide/journal.ts) written at every step (prompt F2.2).
 *
 * The Aztec and Oxide specifics (simulating with Oxide's seed capsule, collecting offchain effects,
 * building the TokenOperation, proving `[transfer, publish_da]`) are behind `OxidePipeline`, which the
 * wallet implements once the OxideToken artifact is in the build. This file holds the rules that must
 * not depend on that:
 *   - gas comes from the simulation, explicitly; no simulation gas, no payment;
 *   - nothing is proved before the enclave's signature has been checked (lib/aztec/oxide/enclave.ts);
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

export interface OxidePipeline<Sim, Signed, Proven> {
  simulate(parts: bigint[]): Promise<{ sim: Sim; gas: GasLimits | null }>;
  /** The enclave's second check; throws EnclaveError when it does not pass. */
  sign(sim: Sim): Promise<Signed>;
  prove(signed: Signed, gas: GasLimits): Promise<{ proven: Proven; txHash: string }>;
  submit(proven: Proven): Promise<void>;
}

export type SendOutcome =
  | { kind: 'sent'; txHash: string }
  /** A reload found this payment already committed: look it up, do not send again. */
  | { kind: 'already-committed'; txHash: string; state: JournalEntry['state'] };

export class SendError extends Error {
  constructor(message: string, readonly step: 'journal' | 'simulate' | 'gas' | 'sign' | 'prove' | 'submit', readonly cause?: unknown) {
    super(message);
    this.name = 'SendError';
  }
}

const validGas = (g: GasLimits | null): g is GasLimits =>
  !!g && Number.isSafeInteger(g.daGas) && Number.isSafeInteger(g.l2Gas) && g.daGas > 0 && g.l2Gas > 0;

const running = new Set<string>();

export async function runOxideSend<Sim, Signed, Proven>(
  id: string,
  parts: bigint[],
  pipeline: OxidePipeline<Sim, Signed, Proven>,
  journal: JournalStore,
  now: () => number = Date.now,
): Promise<SendOutcome> {
  if (running.has(id)) throw new SendError('This payment is already being sent.', 'journal');
  running.add(id);
  try {
    return await run(id, parts, pipeline, journal, now);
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
): Promise<SendOutcome> {
  let existing: JournalEntry | null;
  try {
    existing = await journal.get(id);
  } catch (e) {
    throw new SendError('The record of payments on this device cannot be read. Nothing was sent.', 'journal', e);
  }
  if (isCommitted(existing)) return { kind: 'already-committed', txHash: existing.txHash, state: existing.state };
  if (existing?.state === 'failed') throw new SendError('This payment already failed. Start a new one.', 'journal');
  const base = { id, parts: parts.map(String) };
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
  let gas: GasLimits | null;
  try {
    ({ sim, gas } = await pipeline.simulate(parts));
  } catch (e) {
    return fail('simulate', 'The payment could not be simulated.', e);
  }
  if (!validGas(gas)) return fail('gas', 'The simulation did not give gas limits.');
  await record({ state: 'simulated' });

  let signed: Signed;
  try {
    signed = await pipeline.sign(sim);
  } catch (e) {
    return fail('sign', e instanceof EnclaveError ? e.message : 'The second check by the enclave did not finish.', e);
  }
  await record({ state: 'signed' });

  let proven: Proven;
  let txHash: string;
  try {
    ({ proven, txHash } = await pipeline.prove(signed, gas));
  } catch (e) {
    return fail('prove', 'The payment could not be proved.', e);
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return fail('prove', 'The proof gave no transaction hash.');
  await record({ state: 'proved', txHash });

  // Written before submitting: from here on, a reload only looks the hash up.
  const committedAt = now();
  await record({ state: 'sending', txHash, committedAt });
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

/**
 * After a reload: what to do with a committed entry, given what the node says about its hash. "failed"
 * is the only answer after which the wallet may offer to pay again.
 */
export async function settleCommitted(
  entry: JournalEntry,
  lookup: (txHash: string) => Promise<'mined' | 'pending' | 'unknown'>,
  journal: JournalStore,
  now: () => number = Date.now,
): Promise<'mined' | 'pending' | 'failed'> {
  if (!isCommitted(entry)) throw new SendError('This payment was never sent, so there is nothing to look up.', 'journal');
  if (entry.state === 'mined') return 'mined';
  let seen: 'mined' | 'pending' | 'unknown';
  try {
    seen = await lookup(entry.txHash);
  } catch {
    return 'pending';
  }
  if (seen === 'mined') {
    await journal.put({ ...entry, state: 'mined', updatedAt: now() });
    return 'mined';
  }
  if (seen === 'pending' || now() - (entry.committedAt ?? entry.updatedAt) <= TX_LIFETIME_MS) return 'pending';
  await journal.put({ ...entry, state: 'failed', error: 'The network did not include this transaction before it expired.', updatedAt: now() });
  return 'failed';
}
