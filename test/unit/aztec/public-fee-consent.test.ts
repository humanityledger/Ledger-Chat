/**
 * A-9 follow-up (6 December 2026): the "Pay the fee from my account" button. When private fees are on
 * and a payment cannot use them, the wallet stops (PrivateFeeUnavailableError). The four payment
 * surfaces then show PublicFeeConsent, and only its button sends the same payment again with the
 * person's confirmation. The confirmation is an argument of that one send (PublicFeeOption), never
 * state the wallet keeps, and a click event can never be mistaken for it. Independent review (A-13):
 * a wallet-wide window let a confirmation outlive a call that failed early and reach another one.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { sendDirectPrivatePayment, type DirectPaymentDeps } from '@/lib/payments/direct-private';
import { PrivateFeeUnavailableError, isPrivateFeeUnavailable } from '@/lib/aztec/private-fees';

const PEER = '0x' + '1a'.repeat(32);
const TOKEN = '0x' + 'cd'.repeat(32);
const HASH = '0x' + 'ef'.repeat(32);
const ACK = { unaudited: true, publicFeePayer: true };
const req = { token: 'USDC' as const, amount: '5', dmPeerInboxId: 'peerinbox', selfInboxId: 'meinbox', ack: ACK };

function deps(o: { verified?: boolean } = {}) {
  const calls: string[] = [];
  const d: DirectPaymentDeps = {
    nodeInfo: async () => { calls.push('nodeInfo'); return { l1ChainId: 1 }; },
    binding: async () => { calls.push('binding'); return { address: PEER, verified: o.verified ?? true }; },
    send: async (_t, _a, _to, opts) => { calls.push(opts?.publicFeePayerConfirmed === true ? 'send+publicFee' : 'send'); return { txHash: HASH }; },
    config: { network: 'mainnet', alphaEnabled: true, agreementCaps: { [TOKEN]: 100n * 10n ** 6n } },
    tokenOf: () => ({ address: TOKEN, decimals: 6 }),
  };
  return { d, calls };
}

describe('direct payment with the public-fee confirmation', () => {
  it('without the confirmation the send carries none', async () => {
    const { d, calls } = deps();
    await sendDirectPrivatePayment(req, d);
    expect(calls).toEqual(['nodeInfo', 'binding', 'send']);
  });

  it('with it, the confirmation travels with this send only, after every check', async () => {
    const { d, calls } = deps();
    await sendDirectPrivatePayment({ ...req, publicFeePayerConfirmed: true }, d);
    expect(calls).toEqual(['nodeInfo', 'binding', 'send+publicFee']);
    // The next payment, without it, carries none: nothing was kept.
    await sendDirectPrivatePayment(req, d);
    expect(calls.slice(-1)).toEqual(['send']);
  });

  it('only a literal true confirms', async () => {
    for (const v of ['true', 1, { type: 'click' }]) {
      const { d, calls } = deps();
      await sendDirectPrivatePayment({ ...req, publicFeePayerConfirmed: v as any }, d);
      expect(calls.slice(-1), String(v)).toEqual(['send']);
    }
  });

  it('a payment refused by a check sends nothing, and the next one carries no confirmation', async () => {
    const refused = deps({ verified: false });
    await expect(sendDirectPrivatePayment({ ...req, publicFeePayerConfirmed: true }, refused.d)).rejects.toThrow();
    expect(refused.calls).not.toContain('send');
    expect(refused.calls).not.toContain('send+publicFee');
    const next = deps();
    await sendDirectPrivatePayment(req, next.d);
    expect(next.calls.slice(-1)).toEqual(['send']);
  });

  it('recognises the stop by its code, across bundles', () => {
    expect(isPrivateFeeUnavailable(new PrivateFeeUnavailableError('x'))).toBe(true);
    expect(isPrivateFeeUnavailable({ code: 'PRIVATE_FEE_UNAVAILABLE' })).toBe(true);
    expect(isPrivateFeeUnavailable({ name: 'PrivateFeeUnavailableError' })).toBe(true);
    for (const other of [new Error('fetch failed'), null, undefined, 'PRIVATE_FEE_UNAVAILABLE', { code: 'OTHER' }]) expect(isPrivateFeeUnavailable(other)).toBe(false);
  });
});

describe('the four payment surfaces', () => {
  const surfaces: Array<[string, string]> = [
    ['components/zk/wallet/WalletSheets.tsx', 'submit'],
    ['components/chat/ZkMoneyModal.tsx', 'send'],
    ['components/zk/ZkInvoiceModal.tsx', 'handlePayInvoice'],
  ];

  it('each shows PublicFeeConsent on the stop, and its button resends with the confirmation', () => {
    for (const [f] of surfaces) {
      const src = fs.readFileSync(f, 'utf8');
      expect(src, f).toContain("import { isPrivateFeeUnavailable } from '@/lib/aztec/private-fees';");
      expect(src, f).toMatch(/import \{ PublicFeeConsent \} from '(\.\/|@\/components\/zk\/wallet\/)PublicFeeConsent';/);
      expect(src, f).toContain('isPrivateFeeUnavailable(');
      expect(src, f).toMatch(/<PublicFeeConsent[\s\S]*?onConfirm=\{\(\) => \{ void \w+\(true\); \}\}/);
    }
    // ShieldFlow (shield and unshield) too.
    const sheets = fs.readFileSync('components/zk/wallet/WalletSheets.tsx', 'utf8');
    expect(sheets.match(/<PublicFeeConsent/g)?.length).toBe(2);
    expect(sheets).toContain('onConfirm={() => { void run(true); }}');
  });

  it('a click event can never count as the confirmation', () => {
    for (const [f, fn] of surfaces) {
      const src = fs.readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(new RegExp(`onClick=\\{${fn}\\}`));
      expect(src, f).toContain('if (publicFeePayerConfirmed !== true) publicFeePayerConfirmed = false; // never an event object');
    }
  });

  it('the wallet sheets pass the confirmation as an argument of the one call', () => {
    const sheets = fs.readFileSync('components/zk/wallet/WalletSheets.tsx', 'utf8');
    expect(sheets).toContain('await wallet.send(token, amount, to, { publicFeePayerConfirmed });');
    expect(sheets).toContain("if (mode === 'shield') await wallet.shield(token, amount, { publicFeePayerConfirmed });");
    expect(sheets).toContain('else await wallet.unshield(token, amount, undefined, { publicFeePayerConfirmed });');
    expect(sheets).toContain('const run = async (publicFeePayerConfirmed: boolean) => {\n    if (publicFeePayerConfirmed !== true) publicFeePayerConfirmed = false; // never an event object');
    for (const f of ['components/zk/wallet/WalletSheets.tsx', 'components/chat/ZkMoneyModal.tsx', 'components/zk/ZkInvoiceModal.tsx', 'lib/payments/direct-private.ts']) {
      expect(fs.readFileSync(f, 'utf8'), f).not.toContain('confirmPublicFeePayerOnce');
    }
  });

  it('editing the stopped payment takes the card away, so a kept acknowledgement never sends another payment', () => {
    const sheets = fs.readFileSync('components/zk/wallet/WalletSheets.tsx', 'utf8');
    expect(sheets).toContain('useEffect(() => { setFeeAsk(false); }, [amount, token, mode]);');
    // SendFlow replaces the whole form with the card, so nothing can be edited while it shows.
    expect(sheets).toMatch(/if \(feeAsk && !run\) \{\n\s*return \(\n\s*<PublicFeeConsent/);
    const money = fs.readFileSync('components/chat/ZkMoneyModal.tsx', 'utf8');
    expect(money).toContain('useEffect(() => { setFeeAsk(null); }, [amount, token, dmPeerInboxId, selfInboxId]);');
  });

  it('the card is announced: focus moves to Cancel, ids are unique per card', () => {
    const card = fs.readFileSync('components/zk/wallet/PublicFeeConsent.tsx', 'utf8');
    expect(card).toContain('useEffect(() => { cancelRef.current?.focus(); }, []);');
    expect(card).toContain('<button ref={cancelRef} type="button" onClick={onCancel}');
    expect(card).toContain('aria-labelledby={`${id}-title`}');
    expect(card).not.toContain('id="public-fee-consent-title"');
  });

  it('the card says nothing was sent and what continuing means, in every language', () => {
    const card = fs.readFileSync('components/zk/wallet/PublicFeeConsent.tsx', 'utf8');
    for (const t of ['Pay the fee from my account', 'Nothing was sent.', 'public fee payer']) expect(card).toContain(t);
    for (const l of ['de', 'es', 'ru', 'zh']) {
      const m = JSON.parse(fs.readFileSync(`lib/i18n/messages/${l}.json`, 'utf8'));
      expect(m['Pay the fee from my account'], l).toBeTruthy();
      expect(m['Private fees could not be used for this payment'], l).toBeTruthy();
      expect(m['Private fees could not be used for this transaction'], l).toBeTruthy();
    }
  });
});
