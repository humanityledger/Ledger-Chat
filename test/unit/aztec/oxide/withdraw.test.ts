/**
 * Withdrawals from Oxide to Ethereum (lib/aztec/oxide/withdraw.ts), offline. The first step on Aztec is in pipeline.test.ts;
 * the last step's evidence, against the real chains and a live enclave, in test/live/oxide-enclave.live.test.ts.
 */
import { describe, expect, it, vi } from 'vitest';
import { secp256k1 } from '@noble/curves/secp256k1';
import { AztecAddress } from '@aztec-labs/aztec.js/addresses';
import { Fr } from '@aztec-labs/aztec.js/fields';
import { TxHash } from '@aztec-labs/aztec.js/tx';
import { Buffer32 } from '@aztec-labs/foundation/buffer';
import { Signature } from '@aztec-labs/foundation/eth-signature';
import { EthAddress } from '@aztec-labs/foundation/eth-address';
import { jsonStringify } from '@aztec-labs/foundation/json-rpc';
import { decodeFunctionData, encodeFunctionData } from 'viem';
import { hexToBytes } from '@/lib/aztec/oxide/bytes';
import { oxidePins } from '@/lib/aztec/oxide/pins';
import { portalDomain } from '@/lib/aztec/oxide/pipeline';
import { loadOxideTokenArtifact } from '@/lib/aztec/oxide/token';
import { EXIT_ABI, EXIT_MESSAGES, checkExitAnswer, exitArgs, exitDigest, exitOrder, exitPayload, findExits, finishExit, recoveryEvent, type FinishContext, type OxideExit } from '@/lib/aztec/oxide/withdraw';
import { getUserPayloadHash, getWithdrawContentHash } from '@/vendor/oxide/oxide-lib/content_hash';
import { computeWithdrawMessageHash, computeWithdrawalId } from '@/vendor/oxide/oxide-lib/hash';
import { chunkRecoveryData } from '@/vendor/oxide/oxide-lib/withdrawal_recovery_data';
import { TEE_WITHDRAWAL_MESSAGE_HASHES_DA_TAG } from '@/vendor/oxide/oxide-lib-tee/oxide_constants.gen';
import { enclaveDouble } from './double';

vi.mock('@/vendor/oxide/oxide-lib/da_extractors', async (original) => ({ ...(await original<object>()), extractWithdrawalMessageHashes: async (effect: any) => effect.attested }));

const pins = oxidePins()!;
const asset = pins.assets[0];
const recipient = `0x${'ab'.repeat(20)}` as const;
const hex32 = (b: string) => `0x${b.repeat(32)}` as const;
const me = AztecAddress.fromFieldUnsafe(new Fr(101n));
const signer = `0x${'cc'.repeat(20)}` as const;

async function sample(amount = 3n * 10n ** 17n) {
  const order = await exitOrder(asset, recipient);
  const finalizationData = { executor: order.executor, amount, proverTip: 0n, randomness: new Fr(9n), withdrawalSignature: { sLo: new Fr(1n), sHi: new Fr(2n), rLo: new Fr(3n), rHi: new Fr(4n) }, userPayload: order.userPayload };
  const txHash = TxHash.fromString(hex32('0b'));
  const messageHash = computeWithdrawMessageHash(await portalDomain(asset, pins), { executor: order.executor, userPayloadHash: getUserPayloadHash(order.userPayload), amount, proverTip: 0n, randomness: new Fr(9n) });
  const id = computeWithdrawalId(txHash, messageHash).toString() as `0x${string}`;
  return { finalizationData, txHash, messageHash, id };
}

describe('what is signed and paid', () => {
  it('the hashes are the ones that Oxide pins in its own TypeScript and Noir tests', () => {
    const payload = Buffer.from('00000000000000000000000011223344556677889900aabbccddeeff0011223300000000000000000000000000000000000000000000000000000000047d411b', 'hex');
    expect(getUserPayloadHash(payload).toString()).toBe('0x00ce6a41ff263e87fd9e2bb589e3708df5b40098af39741e2a6f92cedc4610b6');
    const content = getWithdrawContentHash(EthAddress.fromString('0x11223344556677889900aabbccddeeff00112233'), getUserPayloadHash(Buffer.from('deadbeef', 'hex')), 1234567890n, 75317531n, Fr.fromHexString('0x2222333344445555666677778888999900001111aaaabbbbccccddddeeeeffff'));
    expect(content.toString()).toBe('0x0040e5e411ba5f4a9730607ebac66817a44df07a56cfc8df8a42d497e9bb5e9b');
    expect(TEE_WITHDRAWAL_MESSAGE_HASHES_DA_TAG).toBeTruthy();
  });
  it('the payload names the recipient and no tip, and refuses an address that could not use the money', async () => {
    expect(exitPayload(recipient)).toBe(`0x${'ab'.repeat(20).padStart(64, '0')}${'0'.repeat(64)}`);
    for (const bad of ['', '0x12', `0x${'0'.repeat(40)}`, asset.l1Portal, asset.withdrawalExecutor, asset.underlying, me.toString()]) await expect(exitOrder(asset, bad), bad).rejects.toThrow(EXIT_MESSAGES.recipient);
  });
  it('the event that carries the recovery data is the one in the token', async () => {
    const e = await recoveryEvent(await loadOxideTokenArtifact());
    expect(e.eventSelector.toString()).toBe('0x3507f4a5');
    expect(e.fieldNames).toEqual(['fields']);
  }, 60_000);
});

describe('finding withdrawals again', () => {
  const setup = async (o: { paid?: boolean; status?: string; attested?: boolean; amount?: bigint } = {}) => {
    const s = await sample(o.amount);
    const events = chunkRecoveryData({ finalizationData: s.finalizationData, memo: Buffer.alloc(0) }).map((fields) => ({ event: { fields: fields.map((f) => f.toBigInt()) }, metadata: { txHash: s.txHash } }));
    const ctx: any = {
      asset, pins, me, contract: { artifact: await loadOxideTokenArtifact() },
      wallet: { getPrivateEvents: async () => events },
      node: { getTxEffect: async () => ({ data: { attested: o.attested === false ? [] : [s.messageHash], l2ToL1Msgs: [s.messageHash] } }), getTxReceipt: async () => ({ status: o.status ?? 'checkpointed' }) },
      l1: { readContract: async (a: any) => { expect([a.functionName, a.args]).toEqual(['$isWithdrawalSpent', [s.id]]); return o.paid ?? false; } },
    };
    return { ...(await findExits(ctx)), s };
  };
  it('from the chain alone: who is paid, how much, and how far it is', async () => {
    const { exits, incomplete, s } = await setup();
    expect(incomplete).toBe(false);
    expect(exits).toMatchObject([{ id: s.id, txHash: hex32('0b'), amount: 3n * 10n ** 17n, recipient, state: 'waiting' }]);
    for (const status of ['proven', 'finalized']) expect((await setup({ status })).exits[0].state).toBe('ready');
    for (const status of ['proposed', 'pending', 'dropped']) expect((await setup({ status })).exits[0].state).toBe('waiting');
    expect((await setup({ status: 'proven', paid: true })).exits[0].state).toBe('paid');
  }, 60_000);
  it('recovery data that the transaction did not attest is not shown as a withdrawal, and it says so', async () => {
    const { exits, incomplete } = await setup({ attested: false });
    expect([exits, incomplete]).toEqual([[], true]);
  }, 60_000);
});

describe('the last step', () => {
  const evidence = { requestJson: '{"method":"signWithdrawalFinalization","params":{},"link":{}}', archiveRoot: hex32('0a'), checkpointNumber: 5n, epochNumber: 6n, numCheckpointsInEpoch: 7n, leafIndex: 8n, path: [hex32('0c')] };
  /** The enclave's answer in the form its own classes give. */
  const answer = (sk: Uint8Array, digest: `0x${string}`, id: string) => {
    const x = secp256k1.sign(hexToBytes(digest.slice(2)), sk, { prehash: false, lowS: true });
    const b = Buffer.from(x.toBytes('compact'));
    return JSON.parse(jsonStringify({ withdrawalId: Buffer32.fromString(id as any), finalDigest: Buffer32.fromString(digest), signature: new Signature(Buffer32.fromBuffer(b.subarray(0, 32)), Buffer32.fromBuffer(b.subarray(32)), 27 + x.recovery!) }));
  };
  async function setup(o: { status?: string; paid?: boolean[]; result?: (r: any) => any; simulate?: () => void; write?: () => any; eth?: bigint; chainId?: number; receipt?: any } = {}) {
    const d = enclaveDouble();
    const s = await sample();
    const digest = exitDigest({ teeRegistry: pins.teeRegistry, archiveRoot: evidence.archiveRoot, id: s.id, messageHash: s.messageHash.toString() as `0x${string}` });
    const paid = [...(o.paid ?? [false, false, true])];
    const steps: string[] = [];
    const sent: any[] = [];
    const exit: OxideExit = { id: s.id, txHash: hex32('0b'), amount: s.finalizationData.amount, recipient, state: 'ready', found: { ...s, messageIndexInTx: 0 } };
    const ctx: FinishContext = {
      asset, pins, node: { getTxReceipt: async () => ({ status: o.status ?? 'proven' }) },
      l1: {
        readContract: async () => (paid.length > 1 ? paid.shift()! : paid[0]),
        simulateContract: async () => { o.simulate?.(); return { result: undefined }; },
        estimateContractGas: async () => 100_000n, getBalance: async () => o.eth ?? 10n ** 18n, estimateFeesPerGas: async () => ({ maxFeePerGas: 10n ** 9n }),
        waitForTransactionReceipt: async () => o.receipt ?? { status: 'success', transactionHash: hex32('ee') },
      } as any,
      wallet: { account: signer, chainId: o.chainId ?? 1, writeContract: async (a) => { sent.push(a); return o.write ? o.write() : hex32('ee'); } },
      fleet: { getAttestation: async () => { throw new Error('unused'); }, call: async (_t, wire) => d.respond(wire, () => ({ ok: true, result: (o.result ?? ((r: any) => r))(answer(d.signSk, digest, s.id)) })) },
      connect: async () => d.pinned, evidence: async () => evidence as any, onStep: (x) => steps.push(x),
    };
    return { run: () => finishExit(ctx, exit), sent, steps, exit, digest, d };
  }
  it('gives the portal the message of the first step and the enclave\'s signature', async () => {
    const s = await setup();
    expect(await s.run()).toBe(hex32('ee'));
    expect(s.steps).toEqual(['prepare', 'sign', 'confirm', 'paying']);
    const { address, functionName, args, gas } = s.sent[0];
    expect([address, functionName, gas]).toEqual([asset.l1Portal, 'withdraw', 130_000n]);
    const back: any = decodeFunctionData({ abi: EXIT_ABI, data: encodeFunctionData({ abi: EXIT_ABI, functionName: 'withdraw', args }) }).args![0];
    expect(back.content).toMatchObject({ amount: 3n * 10n ** 17n, proverTip: 0n, randomness: 9n, userPayloadHash: getUserPayloadHash(s.exit.found.finalizationData.userPayload).toString() });
    expect(back.content.executor.toLowerCase()).toBe(asset.withdrawalExecutor.toLowerCase());
    expect([back.userPayload, back.relayerPayload, back.withdrawalId]).toEqual([exitPayload(recipient), signer, s.exit.id]);
    expect([back.epochNumber, back.numCheckpointsInEpoch, back.leafIndex, back.checkpointNumber]).toEqual([6n, 7n, 8n, 5n]);
    expect(exitArgs(s.exit, evidence as any, '0x', signer).content.amount).toBe(s.exit.amount);
  });
  it('an answer about another withdrawal, by another key, or changed, never reaches Ethereum', async () => {
    const other = enclaveDouble();
    const cases: ((r: any) => any)[] = [
      (r) => ({ ...r, withdrawalId: hex32('01') }), (r) => ({ ...r, finalDigest: hex32('01') }), (r) => ({ ...r, signature: undefined }), () => null,
      (r) => ({ ...r, signature: `${r.signature.slice(0, -2)}${r.signature.endsWith('1b') ? '1c' : '1b'}` }), (r) => ({ ...r, signature: `${r.signature.slice(0, -2)}00` }),
      (r) => answer(other.signSk, r.finalDigest, r.withdrawalId),
    ];
    for (const result of cases) {
      const s = await setup({ result });
      await expect(s.run()).rejects.toThrow(EXIT_MESSAGES.enclave);
      expect(s.sent).toEqual([]);
    }
    const s = await setup();
    await expect(checkExitAnswer(answer(s.d.signSk, s.digest, s.exit.id), { id: s.exit.id, digest: s.digest }, s.d.pinned)).resolves.toMatch(/^0x[0-9a-f]{130}$/i);
  });
  it('stops, and says that the money is waiting, whenever Ethereum would not pay', async () => {
    const stops: [Parameters<typeof setup>[0], keyof typeof EXIT_MESSAGES, number][] = [
      [{ chainId: 10 }, 'chain', 0], [{ paid: [true] }, 'paid', 0], [{ status: 'checkpointed', paid: [false] }, 'waiting', 0],
      [{ simulate: () => { throw new Error('revert'); }, paid: [false] }, 'simulate', 0], [{ simulate: () => { throw new Error('revert'); }, paid: [false, false, true] }, 'paid', 0],
      [{ eth: 1n }, 'eth', 0], [{ write: () => { throw Object.assign(new Error('no'), { code: 4001 }); } }, 'rejected', 1], [{ write: () => { throw new Error('connection closed'); } }, 'unsure', 1],
      [{ receipt: { status: 'reverted' }, paid: [false] }, 'reverted', 1],
    ];
    for (const [o, reason, sends] of stops) {
      const s = await setup(o);
      await expect(s.run(), reason).rejects.toThrow(EXIT_MESSAGES[reason]);
      expect(s.sent.length, reason).toBe(sends);
    }
  });
  it('a second tap while it runs is refused', async () => {
    const s = await setup();
    const first = s.run();
    await expect(s.run()).rejects.toThrow(EXIT_MESSAGES.running);
    await first;
  });
});
