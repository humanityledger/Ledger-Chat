/**
 * G7 v3 with Aztec's own keys (25 Dec 2026). The other tests make keys with our arithmetic, so none of them saw that
 * Aztec 6 had given the public key another name and that no real contact could have passed the check.
 * Here the account, its address, its keys and the signature come from the SDK that the wallet uses.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ivpkFromPublicKeys, ivskFromSecret } from '@/lib/aztec/ivsk-sdk';
import { G, answerChallenge, mul, popContext } from '@/lib/aztec/ivsk-challenge';
import {
  BINDING_SCHEME_V2, bindingStatement, memoryPeerBindingStore, recordPeerAnnouncement, sdkBindingCrypto, valueBindingContext, verifiedAnnouncementFor, verifiedPeerBinding,
  type BindingCrypto,
} from '@/lib/aztec/peer-binding';
import { viewingTalk } from '@/lib/payments/viewing-talk';

const NET = 'aztec:1:679261766';
let crypto: BindingCrypto; let sdk: { Fr: any; Fq: any; Schnorr: any; SchnorrSignature: any; deriveKeys: any };
beforeAll(async () => {
  const [bn, schnorr, keys] = (await Promise.all([import('@aztec-labs/foundation/curves/bn254'), import('@aztec-labs/foundation/crypto/schnorr'), import('@aztec-labs/aztec.js/keys')])) as any[];
  sdk = { Fr: bn.Fr, Fq: bn.Fq, Schnorr: schnorr.Schnorr, SchnorrSignature: schnorr.SchnorrSignature, deriveKeys: keys.deriveKeys };
  crypto = await sdkBindingCrypto();
}, 60_000);
afterEach(() => vi.unstubAllEnvs());

/** An account as PrivateWallet makes it, and its announcement for `peer` (aztecAddressProof). `keysOf`: whose public keys it shows. */
async function account(inbox: string, peer: string, keysOf?: any) {
  const secret = sdk.Fr.random(); const signing = sdk.Fq.random(); const salt = sdk.Fr.random().toString();
  const pk = await new sdk.Schnorr().computePublicKey(signing);
  const signingPublicKey = { x: pk.x.toString(), y: pk.y.toString() };
  const publicKeys: string = (await sdk.deriveKeys(keysOf ?? secret)).publicKeys.toString();
  const address = (await crypto.accountAddress({ signingPublicKey, salt, publicKeys })).toLowerCase();
  const message = sdk.Fr.fromHexString(await crypto.messageField(bindingStatement(address, inbox, peer, NET)));
  const signature = (await new sdk.Schnorr().constructSignature(message, signing)).toString();
  return { secret, address, publicKeys, said: verifiedAnnouncementFor(address, { scheme: BINDING_SCHEME_V2, network: NET, signingPublicKey, salt, publicKeys, signerInboxId: inbox, recipientInboxId: peer, signature }) };
}

describe('G7 v3 with the keys of Aztec', () => {
  it('the public key inside an announcement is the one of the secret that the wallet keeps', async () => {
    const a = await account('bob', 'ana');
    expect(await ivpkFromPublicKeys(a.publicKeys)).toEqual(mul(await ivskFromSecret(a.secret), G));
  }, 60_000);

  for (const honest of [true, false]) {
    it(honest ? 'a real account shows it and the payment opens' : 'an account built with the public keys of somebody else passes v2 and stays closed', async () => {
      vi.stubEnv('NEXT_PUBLIC_G7_IVSK_POP', 'on');
      const bob = await account('bob', 'ana', honest ? undefined : sdk.Fr.random());
      const ivsk = await ivskFromSecret(bob.secret);
      const store = memoryPeerBindingStore(); const net = valueBindingContext(NET, 'mainnet');
      expect(await recordPeerAnnouncement(store, { senderInboxId: 'bob', peerInboxId: 'bob', body: bob.said, selfInboxId: 'ana' }, crypto, net)).toMatchObject({ status: 'pinned', verified: true });
      const log: { senderInboxId: string; content: string }[] = [];
      const client = (me: string) => ({ inboxId: me, conversations: { getDmByInboxId: async () => ({ id: 'dm', send: async (content: string) => { log.push({ senderInboxId: me, content }); } }) } });
      const device = (address: string) => viewingTalk({
        store, crypto: async () => crypto, ivpk: ivpkFromPublicKeys, changed: () => {}, now: () => Date.now(),
        wallet: async () => ({ address: () => address, net: () => net, watch: () => () => {}, answer: (ch, a, b) => answerChallenge(ch, ivsk, popContext(address, a, b, NET)) }),
      });
      const ana = device('0x' + '1'.repeat(64));
      expect(await ana.ask(client('ana'), 'bob', true)).toBe('asked');
      expect(await device(bob.address).heard(client('bob'), 'ana', log[0].content)).toBe('answered');
      expect(await ana.heard(client('ana'), 'bob', log[1].content)).toBe(honest ? 'shown' : 'refused');
      expect(await verifiedPeerBinding(store, 'bob', 'ana', crypto, net)).toMatchObject({ address: bob.address, verified: honest, viewing: honest });
    }, 60_000);
  }
});
