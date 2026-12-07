/**
 * lib/aztec/oxide/zero-payment.ts — a payment of zero with the real services, for tests only: in Node
 * (test/live/oxide-enclave.live.test.ts) and in a browser (components/chat/e2e/OxideHarness.tsx).
 *
 * Two throwaway accounts, never deployed and never funded. One "pays" the other an amount of zero, which
 * Oxide's token allows: the wallet's own pipeline simulates it on Aztec, a live enclave signs its two notes,
 * the signed transaction is rehearsed and proved, and the node is asked whether the proved transaction is
 * valid (fee aside). It is never sent: there is no call to submit here. `zeroExit` does the same with a withdrawal of zero.
 */
import type { PublicClient } from 'viem';
import { deriveAccountKeys } from '../wallet/keys';
import { bytesToHex } from './bytes';
import { viemChainReads } from './chain';
import { connectEnclave } from './enclave';
import { httpFleet } from './fleet';
import { createOxidePipeline, type PipelineContext } from './pipeline';
import type { OxidePins } from './pins';
import { oxideBalance, registerOxideToken } from './token';
import { exitOrder } from './withdraw';

export interface ZeroPaymentReport {
  ms: Record<string, number>;
  nodeVersion?: string;
  balance?: string;
  anchorBlock?: number;
  notes?: number;
  tee?: string;
  /** Signatures checked on this device against the registered key and our own digests. */
  signaturesVerified?: number;
  gas?: { daGas: number; l2Gas: number };
  maxFee?: string;
  txHash?: string;
  proved?: boolean;
  nodeVerdict?: { result: string; reason?: unknown };
  submitted: false;
}

export async function zeroPayment(
  o: { wallet: any; node: any; l1: Pick<PublicClient, 'readContract'>; pins: OxidePins },
  onProgress: (r: ZeroPaymentReport) => void = () => {},
): Promise<{ report: ZeroPaymentReport; ctx: PipelineContext }> {
  const { wallet, node, l1, pins } = o;
  const asset = pins.assets[0];
  const report: ZeroPaymentReport = { ms: {}, submitted: false };
  const timed = async <T>(step: string, f: () => Promise<T>): Promise<T> => {
    const t = Date.now();
    const r = await f();
    report.ms[step] = Date.now() - t;
    onProgress(report);
    return r;
  };
  const [{ Fr, Fq }, { deriveKeys }] = await Promise.all([import('@aztec-labs/aztec.js/fields'), import('@aztec-labs/aztec.js/keys')]);

  const info: any = await node.getNodeInfo();
  if (Number(info.rollupVersion) !== pins.rollupVersion) throw new Error('This node is on another Aztec network.');
  report.nodeVersion = info.nodeVersion;

  // Each account's keys come from a signature, as in the private wallet; here it is random and thrown away.
  const account = async () => {
    const signature = `0x${bytesToHex(crypto.getRandomValues(new Uint8Array(65)))}`;
    const k = await deriveAccountKeys(signature, Fr.MODULUS, Fq.MODULUS);
    return { secret: new Fr(k.secret), manager: (await wallet.createSchnorrInitializerlessAccount(new Fr(k.secret), new Fr(k.salt), new Fq(k.signingKey))) as any };
  };
  const { secret, manager: payer } = await timed('accounts', account);
  const { manager: payee } = await account();
  const contract = await timed('token', () => registerOxideToken(wallet, node, asset, pins));
  report.balance = (await timed('balance', () => oxideBalance(contract, payer.address))).toString();

  const fleet = httpFleet(pins.enclaveUrl);
  const ctx: PipelineContext = {
    wallet, node, me: payer.address, contract, asset, pins, fleet,
    keys: { completeAddress: await payer.getCompleteAddress(), masterNullifierHidingKey: (await deriveKeys(secret)).masterNullifierHidingSecretKey },
    connect: () => connectEnclave({ pins, fleet, chain: viemChainReads(l1) }),
    feeBalance: async () => 0n,
  };
  const p = createOxidePipeline(ctx, payee.address);

  const sim = await timed('simulate', () => p.simulate([0n]));
  report.notes = sim.commitments.siloedNoteHashes.length;
  report.anchorBlock = Number(sim.anchor.globalVariables.blockNumber);
  const signed = await timed('sign', () => p.sign(sim));
  report.tee = signed.enclave.tee;
  report.signaturesVerified = signed.answer.signatures.length;
  const rehearsal = await timed('rehearse', () => p.rehearse(signed));
  report.gas = rehearsal.gas;
  report.maxFee = rehearsal.maxFee.toString();
  const { proven, txHash } = await timed('prove', () => p.prove(signed, rehearsal));
  report.proved = true;
  report.txHash = txHash;
  const verdict: any = await timed('validate', () => node.isValidTx((proven as any).tx, { isSimulation: false, skipFeeEnforcement: true }));
  report.nodeVerdict = { result: verdict.result, ...(verdict.reason ? { reason: verdict.reason } : {}) };
  onProgress(report);
  return { report, ctx };
}

export interface ZeroExitReport {
  ms: number;
  /** Signatures over the change note and over the message to Ethereum, checked against our own digests. */
  signatures: [notes: number, withdrawals: number];
  messages: number;
  privateLogs: number;
  txHash: string;
  nodeVerdict: string;
  submitted: false;
}

/** A withdrawal of zero for an address nobody has, up to the node's verdict. Ethereum would never pay it: zero is below the fee. */
export async function zeroExit(ctx: PipelineContext): Promise<ZeroExitReport> {
  const from = Date.now();
  const recipient = `0x${bytesToHex(crypto.getRandomValues(new Uint8Array(20)))}`;
  const p = createOxidePipeline(ctx, ctx.me, await exitOrder(ctx.asset, recipient));
  const signed = await p.sign(await p.simulate([0n]));
  const { proven, txHash } = await p.prove(signed, await p.rehearse(signed));
  const tx = (proven as any).tx;
  const verdict: any = await ctx.node.isValidTx(tx, { isSimulation: false, skipFeeEnforcement: true });
  const data = tx.data.getNonEmptyL2ToL1Msgs?.() ?? [];
  return {
    ms: Date.now() - from,
    signatures: [signed.answer.signatures.length, signed.answer.withdrawalSignatures.length],
    messages: data.length,
    privateLogs: tx.data.getNonEmptyPrivateLogs?.().length ?? 0,
    txHash,
    nodeVerdict: verdict.result + (verdict.reason ? `: ${JSON.stringify(verdict.reason)}` : ''),
    submitted: false,
  };
}
