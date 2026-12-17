/**
 * Private payments and requests no longer stop at "has not shared an Aztec address" (2 Dec 2026):
 * the payer can ask, the other person shares with one tap, and a request carries the requester's.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { buildAddressRequest, parseAddressRequest } from '@/lib/payments/address-request';
import { payBlocker, saysBlocker } from '@/lib/payments/address-share';
import { agreementMessageKind, agreementPreview } from '@/lib/aztec/agreement-message';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

describe('address request message', () => {
  it('round-trips, is an agreement-kind message (sent as built, previewed in words)', () => {
    const m = buildAddressRequest('abcdef1234567890');
    expect(m).toBe('{"type":"hl.address_request","version":1,"id":"abcdef1234567890"}');
    expect(parseAddressRequest(m)).toEqual({ id: 'abcdef1234567890' });
    expect(agreementMessageKind(m)).toBe('address_request');
    expect(agreementPreview('address_request')).toBe('Asked for your Aztec address');
    expect(parseAddressRequest('{"type":"hl.address_request","version":1,"id":"x"}')).toBeNull();
    expect(parseAddressRequest('hello')).toBeNull();
    expect(parseAddressRequest(buildAddressRequest())).not.toBeNull();
  });
});

describe('payBlocker: a disabled Send button always says why', () => {
  const base = { who: 'Ana', payee: { address: '0x1', verified: true }, amount: '5', fingerprintConfirmed: true, ackNeeded: true, acked: true };
  it('in the order a person meets them', () => {
    expect(payBlocker({ ...base, payee: null })?.kind).toBe('checking');
    expect(payBlocker({ ...base, payee: { verified: false } })).toMatchObject({ kind: 'noAddress', action: 'ask', vars: { who: 'Ana' } });
    expect(payBlocker({ ...base, payee: { address: '0x1', verified: false } })).toMatchObject({ kind: 'unverified', action: 'ask' });
    expect(payBlocker({ ...base, otherProblem: 'paused' })).toMatchObject({ kind: 'other', text: 'paused' });
    expect(payBlocker({ ...base, amount: ' ' })).toMatchObject({ kind: 'amount', text: 'Enter an amount.' });
    expect(payBlocker({ ...base, amountProblem: 'low' })).toMatchObject({ kind: 'amount', text: 'low' });
    expect(payBlocker({ ...base, fingerprintConfirmed: false })?.kind).toBe('fingerprint');
    expect(payBlocker({ ...base, acked: false })?.kind).toBe('ack');
    expect(payBlocker({ ...base, acked: false, ackNeeded: false })).toBeNull();
    expect(payBlocker(base)).toBeNull();
  });
  it('the form says in its own line only what has no box of its own', () => {
    expect(saysBlocker(payBlocker({ ...base, fingerprintConfirmed: false }))).toBe(true);
    expect(saysBlocker(payBlocker({ ...base, amount: '' }))).toBe(true);
    expect(saysBlocker(payBlocker({ ...base, amountProblem: 'low' }))).toBe(false);
    expect(saysBlocker(payBlocker({ ...base, payee: { verified: false } }))).toBe(false);
  });
});

describe('wiring', () => {
  it('private payment: tokens follow the beta answer, the payer can ask for the address, the form re-reads it', () => {
    const z = read('components/chat/ZkMoneyModal.tsx');
    expect(z).toMatch(/const \{ tokens, checking \} = usePrivateTokens\(\);/);
    expect(z).not.toMatch(/hasPrivateTokens\(\)|AZTEC_WALLET_CONFIG\.tokens\.(map|find)/);
    expect(z).toMatch(/data-testid="ask-address"/);
    expect(z).toMatch(/window\.addEventListener\(PEER_BINDING_EVENT, on\)/);
    // Every safety check stays: G7 verified payee, fingerprint, the Alpha acknowledgement.
    // A-9: one rule for the button and for the resend after the public-fee card (blockedFor).
    expect(z).toMatch(/!payee\?\.address \|\| !payee\.verified \|\| !fingerprint \|\| !confirmedFingerprint \|\| \(ALPHA && !acked\(a\)\)/);
    expect(z).toContain('const blocked = blockedFor(ack);');
  });
  it('request: cUSDC first, the requester shares their address before the request', () => {
    const r = read('components/chat/PaymentRequestComposer.tsx');
    expect(r).toMatch(/tokens\.find\(\(t\) => t\.key === 'CUSDC'\)/);
    expect(r).toMatch(/const ann = await addressAnnouncement\(getPrivateWallet\(\), selfInboxId, dmPeerInboxId\);[\s\S]*const sent = await onSend\(buildPaymentRequest/);
  });
  it('agreements: the token list follows the beta answer, and cUSDC goes into a contract only with an audit or the agreements-cusdc internal release', () => {
    const a = read('components/chat/AgreementComposer.tsx');
    expect(a).toMatch(/const AGREEMENT_TOKENS = useMemo\(\(\) => agreementTokens\(tokens\), \[tokens\]\);/);
    expect(a).toMatch(/!ALPHA \|\| !!\(mainnetRecord as \{ audit\?: unknown \}\)\.audit \|\| hasInternalRelease\(mainnetRecord, 'agreements-cusdc'\) \|\| !PLANNED_TOKENS\.some/);
  });
  it('the chat shares the address from the card, loading the Aztec code only then', () => {
    const c = read('components/terminal/LedgerChatV2.tsx');
    expect(c).toMatch(/window\.addEventListener\(SHARE_ADDRESS_EVENT, h\)/);
    expect(c).toMatch(/await Promise\.all\(\[import\('@\/lib\/aztec\/wallet\/client'\), import\('@\/lib\/payments\/address-share'\)\]\)/);
    expect(c).not.toMatch(/^import .*@\/lib\/aztec\/wallet\/client'/m);
    expect(c).toMatch(/onAskAddress=\{\(\) => executeSend\(buildAddressRequest\(\)\)\}/);
    expect(read('components/chat/AgreementCard.tsx')).toMatch(/if \(kind === 'address_request'\) return <AddressRequestCard isMe=\{isMe\} \/>;/);
  });
});
