/**
 * 6 Dec 2026: two people, one phone. Person A signs out; person B scans their own document and opens
 * their own account on the same phone. Every passkey of the site used to be offered for every
 * signature, all named "Ledger Chat", so B's chat start-up (XMTP), private wallet and device approvals
 * offered A's passkey first; choosing it failed with "That passkey belongs to a different Ledger Chat
 * account" and B's chat never opened.
 *  1. The passkey that opens an account is remembered on the device, by account (ids only).
 *  2. Signatures for an account ask for that account's passkey alone (allowCredentials).
 *  3. A remembered passkey that no longer answers is forgotten, so the next tap offers the full list.
 *  4. New passkeys are named after the person ("Ledger Chat · Ana G."), so the phone's list tells them apart.
 *  5. A local wallet left on the phone by someone else never becomes the account of the passkey session.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  accountFromPrf, forgetPasskeyCredentials, passkeyCredentialsFor, passkeyLabelFor, rememberPasskeyCredential,
  unlockPasskeyAccountWithId, unlockPasskeyFor,
} from '@/lib/g8/passkeyAccount';
import { pendingShortName, setPendingIdentity } from '@/lib/personhood/identity-local';

class Mem { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } }
const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40);
const credA = 'credA_aaaaaaaaaaaaaaaa', credB = 'credB_bbbbbbbbbbbbbbbb';
const prfA = new Uint8Array(32).fill(7), prfB = new Uint8Array(32).fill(8);

/** A WebAuthn stand-in: answers with the given passkey and records what was asked. */
function fakeApi(prf: Uint8Array, rawId: Uint8Array) {
  const asked: any[] = [];
  const api = {
    create: async () => null,
    get: async (o: any) => {
      asked.push(o.publicKey);
      return { rawId: rawId.buffer.slice(0), getClientExtensionResults: () => ({ prf: { results: { first: prf.buffer.slice(0) } } }) } as any;
    },
  };
  return { api: api as any, asked };
}

describe('two people on one phone', () => {
  it('remembers which passkey opens which account, newest first, and moves an id to the account it opened last', () => {
    const s = new Mem();
    expect(passkeyCredentialsFor(A, s)).toEqual([]);
    rememberPasskeyCredential(A, credA, s);
    rememberPasskeyCredential(B, credB, s);
    expect(passkeyCredentialsFor(A, s)).toEqual([credA]);
    expect(passkeyCredentialsFor(B.toUpperCase().replace('0X', '0x'), s)).toEqual([credB]);
    rememberPasskeyCredential(A, credB, s); // the same passkey cannot open two accounts
    expect(passkeyCredentialsFor(A, s)).toEqual([credB, credA]);
    expect(passkeyCredentialsFor(B, s)).toEqual([]);
    forgetPasskeyCredentials(A, s);
    expect(passkeyCredentialsFor(A, s)).toEqual([]);
  });

  it('keeps nothing that is not an address and a credential id; a broken record reads as empty', () => {
    const s = new Mem();
    rememberPasskeyCredential('not-an-address', credA, s);
    rememberPasskeyCredential(A, 'short', s);
    rememberPasskeyCredential(A, 'has spaces in it and more', s);
    expect(s.getItem('hl.g8.passkey-creds.v1')).toBeNull();
    s.setItem('hl.g8.passkey-creds.v1', '{not json');
    expect(passkeyCredentialsFor(A, s)).toEqual([]);
    rememberPasskeyCredential(A, credA, s);
    expect(passkeyCredentialsFor(A, s)).toEqual([credA]);
  });

  it('caps what it keeps: four passkeys per account, sixteen accounts', () => {
    const s = new Mem();
    for (let i = 0; i < 6; i++) rememberPasskeyCredential(A, `cred_${i}_aaaaaaaaaaaaaaa`, s);
    expect(passkeyCredentialsFor(A, s)).toHaveLength(4);
    expect(passkeyCredentialsFor(A, s)[0]).toBe('cred_5_aaaaaaaaaaaaaaa');
    for (let i = 0; i < 20; i++) rememberPasskeyCredential('0x' + i.toString(16).padStart(40, '0'), `cred_x${i}_bbbbbbbbbbbbb`, s);
    expect(Object.keys(JSON.parse(s.getItem('hl.g8.passkey-creds.v1')!)).length).toBeLessThanOrEqual(16);
  });

  it('unlocking returns the id of the passkey that answered', async () => {
    const id = new Uint8Array(20).fill(3);
    const { api } = fakeApi(prfA, id);
    const r = await unlockPasskeyAccountWithId(api, 'ledgerchat.org');
    expect(r.root).toEqual(prfA);
    expect(r.credentialId).toBe(Buffer.from(id).toString('base64url'));
  });

  it("another person's passkey never signs for this account", async () => {
    const a = (await accountFromPrf(prfA)).address;
    const { api } = fakeApi(prfB, new Uint8Array(20).fill(4));
    await expect(unlockPasskeyFor(api, 'ledgerchat.org', a)).rejects.toThrow(/different Ledger Chat account/);
    const ok = fakeApi(prfA, new Uint8Array(20).fill(5));
    expect(await unlockPasskeyFor(ok.api, 'ledgerchat.org', a)).toEqual(prfA);
  });

  it('names a new passkey after the person, with only the public short name', () => {
    setPendingIdentity({ firstname: 'ANA MARIA', lastname: 'GARCÍA LÓPEZ', birthdate: '1990-01-01', nationality: 'ESP', verifiedAt: '', method: 'zkpassport' } as any);
    expect(pendingShortName()).toBe('Ana G.');
    expect(passkeyLabelFor(pendingShortName())).toBe('Ledger Chat · Ana G.');
    setPendingIdentity({ firstname: '', lastname: 'GONZALEZ DIAZ', birthdate: null, nationality: null, verifiedAt: '', method: 'zkpassport' } as any);
    expect(pendingShortName()).toBe('Gonzalez D.');
    setPendingIdentity(null);
    expect(pendingShortName()).toBeNull();
    expect(passkeyLabelFor(null)).toBe('Ledger Chat');
    expect(passkeyLabelFor('<b>x</b>')).toBe('Ledger Chat · bx/b');
  });

  it('is wired where it matters: sign-in remembers, signatures and approvals ask for the account passkey', () => {
    const cp = fs.readFileSync('components/landing/ConnectPage.tsx', 'utf8');
    const pa = fs.readFileSync('lib/g8/passkeyAccount.ts', 'utf8');
    const dka = fs.readFileSync('components/link/DeviceKeyApprover.tsx', 'utf8');
    const sa = fs.readFileSync('hooks/useSystemAccount.ts', 'utf8');
    expect(cp).toContain('g8.rememberPasskeyCredential(res.address, credentialId)');
    expect(cp).toContain('g8.passkeyLabelFor(pendingShortName())');
    expect(cp).toContain('g8.knownPasskeysFor(want)');
    expect(cp).not.toContain('createPasskeyCredential(api, rpId, "Ledger Chat")');
    // signWithPasskey and signTypedDataWithPasskey (XMTP, private wallet, invites, linked devices).
    expect(pa.match(/unlockPasskeyFor\(api, passkeyRpId\(window\.location\.hostname\), address\)/g)?.length).toBe(2);
    expect(dka).toContain('g8.unlockPasskeyFor(');
    expect(sa).toContain('!otherAccountsWallet');
  });
});
